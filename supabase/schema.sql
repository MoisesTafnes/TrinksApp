-- Studio Essence — Schema completo para Supabase (PostgreSQL + Auth Google + RLS + Storage)
-- Cole e execute este script inteiro uma única vez no SQL Editor do seu projeto Supabase.

create extension if not exists pgcrypto;

-- 1. Configurações da clínica / estúdio
create table if not exists public.clinic_settings (
  id integer primary key check (id = 1),
  name text not null,
  address text not null,
  google_maps_url text not null,
  provider_whatsapp text not null,
  provider_name text not null,
  open_hour text not null default '08:00',
  close_hour text not null default '19:00',
  theme_palette jsonb
);

-- 2. Perfis de usuários (Clientes com espaço próprio, Admin e Colaboradores)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  avatar_url text,
  phone text not null default '',
  role text not null default 'client' check (role in ('client', 'admin', 'staff')),
  specialty text not null default '',
  space_slug text not null unique,
  created_at timestamptz not null default now()
);

-- 3. Categorias de serviços
create table if not exists public.categories (
  id bigserial primary key,
  name text not null unique,
  description text not null default '',
  color text not null default '#059669',
  sort_order integer not null default 0
);

-- 4. Serviços cadastrados pelo fornecedor
create table if not exists public.services (
  id bigserial primary key,
  category_id bigint not null references public.categories(id) on delete restrict,
  name text not null,
  description text not null default '',
  price_cents integer not null default 0,
  duration_minutes integer not null default 30,
  requires_payment boolean not null default true,
  is_evaluation boolean not null default false,
  active boolean not null default true,
  photos jsonb not null default '[]'::jsonb
);

-- 5. Responsáveis atribuídos por serviço
create table if not exists public.service_staff (
  service_id bigint not null references public.services(id) on delete cascade,
  staff_id uuid not null references public.profiles(id) on update cascade on delete cascade,
  primary key (service_id, staff_id)
);

-- 6. Agendamentos (Pagamento prévio, Avaliação presencial e Atendimento na hora)
create table if not exists public.appointments (
  id bigserial primary key,
  client_id uuid not null references public.profiles(id) on update cascade on delete cascade,
  service_id bigint not null references public.services(id) on delete restrict,
  staff_id uuid not null references public.profiles(id) on update cascade on delete restrict,
  date date not null,
  start_time text not null,
  end_time text not null,
  type text not null check (type in ('paid', 'evaluation')),
  execution_mode text not null default 'scheduled' check (execution_mode in ('scheduled', 'on_the_spot')),
  status text not null default 'pending_confirmation' check (status in ('pending_confirmation', 'confirmed', 'in_progress', 'completed', 'cancelled')),
  payment_status text not null default 'not_required' check (payment_status in ('paid', 'unpaid', 'not_required')),
  payment_method text check (payment_method in ('pix', 'card') or payment_method is null),
  amount_cents integer not null default 0,
  confirmed_via_whatsapp boolean not null default false,
  confirmed_at timestamptz,
  reminder_2h_sent boolean not null default false,
  parent_appointment_id bigint references public.appointments(id) on delete set null,
  evaluation_outcome text check (evaluation_outcome in ('rescheduled', 'on_the_spot') or evaluation_outcome is null),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 7. Fotos obrigatórias do procedimento (3 antes + 3 depois)
create table if not exists public.appointment_photos (
  id bigserial primary key,
  appointment_id bigint not null references public.appointments(id) on delete cascade,
  phase text not null check (phase in ('before', 'after')),
  slot_index integer not null check (slot_index in (1, 2, 3)),
  file_url text not null,
  uploaded_by uuid not null references public.profiles(id) on update cascade on delete restrict,
  created_at timestamptz not null default now(),
  unique (appointment_id, phase, slot_index)
);

-- 8. Sessões abandonadas para follow-up da IA por 3 dias
create table if not exists public.abandoned_sessions (
  id bigserial primary key,
  client_id uuid not null references public.profiles(id) on update cascade on delete cascade,
  visited_at timestamptz not null default now(),
  last_viewed_service_id bigint references public.services(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'converted', 'completed')),
  day_1_sent_at timestamptz,
  day_2_sent_at timestamptz,
  day_3_sent_at timestamptz
);

