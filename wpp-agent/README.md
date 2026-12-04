# Agente WhatsApp Real (WPPConnect + Voz GestVez)

Serviço dedicado em Node.js que conecta ao WhatsApp real via `@wppconnect-team/wppconnect`, envia o **QR Code ao vivo para a aba Admin → WhatsApp (QR Code)** do app, processa confirmações recebidas (`CONFIRMAR`), dispara lembretes (2h antes) e follow-up de 3 dias, e responde com **áudio PTT usando a voz feminina PT-BR do GestVez (`pt-BR-FranciscaNeural`)**.

## Como rodar

```bash
cd wpp-agent
cp .env.example .env
# Preencha SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env
npm install
npm start
```

Depois de iniciar o serviço, entre no app como **Administrador** → **WhatsApp (QR Code)** e clique em **Conectar WhatsApp (Gerar QR Code)** para escanear com o celular da clínica.
