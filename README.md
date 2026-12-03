# Studio Essence — Agenda Inteligente PWA (GitHub + Supabase + Vercel)

Aplicativo Web Instalável (PWA) pronto para **GitHub + Supabase + Vercel**, com **Login com o Google**, **espaço exclusivo por cliente**, **pagamento prévio ou avaliação presencial com Google Maps**, **automação WhatsApp + IA** e **registro fotográfico obrigatório (3 antes + 3 depois)**.

## Passo a Passo para Publicar em Produção

### 1. Supabase (Banco PostgreSQL + Auth Google + Storage)
1. Crie um projeto no [Supabase](https://supabase.com/).
2. Abra **SQL Editor** -> **New Query**, cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   - Isso cria todas as tabelas, políticas de segurança (RLS), o bucket público `procedure-photos` para as fotos Antes/Depois e o trigger automático de criação de espaço para cada cliente que logar com o Google.
3. Em **Authentication** -> **Providers** -> **Google**, ative o provedor com seu Client ID e Client Secret do Google Cloud Console.
   - Em **Authentication** -> **URL Configuration**, adicione sua URL da Vercel em **Site URL** e **Redirect URLs** (ex: `https://seu-app.vercel.app/**`).

### 2. GitHub
```bash
git remote add origin https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git
git push -u origin main
```

### 3. Vercel (Hospedagem PWA + Funções Serverless + Cron)
1. Importe o repositório do GitHub na [Vercel](https://vercel.com/).
2. Em **Environment Variables**, configure:
   - `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (usadas por `api/whatsapp/webhook.ts` e `api/cron/automations.ts`)
   - Opcional: `WHATSAPP_WEBHOOK_URL`, `WHATSAPP_API_TOKEN`, `GEMINI_API_KEY`, `CRON_SECRET`.
3. Faça o **Deploy**. O arquivo [`vercel.json`](vercel.json) já configura as rotas da SPA, os headers do PWA (`/sw.js` e `/manifest.webmanifest`) e o Cron diário em `/api/cron/automations`.

## Desenvolvimento Local

```bash
npm install
npm run dev
```

Sem variáveis do Supabase configuradas, o app funciona em **Modo Preview Local** no navegador usando `localStorage` para validar todas as telas e fluxos.