-- 9. Histórico e fila do Assistente WhatsApp (Cliente x Prestador)
create table if not exists public.whatsapp_messages (
  id bigserial primary key,
  recipient_role text not null check (recipient_role in ('client', 'provider')),
  recipient_phone text not null,
  recipient_name text not null,
  user_id uuid references public.profiles(id) on update cascade on delete set null,
  appointment_id bigint references public.appointments(id) on delete set null,
  direction text not null check (direction in ('outbound', 'inbound')),
  kind text not null check (kind in (
    'booking_client',
    'booking_provider',
    'confirmation_reply',
    'confirmation_ack',
    'reminder_2h',
    'abandoned_day_1',
    'abandoned_day_2',
    'abandoned_day_3',
    'ai_chat'
  )),
  body text not null,
  delivery_status text not null default 'queued',
  audio_url text,
  sent_as_audio boolean not null default false,
  created_at timestamptz not null default now()
);

-- 10. Estado e QR Code do Agente WPPConnect Real
create table if not exists public.whatsapp_agent_status (
  id integer primary key check (id = 1),
  status text not null default 'disconnected' check (status in ('disconnected', 'starting', 'qr_ready', 'connected')),
  qr_code_base64 text,
  qr_updated_at timestamptz,
  connected_phone text not null default '',
  connected_name text not null default '',
  connected_at timestamptz,
  voice_enabled boolean not null default true,
  voice_name text not null default 'pt-BR-FranciscaNeural',
  agent_url text not null default '',
  requested_action text not null default 'none' check (requested_action in ('none', 'connect', 'disconnect', 'restart')),
  last_error text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.whatsapp_agent_status (id, status, voice_enabled, voice_name)
values (1, 'disconnected', true, 'pt-BR-FranciscaNeural')
on conflict (id) do nothing;

-- 11. Base de Conhecimento Categorizada da IA (wb-ai-agent)
create table if not exists public.ai_knowledge_base (
  id bigserial primary key,
  category text not null,
  title text not null,
  content text not null,
  keywords text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Funções auxiliares de permissão (evitam recursão em RLS)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

create or replace function public.is_staff_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('admin', 'staff'), false);
$$;

-- Trigger automático ao entrar com Google (Supabase Auth -> public.profiles)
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
      'client',
      '',
      final_slug
    );

    insert into public.abandoned_sessions (client_id, status)
    values (new.id, 'active');
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Habilitar Row Level Security (RLS)
alter table public.clinic_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.services enable row level security;
alter table public.service_staff enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_photos enable row level security;
alter table public.abandoned_sessions enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_agent_status enable row level security;
alter table public.ai_knowledge_base enable row level security;

-- Políticas RLS
drop policy if exists "clinic_read_all" on public.clinic_settings;
create policy "clinic_read_all" on public.clinic_settings for select using (true);
drop policy if exists "clinic_admin_write" on public.clinic_settings;
create policy "clinic_admin_write" on public.clinic_settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "profiles_read_own_or_staff" on public.profiles;
create policy "profiles_read_own_or_staff" on public.profiles
  for select using (id = auth.uid() or role = 'staff' or public.is_staff_or_admin());
drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
drop policy if exists "profiles_admin_insert" on public.profiles;
create policy "profiles_admin_insert" on public.profiles
  for insert with check (public.is_admin() or id = auth.uid());
drop policy if exists "profiles_admin_delete" on public.profiles;
create policy "profiles_admin_delete" on public.profiles
  for delete using (public.is_admin());

drop policy if exists "categories_read_all" on public.categories;
create policy "categories_read_all" on public.categories for select using (true);
drop policy if exists "categories_admin_write" on public.categories;
create policy "categories_admin_write" on public.categories for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "services_read_all" on public.services;
create policy "services_read_all" on public.services for select using (true);
drop policy if exists "services_admin_write" on public.services;
create policy "services_admin_write" on public.services for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "service_staff_read_all" on public.service_staff;
create policy "service_staff_read_all" on public.service_staff for select using (true);
drop policy if exists "service_staff_admin_write" on public.service_staff;
create policy "service_staff_admin_write" on public.service_staff for all using (public.is_admin()) with check (public.is_admin());

-- Isolamento estrito de espaço por cliente em appointments
drop policy if exists "appointments_select" on public.appointments;
create policy "appointments_select" on public.appointments
  for select using (client_id = auth.uid() or public.is_staff_or_admin());
drop policy if exists "appointments_insert" on public.appointments;
create policy "appointments_insert" on public.appointments
  for insert with check (client_id = auth.uid() or public.is_staff_or_admin());
drop policy if exists "appointments_update" on public.appointments;
create policy "appointments_update" on public.appointments
  for update using (client_id = auth.uid() or public.is_staff_or_admin()) with check (client_id = auth.uid() or public.is_staff_or_admin());

drop policy if exists "photos_select" on public.appointment_photos;
create policy "photos_select" on public.appointment_photos
  for select using (
    public.is_staff_or_admin()
    or exists (select 1 from public.appointments a where a.id = appointment_id and a.client_id = auth.uid())
  );
