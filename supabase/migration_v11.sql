-- =============================================================================
-- Migration v11: Multi-Tenancy Real por Fornecedor + Funcionários + Onboarding
-- Execute no SQL Editor do Supabase.
-- =============================================================================

-- 1. Permitir múltiplos registros em clinic_settings (1 por fornecedor)
alter table public.clinic_settings drop constraint if exists clinic_settings_id_check;

do $$
begin
  if not exists (
    select 1 from pg_sequences where schemaname = 'public' and sequencename = 'clinic_settings_id_seq'
  ) then
    create sequence public.clinic_settings_id_seq;
    perform setval('public.clinic_settings_id_seq', coalesce((select max(id) from public.clinic_settings), 1));
    alter table public.clinic_settings alter column id set default nextval('public.clinic_settings_id_seq');
  end if;
end $$;

alter table public.clinic_settings
  add column if not exists owner_id uuid unique references public.profiles(id) on delete cascade,
  add column if not exists slug text,
  add column if not exists logo_url text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists wpp_session_name text;

-- Vincular o estúdio legado (id = 1) ao primeiro admin existente (se ainda não vinculado)
update public.clinic_settings cs
set owner_id = coalesce(
      cs.owner_id,
      (select p.id from public.profiles p where p.role = 'admin' order by p.created_at asc limit 1)
    ),
    onboarding_completed = true
where cs.id = 1;

-- 2. Vincular funcionários e clientes ao fornecedor + flag de tutorial de funcionário + status ativo/bloqueado
alter table public.profiles
  add column if not exists provider_id uuid references public.profiles(id) on delete set null,
  add column if not exists staff_tutorial_seen boolean not null default false,
  add column if not exists active boolean not null default true,
  add column if not exists blocked boolean not null default false;

-- 3. Isolamento por provider_id nas tabelas de catálogo, agenda e eventos
alter table public.categories
  add column if not exists provider_id uuid references public.profiles(id) on delete cascade;

alter table public.categories drop constraint if exists categories_name_key;
create unique index if not exists categories_provider_name_uidx
  on public.categories (coalesce(provider_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

alter table public.services
  add column if not exists provider_id uuid references public.profiles(id) on delete cascade;

alter table public.products
  add column if not exists provider_id uuid references public.profiles(id) on delete cascade;

alter table public.studio_events
  add column if not exists provider_id uuid references public.profiles(id) on delete cascade;

alter table public.appointments
  add column if not exists provider_id uuid references public.profiles(id) on delete cascade;

-- Backfill de dados legados para o dono do estúdio 1
do $$
declare
  legacy_owner uuid;
begin
  select owner_id into legacy_owner from public.clinic_settings where id = 1 limit 1;
  if legacy_owner is not null then
    update public.categories set provider_id = legacy_owner where provider_id is null;
    update public.services set provider_id = legacy_owner where provider_id is null;
    update public.products set provider_id = legacy_owner where provider_id is null;
    update public.studio_events set provider_id = legacy_owner where provider_id is null;
    update public.appointments set provider_id = legacy_owner where provider_id is null;
  end if;
end $$;

-- 4. Permitir 1 sessão WhatsApp / Agente IA por fornecedor
alter table public.whatsapp_agent_status drop constraint if exists whatsapp_agent_status_id_check;

do $$
begin
  if not exists (
    select 1 from pg_sequences where schemaname = 'public' and sequencename = 'whatsapp_agent_status_id_seq'
  ) then
    create sequence public.whatsapp_agent_status_id_seq;
    perform setval('public.whatsapp_agent_status_id_seq', coalesce((select max(id) from public.whatsapp_agent_status), 1));
    alter table public.whatsapp_agent_status alter column id set default nextval('public.whatsapp_agent_status_id_seq');
  end if;
end $$;

alter table public.whatsapp_agent_status
  add column if not exists provider_id uuid unique references public.profiles(id) on delete cascade,
  add column if not exists session_name text;

-- 5. Garantir que staff também possa ler seus agendamentos e perfil
drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_delete_super_admin" on public.profiles;
create policy "profiles_delete_super_admin" on public.profiles
  for delete using (public.is_super_admin());

drop policy if exists "clinic_admin_write" on public.clinic_settings;
create policy "clinic_admin_write" on public.clinic_settings
  for all using (public.is_admin()) with check (public.is_admin());
