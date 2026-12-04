-- =============================================================================
-- LIMPEZA COMPLETA DE DADOS DE TESTE + PREPARAÇÃO PARA PRODUÇÃO
-- Execute no SQL Editor do Supabase antes de testar com sua conta Google real
-- =============================================================================

-- 1. Apagar todos os dados de teste antigos
delete from public.appointment_photos;
delete from public.whatsapp_messages;
delete from public.abandoned_sessions;
delete from public.appointments;
delete from public.service_staff;
delete from public.services;

delete from public.profiles
where lower(email) in (
  'admin@studiobeleza.com',
  'admin@studioessence.com.br',
  'camila@studiobeleza.com',
  'camila.silva@studioessence.com.br',
  'rafael@studiobeleza.com',
  'rafael.mendes@studioessence.com.br',
  'ana.cliente@gmail.com',
  'ana.oliveira@gmail.com',
  'lucas.cliente@gmail.com',
  'lucas.pereira@gmail.com'
);

-- 2. Configurar WhatsApp oficial da empresa (+55 81 99673-3246)
update public.clinic_settings
set provider_whatsapp = '+55 81 99673-3246'
where id = 1;

insert into public.whatsapp_agent_status (id, status, voice_enabled, voice_name, agent_url)
values (1, 'disconnected', true, 'pt-BR-FranciscaNeural', '/wpp-api')
on conflict (id) do nothing;

-- 3. Permitir que clientes vejam Administrador e Staff ao escolher responsável
drop policy if exists "profiles_read_own_or_staff" on public.profiles;
create policy "profiles_read_own_or_staff" on public.profiles
  for select using (id = auth.uid() or role in ('staff', 'admin') or public.is_staff_or_admin());

-- 4. Primeiro login Google vira ADMIN automaticamente se ainda não existir admin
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
  has_admin boolean;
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
    select exists(select 1 from public.profiles where role = 'admin') into has_admin;
    assigned_role := case when not has_admin then 'admin' else 'client' end;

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
      case when assigned_role = 'admin' then 'Proprietária / Especialista' else '' end,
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

-- Se sua conta Google já entrou antes como cliente, rode trocando pelo seu e-mail:
-- update public.profiles set role = 'admin', specialty = 'Proprietária / Especialista' where lower(email) = 'SEU_EMAIL@gmail.com';