drop policy if exists "photos_staff_write" on public.appointment_photos;
create policy "photos_staff_write" on public.appointment_photos
  for all using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());

drop policy if exists "abandoned_select" on public.abandoned_sessions;
create policy "abandoned_select" on public.abandoned_sessions
  for select using (client_id = auth.uid() or public.is_staff_or_admin());
drop policy if exists "abandoned_write" on public.abandoned_sessions;
create policy "abandoned_write" on public.abandoned_sessions
  for all using (client_id = auth.uid() or public.is_staff_or_admin()) with check (client_id = auth.uid() or public.is_staff_or_admin());

drop policy if exists "whatsapp_select" on public.whatsapp_messages;
create policy "whatsapp_select" on public.whatsapp_messages
  for select using ((recipient_role = 'client' and user_id = auth.uid()) or public.is_staff_or_admin());
drop policy if exists "whatsapp_insert" on public.whatsapp_messages;
create policy "whatsapp_insert" on public.whatsapp_messages
  for insert with check (auth.uid() is not null);

drop policy if exists "wpp_status_read_auth" on public.whatsapp_agent_status;
create policy "wpp_status_read_auth" on public.whatsapp_agent_status
  for select using (auth.uid() is not null);
drop policy if exists "wpp_status_admin_write" on public.whatsapp_agent_status;
create policy "wpp_status_admin_write" on public.whatsapp_agent_status
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ai_kb_read_auth" on public.ai_knowledge_base;
create policy "ai_kb_read_auth" on public.ai_knowledge_base
  for select using (auth.uid() is not null);
drop policy if exists "ai_kb_admin_write" on public.ai_knowledge_base;
create policy "ai_kb_admin_write" on public.ai_knowledge_base
  for all using (public.is_admin()) with check (public.is_admin());

-- Storage Bucket para fotos Antes/Depois
insert into storage.buckets (id, name, public)
values ('procedure-photos', 'procedure-photos', true)
on conflict (id) do nothing;

drop policy if exists "procedure_photos_public_read" on storage.objects;
create policy "procedure_photos_public_read" on storage.objects
  for select using (bucket_id = 'procedure-photos');

drop policy if exists "procedure_photos_auth_write" on storage.objects;
create policy "procedure_photos_auth_write" on storage.objects
  for insert with check (bucket_id = 'procedure-photos' and auth.uid() is not null);

drop policy if exists "procedure_photos_auth_delete" on storage.objects;
create policy "procedure_photos_auth_delete" on storage.objects
  for delete using (bucket_id = 'procedure-photos' and auth.uid() is not null);

-- Dados iniciais (idempotentes)
insert into public.clinic_settings (id, name, address, google_maps_url, provider_whatsapp, provider_name, open_hour, close_hour, theme_palette)
values (
  1,
  'WB — Studio Beleza Walkiane Buàrque',
  'Av. Paulista, 1578 - Bela Vista, São Paulo - SP, 01310-200',
  'https://www.google.com/maps/search/?api=1&query=Av.+Paulista,+1578+-+Bela+Vista,+Sao+Paulo+-+SP',
  '+55 11 99999-0001',
  'Walkiane Buàrque (Prestador)',
  '08:00',
  '19:00',
  '{"preset_id":"wb-champagne","name":"WB Ouro Champagne & Ônix","brand_dark":"#14110F","brand_mid":"#2E2218","brand_primary":"#C59B5F","brand_accent":"#9A723A","bg_color":"#FBF7F0","surface_color":"#FFFFFF","border_color":"#E8DAC6","text_color":"#1C1814"}'::jsonb
)
on conflict (id) do nothing;

insert into public.profiles (email, name, avatar_url, phone, role, specialty, space_slug)
values
  (
    'admin@studioessence.com.br',
    'Mariana Costa',
    'https://api.dicebear.com/9.x/initials/svg?seed=Mariana+Costa&backgroundColor=0f172a',
    '+55 11 99999-0001',
    'admin',
    'Gestão & Coordenação Clínica',
    'admin-studio-essence'
  ),
  (
    'camila.silva@studioessence.com.br',
    'Dra. Camila Silva',
    'https://api.dicebear.com/9.x/initials/svg?seed=Camila+Silva&backgroundColor=059669',
    '+55 11 99999-0002',
    'staff',
    'Esteticista Facial & Corporal',
    'staff-camila-silva'
  ),
  (
    'rafael.mendes@studioessence.com.br',
    'Dr. Rafael Mendes',
    'https://api.dicebear.com/9.x/initials/svg?seed=Rafael+Mendes&backgroundColor=4f46e5',
    '+55 11 99999-0003',
    'staff',
    'Biomédico Esteta & Harmonização',
    'staff-rafael-mendes'
  )
