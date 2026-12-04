-- =============================================================================
-- Migration v8: Logo da empresa + Super Admin (Fornecedores & Clientes)
-- Execute no SQL Editor do Supabase.
-- =============================================================================

alter table public.clinic_settings
  add column if not exists logo_url text;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('super_admin', 'admin', 'staff', 'client'));

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'super_admin', false);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('admin', 'super_admin'), false);
$$;

create or replace function public.is_staff_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('super_admin', 'admin', 'staff'), false);
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_profile public.profiles%rowtype;
  display_name text;
  slug_base text;
  final_slug text;
  has_leader boolean;
  assigned_role text;
begin
  display_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, 'cliente'), '@', 1)
  );

  select * into existing_profile
  from public.profiles
  where lower(email) = lower(new.email)
  limit 1;

  if found then
    update public.profiles
    set id = new.id,
        name = coalesce(nullif(display_name, ''), existing_profile.name),
        avatar_url = coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', existing_profile.avatar_url)
    where id = existing_profile.id;
  else
    select exists(select 1 from public.profiles where role in ('super_admin', 'admin')) into has_leader;
    assigned_role := case
      when lower(coalesce(new.email, '')) = 'moises.tafnes@gmail.com' then 'super_admin'
      when not has_leader then 'super_admin'
      else 'client'
    end;

    slug_base := regexp_replace(lower(display_name), '[^a-z0-9]+', '-', 'g');
    slug_base := trim(both '-' from left(slug_base, 24));
    if slug_base = '' then
      slug_base := 'espaco';
    end if;
    final_slug := slug_base || '-' || substr(replace(new.id::text, '-', ''), 1, 5);

    insert into public.profiles (id, email, name, avatar_url, phone, role, specialty, space_slug)
    values (
      new.id,
      lower(new.email),
      display_name,
      coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
      '',
      assigned_role,
      case when assigned_role in ('super_admin', 'admin') then 'Proprietária / Especialista' else '' end,
      final_slug
    );

    if assigned_role = 'client' then
      insert into public.abandoned_sessions (client_id, status)
      values (new.id, 'active');
    end if;
  end if;

  return new;
end;
$$;

-- Garante que moises.tafnes@gmail.com seja super_admin (ou promove o primeiro admin existente)
update public.profiles
set role = 'super_admin'
where lower(email) = 'moises.tafnes@gmail.com';

update public.profiles
set role = 'super_admin'
where id = (
  select id from public.profiles where role = 'admin' order by created_at asc limit 1
)
and not exists (select 1 from public.profiles where role = 'super_admin');

drop policy if exists "profiles_super_admin_all" on public.profiles;
create policy "profiles_super_admin_all" on public.profiles
  for all using (public.is_super_admin()) with check (public.is_super_admin());
