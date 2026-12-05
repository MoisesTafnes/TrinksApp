-- =============================================================================
-- Blueprint Futuro: Multi-Tenant + Contas Asaas Independentes + Cofre Criptografado
-- Observação: Toda API Key deve ser criptografada com AES-256-GCM (MASTER_ENCRYPTION_KEY 32 bytes)
-- e toda senha com Argon2id ou bcrypt no backend.
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. Estúdios / Barbearias (inclui o tenant "Gendlez Plataforma" do Super Admin)
create table if not exists public.tenants (
    id uuid primary key default gen_random_uuid(),
    name varchar(150) not null,
    slug varchar(100) unique not null,
    owner_email varchar(255) not null,
    is_platform_owner boolean not null default false,
    active boolean not null default true,
    created_at timestamptz not null default now()
);

-- 2. Usuários do sistema (Super Admin, Admins dos Estúdios, Profissionais e Clientes)
create table if not exists public.users (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid references public.tenants(id) on delete cascade,
    name varchar(150) not null,
    email varchar(255) unique not null,
    password_hash text not null, -- Hash Argon2id ou bcrypt
    role varchar(30) not null check (role in ('SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'CUSTOMER')),
    phone_whatsapp varchar(20),
    created_at timestamptz not null default now()
);

-- 3. Cofre de Credenciais Asaas por Estúdio (1:1 com tenants)
create table if not exists public.tenant_asaas_configs (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid unique not null references public.tenants(id) on delete cascade,
    environment varchar(20) not null default 'production' check (environment in ('sandbox', 'production')),
    api_key_encrypted bytea not null,      -- Criptografada via AES-256-GCM no backend
    api_key_nonce bytea not null,          -- Vetor de inicialização (IV/Nonce) único por registro
    webhook_token_hash text not null,      -- Hash SHA-256 para validar webhooks que chegam do Asaas
    wallet_id varchar(100),                -- Opcional, útil para conferência
    is_valid boolean not null default true,
    updated_at timestamptz not null default now()
);

-- Seed inicial do Tenant Plataforma (Super Admin)
insert into public.tenants (id, name, slug, owner_email, is_platform_owner)
values ('11111111-1111-1111-1111-111111111111', 'Gendlez Plataforma', 'gendlez', 'moises.tafnes@gmail.com', true)
on conflict (id) do nothing;