on conflict (email) do nothing;

insert into public.categories (name, description, color, sort_order)
values
  ('Avaliação', 'Consulta presencial gratuita para diagnóstico personalizado', '#0284c7', 1),
  ('Estética Facial', 'Protocolos de limpeza, renovação e luminosidade facial', '#059669', 2),
  ('Estética Corporal', 'Tratamentos modeladores, drenagem e bem-estar', '#d97706', 3),
  ('Harmonização', 'Procedimentos avançados de contorno e equilíbrio facial', '#7c3aed', 4)
on conflict (name) do nothing;

do $$
declare
  cat_eval bigint;
  cat_facial bigint;
  cat_corp bigint;
  cat_harm bigint;
  camila_id uuid;
  rafael_id uuid;
  s_id bigint;
begin
  if (select count(*) from public.services) = 0 then
    select id into cat_eval from public.categories where name = 'Avaliação';
    select id into cat_facial from public.categories where name = 'Estética Facial';
    select id into cat_corp from public.categories where name = 'Estética Corporal';
    select id into cat_harm from public.categories where name = 'Harmonização';

    select id into camila_id from public.profiles where email = 'camila.silva@studioessence.com.br';
    select id into rafael_id from public.profiles where email = 'rafael.mendes@studioessence.com.br';

    insert into public.services (category_id, name, description, price_cents, duration_minutes, requires_payment, is_evaluation, active, photos)
    values (cat_eval, 'Avaliação Presencial Completa', 'Análise facial e corporal presencial para definir o melhor plano de tratamento sem custo.', 0, 30, false, true, true, '["/poc/fiber-brow.jpg","/poc/skincare-wb.jpg","/poc/restauracao-fios.jpg","/poc/wb-studio-card.png"]'::jsonb)
    returning id into s_id;
    insert into public.service_staff (service_id, staff_id) values (s_id, camila_id), (s_id, rafael_id);

    insert into public.services (category_id, name, description, price_cents, duration_minutes, requires_payment, is_evaluation, active, photos)
    values (cat_harm, 'Fiber Brow — Nano Fio Coreano', 'Efeito natural das sobrancelhas com tecnologia coreana, preenchimento fio a fio e beleza em harmonia.', 58000, 90, true, false, true, '["/poc/fiber-brow.jpg","/poc/wb-studio-card.png","/poc/skincare-wb.jpg","/poc/restauracao-fios.jpg"]'::jsonb)
    returning id into s_id;
    insert into public.service_staff (service_id, staff_id) values (s_id, camila_id), (s_id, rafael_id);

    insert into public.services (category_id, name, description, price_cents, duration_minutes, requires_payment, is_evaluation, active, photos)
    values (cat_facial, 'Cuidado Avançado com a Pele WB', 'Renovação da pele, hidratação profunda e proteção avançada com protocolos personalizados.', 28000, 60, true, false, true, '["/poc/skincare-wb.jpg","/poc/wb-studio-card.png","/poc/fiber-brow.jpg","/poc/restauracao-fios.jpg"]'::jsonb)
    returning id into s_id;
    insert into public.service_staff (service_id, staff_id) values (s_id, camila_id);

    insert into public.services (category_id, name, description, price_cents, duration_minutes, requires_payment, is_evaluation, active, photos)
    values (cat_harm, 'Restauração dos Fios — Brows Day 5D', 'Tecnologia avançada para estimular o crescimento e recuperar sobrancelhas, cabelos e barba.', 42000, 60, true, false, true, '["/poc/restauracao-fios.jpg","/poc/wb-studio-card.png","/poc/fiber-brow.jpg","/poc/skincare-wb.jpg"]'::jsonb)
    returning id into s_id;
    insert into public.service_staff (service_id, staff_id) values (s_id, rafael_id);

    insert into public.services (category_id, name, description, price_cents, duration_minutes, requires_payment, is_evaluation, active, photos)
    values (cat_corp, 'Drenagem Linfática', 'Massagem terapêutica para redução de retenção de líquidos e bem-estar.', 15000, 60, true, false, true, '["/poc/skincare-wb.jpg","/poc/wb-studio-card.png","/poc/restauracao-fios.jpg","/poc/fiber-brow.jpg"]'::jsonb)
    returning id into s_id;
    insert into public.service_staff (service_id, staff_id) values (s_id, camila_id);
  end if;
end $$;
