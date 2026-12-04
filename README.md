# WB — Studio Beleza Walkiane Buàrque (Docker + Supabase + Vercel)

Aplicativo Web Instalável (PWA) pronto para rodar em **containers Docker** (um container para o **Frontend PWA** e outro para o **Agente WPPConnect + Voz GestVez**), além de deploy na **Vercel + Supabase**.

## Rodar tudo em Containers (Docker Compose)

1. Copie `.env.example` para `.env` e preencha suas chaves do Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
2. Abra o **Docker Desktop** e suba os dois containers:

```bash
docker compose up -d --build
```

- **Frontend PWA (Nginx)**: `http://localhost:8086`
- **WPPConnect + Voz GestVez**: `http://localhost:3005/status` (e proxy interno em `/wpp-api/` sem CORS)

3. Entre no app como **Admin → WhatsApp (QR Code)** para escanear o QR Code ao vivo no celular da clínica.

## Supabase (SQL Editor)

Para bancos já criados anteriormente, execute em sequência no SQL Editor:
1. [`supabase/schema.sql`](supabase/schema.sql) (instalação inicial)
2. [`supabase/migration_v2.sql`](supabase/migration_v2.sql) (paleta dinâmica + 4 fotos por serviço)
3. [`supabase/migration_v3.sql`](supabase/migration_v3.sql) (WPPConnect QR Code + áudio PTT)
