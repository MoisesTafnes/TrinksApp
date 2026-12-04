-- Studio Beleza WB — Migração v3: WPPConnect Real (QR Code) + Respostas em Áudio (Voz GestVez)
-- Execute este script no SQL Editor do seu projeto Supabase.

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

alter table public.whatsapp_agent_status enable row level security;

drop policy if exists "wpp_status_read_auth" on public.whatsapp_agent_status;
create policy "wpp_status_read_auth" on public.whatsapp_agent_status
  for select using (auth.uid() is not null);

drop policy if exists "wpp_status_admin_write" on public.whatsapp_agent_status;
create policy "wpp_status_admin_write" on public.whatsapp_agent_status
  for all using (public.is_admin()) with check (public.is_admin());

alter table public.whatsapp_messages
  add column if not exists delivery_status text not null default 'queued',
  add column if not exists audio_url text,
  add column if not exists sent_as_audio boolean not null default false;
