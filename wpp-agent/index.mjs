import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import wppconnect from '@wppconnect-team/wppconnect';
import { createClient } from '@supabase/supabase-js';
import { synthesizeGestVezVoice } from './tts.mjs';

const PORT = Number(process.env.PORT || 3005);
const SESSION_NAME = process.env.WPP_SESSION_NAME || 'wb-studio-beleza';
const HEADLESS = process.env.WPP_HEADLESS !== 'false';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Erro: configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env do wpp-agent.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

let clientInstance = null;
let startingSession = false;
let currentStatus = 'disconnected';
let currentQr = null;
let processingQueue = false;

function normalizeQr(base64Qr) {
  if (!base64Qr) return null;
  if (typeof base64Qr === 'object') {
    base64Qr = base64Qr.base64Qr || base64Qr.base64 || base64Qr.qrcode || base64Qr.data || '';
  }
  if (typeof base64Qr !== 'string') return null;
  const qr = base64Qr.trim();
  if (qr.startsWith('data:image')) return qr;
  if (qr.length > 500 && /^[A-Za-z0-9+/=]+$/.test(qr)) return `data:image/png;base64,${qr}`;
  return null;
}

function formatChatId(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('55') && digits.length >= 12) return `${digits}@c.us`;
  if (digits.length >= 10 && digits.length <= 11) return `55${digits}@c.us`;
  return `${digits}@c.us`;
}

function isConfirmationText(text) {
  const norm = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return /\b(confirmar|confirmo|confirmado|sim|ok|vou sim|estarei la|combinado)\b/.test(norm);
}

async function getAgentSettings() {
  const { data } = await supabase.from('whatsapp_agent_status').select('*').eq('id', 1).maybeSingle();
  return (
    data || {
      voice_enabled: true,
      voice_name: process.env.WPP_VOICE_NAME || 'pt-BR-FranciscaNeural',
    }
  );
}

async function updateAgentStatus(patch) {
  await supabase
    .from('whatsapp_agent_status')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', 1);
}

async function uploadVoiceAudioToStorage(buffer, tag) {
  try {
    const filePath = `audio/${tag}-${Date.now()}.mp3`;
    const { error } = await supabase.storage
      .from('procedure-photos')
      .upload(filePath, buffer, { contentType: 'audio/mpeg', upsert: true });
    if (error) return null;
    const { data } = supabase.storage.from('procedure-photos').getPublicUrl(filePath);
    return data.publicUrl;
  } catch {
    return null;
  }
}

async function sendTextAndOptionalVoice(chatId, text, tag = 'msg') {
  if (!clientInstance || currentStatus !== 'connected') {
    throw new Error('WPPConnect não está conectado.');
  }
  await clientInstance.sendText(chatId, text);

  const settings = await getAgentSettings();
  let audioUrl = null;
  let sentAsAudio = false;

  if (settings.voice_enabled) {
    const audio = await synthesizeGestVezVoice(
      text,
      settings.voice_name || process.env.WPP_VOICE_NAME || 'pt-BR-FranciscaNeural'
    );
    if (audio) {
      try {
        await clientInstance.sendPttFromBase64(chatId, audio.base64DataUrl, `audio-${tag}.mp3`);
        sentAsAudio = true;
        audioUrl = await uploadVoiceAudioToStorage(audio.buffer, tag);
      } catch (err) {
        console.warn('Falha ao enviar áudio PTT via WPPConnect:', err?.message || err);
      }
    }
  }

  return { audioUrl, sentAsAudio };
}

async function generateAiReply(clientName, incomingText) {
  const { data: clinic } = await supabase.from('clinic_settings').select('*').eq('id', 1).maybeSingle();
  const { data: services } = await supabase
    .from('services')
    .select('name, price_cents, duration_minutes, is_evaluation')
    .eq('active', true)
    .order('id', { ascending: true });

  const catalogText = (services || [])
    .map((s) => {
      const price = s.is_evaluation
        ? 'Gratuito (Avaliação Presencial)'
        : (s.price_cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      return `- ${s.name}: ${price} (${s.duration_minutes} min)`;
    })
    .join('\n');

  if (process.env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Você é a assistente virtual de WhatsApp da clínica ${clinic?.name || 'WB Studio Beleza'}. Responda em português do Brasil de forma breve, acolhedora e clara (para também ser falada em áudio) ao cliente ${clientName}.
Endereço: ${clinic?.address || ''}
Google Maps: ${clinic?.google_maps_url || ''}
Serviços:
${catalogText}

Mensagem do cliente: "${incomingText}"`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (res.ok) {
        const gData = await res.json();
        const reply = gData.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (reply) return reply;
      }
    } catch {
      // Fallback determinístico abaixo
    }
  }

  const lower = incomingText.toLowerCase();
  const first = clientName.split(' ')[0];
  if (lower.includes('endereco') || lower.includes('endereço') || lower.includes('onde') || lower.includes('mapa')) {
    return `Olá ${first}! Nosso estúdio fica em ${clinic?.address}. Link do Google Maps: ${clinic?.google_maps_url}`;
  }
  if (lower.includes('preco') || lower.includes('preço') || lower.includes('valor') || lower.includes('servi')) {
    return `Olá ${first}! Aqui estão nossos principais atendimentos:\n${catalogText}\n\nVocê pode agendar pelo nosso aplicativo ou marcar uma Avaliação Presencial gratuita!`;
  }
  return `Oi ${first}! Aqui é a assistente do ${clinic?.name || 'Studio Beleza WB'}. Como posso te ajudar hoje com sua agenda ou avaliação presencial?`;
}

async function handleIncomingWppMessage(msg) {
  if (!msg || msg.fromMe || msg.isGroupMsg || msg.from === 'status@broadcast') return;
  const text = String(msg.body || msg.caption || '').trim();
  if (!text) return;

  const senderDigits = String(msg.from || '').replace(/\D/g, '');
  const { data: clients } = await supabase.from('profiles').select('id, name, phone');
  const matched = (clients || []).find((c) => {
    const p = String(c.phone || '').replace(/\D/g, '');
    return p.length >= 8 && (senderDigits.endsWith(p.slice(-8)) || p.endsWith(senderDigits.slice(-8)));
  });

  const clientName = matched?.name || msg.notifyName || msg.sender?.pushname || 'Cliente';
  const clientPhone = matched?.phone || senderDigits;

  await supabase.from('whatsapp_messages').insert({
    recipient_role: 'client',
    recipient_phone: clientPhone,
    recipient_name: clientName,
    user_id: matched?.id || null,
    direction: 'inbound',
    kind: 'confirmation_reply',
    body: text,
    delivery_status: 'received',
  });

  if (matched && isConfirmationText(text)) {
    const { data: pending } = await supabase
      .from('appointments')
      .select('id, date, start_time, end_time, services(name)')
      .eq('client_id', matched.id)
      .eq('status', 'pending_confirmation')
      .order('date', { ascending: true })
      .order('start_time', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (pending) {
      await supabase
        .from('appointments')
        .update({
          status: 'confirmed',
          confirmed_via_whatsapp: true,
          confirmed_at: new Date().toISOString(),
        })
        .eq('id', pending.id);

      const ackText = `Presença confirmada! Obrigado, ${clientName.split(' ')[0]}! Seu atendimento de ${pending.services?.name || 'procedimento'} no dia ${pending.date}, das ${pending.start_time} às ${pending.end_time}, já está confirmado no sistema. Enviaremos um lembrete duas horas antes.`;
      const { audioUrl, sentAsAudio } = await sendTextAndOptionalVoice(msg.from, ackText, `ack-${pending.id}`);

      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: clientPhone,
        recipient_name: clientName,
        user_id: matched.id,
        appointment_id: pending.id,
        direction: 'outbound',
        kind: 'confirmation_ack',
        body: ackText,
        delivery_status: 'sent',
        audio_url: audioUrl,
        sent_as_audio: sentAsAudio,
      });
      return;
    }
  }

  const aiReply = await generateAiReply(clientName, text);
  const { audioUrl, sentAsAudio } = await sendTextAndOptionalVoice(msg.from, aiReply, 'ai');

  await supabase.from('whatsapp_messages').insert({
    recipient_role: 'client',
    recipient_phone: clientPhone,
    recipient_name: clientName,
    user_id: matched?.id || null,
    direction: 'outbound',
    kind: 'ai_chat',
    body: aiReply,
    delivery_status: 'sent',
    audio_url: audioUrl,
    sent_as_audio: sentAsAudio,
  });
}

async function processOutboundQueue() {
  if (processingQueue || !clientInstance || currentStatus !== 'connected') return;
  processingQueue = true;
  try {
    const { data: queued } = await supabase
      .from('whatsapp_messages')
      .select('*')
      .eq('direction', 'outbound')
      .eq('delivery_status', 'queued')
      .order('id', { ascending: true })
      .limit(10);

    for (const item of queued || []) {
      const chatId = formatChatId(item.recipient_phone);
      if (!chatId) {
        await supabase
          .from('whatsapp_messages')
          .update({ delivery_status: 'failed' })
          .eq('id', item.id);
        continue;
      }

      try {
        await clientInstance.sendText(chatId, item.body);
        let audioUrl = null;
        let sentAsAudio = false;

        const settings = await getAgentSettings();
        if (item.recipient_role === 'client' && settings.voice_enabled) {
          const audio = await synthesizeGestVezVoice(
            item.body,
            settings.voice_name || process.env.WPP_VOICE_NAME || 'pt-BR-FranciscaNeural'
          );
          if (audio) {
            await clientInstance.sendPttFromBase64(chatId, audio.base64DataUrl, `msg-${item.id}.mp3`);
            sentAsAudio = true;
            audioUrl = await uploadVoiceAudioToStorage(audio.buffer, `msg-${item.id}`);
          }
        }

        await supabase
          .from('whatsapp_messages')
          .update({
            delivery_status: 'sent',
            audio_url: audioUrl,
            sent_as_audio: sentAsAudio,
          })
          .eq('id', item.id);
      } catch (err) {
        console.error(`Erro ao enviar msg #${item.id}:`, err?.message || err);
        await supabase
          .from('whatsapp_messages')
          .update({ delivery_status: 'failed' })
          .eq('id', item.id);
      }
    }
  } finally {
    processingQueue = false;
  }
}

async function runAutomationsTick() {
  if (currentStatus !== 'connected') return;
  const { data: clinic } = await supabase.from('clinic_settings').select('*').eq('id', 1).maybeSingle();
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // 1. Lembrete 2 horas antes
  const { data: appts } = await supabase
    .from('appointments')
    .select('id, client_id, date, start_time, end_time, profiles!appointments_client_id_fkey(name, phone), services(name)')
    .eq('date', todayStr)
    .eq('reminder_2h_sent', false)
    .in('status', ['pending_confirmation', 'confirmed']);

  for (const ap of appts || []) {
    const [hh, mm] = String(ap.start_time).split(':').map(Number);
    const diff = hh * 60 + mm - nowMin;
    if (diff >= 0 && diff <= 120) {
      const client = ap.profiles;
      const svc = ap.services;
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: client?.phone || '',
        recipient_name: client?.name || 'Cliente',
        user_id: ap.client_id,
        appointment_id: ap.id,
        direction: 'outbound',
        kind: 'reminder_2h',
        body: `Lembrete! Faltam 2 horas para o seu atendimento de ${svc?.name || 'estética'} hoje (${ap.date}) das ${ap.start_time} às ${ap.end_time}. Endereço: ${clinic?.address || ''}. Google Maps: ${clinic?.google_maps_url || ''}`,
        delivery_status: 'queued',
      });
      await supabase.from('appointments').update({ reminder_2h_sent: true }).eq('id', ap.id);
    }
  }

  // 2. Follow-up IA 3 dias para quem acessou e não agendou
  const { data: sessions } = await supabase
    .from('abandoned_sessions')
    .select('*, profiles(name, phone)')
    .eq('status', 'active');

  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  for (const sess of sessions || []) {
    const client = sess.profiles;
    if (!client?.phone) continue;
    const first = client.name.split(' ')[0];

    if (!sess.day_1_sent_at && nowMs - new Date(sess.visited_at).getTime() >= 60 * 60 * 1000) {
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: client.phone,
        recipient_name: client.name,
        user_id: sess.client_id,
        direction: 'outbound',
        kind: 'abandoned_day_1',
        body: `Oi ${first}! Notamos que você acessou o sistema do ${clinic?.name || 'Studio Beleza'}, mas não concluiu o seu agendamento. Precisa de ajuda para escolher um horário?`,
        delivery_status: 'queued',
      });
      await supabase.from('abandoned_sessions').update({ day_1_sent_at: nowIso }).eq('id', sess.id);
    } else if (
      sess.day_1_sent_at &&
      !sess.day_2_sent_at &&
      nowMs - new Date(sess.day_1_sent_at).getTime() >= 24 * 60 * 60 * 1000
    ) {
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: client.phone,
        recipient_name: client.name,
        user_id: sess.client_id,
        direction: 'outbound',
        kind: 'abandoned_day_2',
        body: `Olá ${first}! Passando para perguntar se posso ajudar a finalizar seu agendamento ou marcar uma avaliação presencial gratuita.`,
        delivery_status: 'queued',
      });
      await supabase.from('abandoned_sessions').update({ day_2_sent_at: nowIso }).eq('id', sess.id);
    } else if (
      sess.day_2_sent_at &&
      !sess.day_3_sent_at &&
      nowMs - new Date(sess.day_2_sent_at).getTime() >= 24 * 60 * 60 * 1000
    ) {
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: client.phone,
        recipient_name: client.name,
        user_id: sess.client_id,
        direction: 'outbound',
        kind: 'abandoned_day_3',
        body: `Oi ${first}! Último lembrete do nosso assistente: quando quiser agendar seu horário, basta responder esta mensagem que eu te ajudo.`,
        delivery_status: 'queued',
      });
      await supabase
        .from('abandoned_sessions')
        .update({ day_3_sent_at: nowIso, status: 'completed' })
        .eq('id', sess.id);
    }
  }
}

async function startWppSession(resetTokens = false) {
  if (startingSession) return;
  startingSession = true;
  currentStatus = 'starting';
  currentQr = null;
  await updateAgentStatus({
    status: 'starting',
    qr_code_base64: null,
    requested_action: 'none',
    last_error: '',
  });

  try {
    if (clientInstance) {
      try {
        await clientInstance.close();
      } catch {
        // ignore
      }
      clientInstance = null;
    }

    if (resetTokens) {
      const tokenDir = path.join(process.cwd(), 'tokens', SESSION_NAME);
      if (fs.existsSync(tokenDir)) {
        fs.rmSync(tokenDir, { recursive: true, force: true });
      }
    }

    const client = await wppconnect.create({
      session: SESSION_NAME,
      headless: HEADLESS,
      logQR: true,
      autoClose: 0,
      disableWelcome: true,
      updatesLog: false,
      puppeteerOptions: {
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      },
      catchQR: async (base64Qr) => {
        const normalized = normalizeQr(base64Qr);
        if (normalized) {
          currentQr = normalized;
          currentStatus = 'qr_ready';
          await updateAgentStatus({
            status: 'qr_ready',
            qr_code_base64: normalized,
            qr_updated_at: new Date().toISOString(),
          });
        }
      },
      statusFind: async (statusSession) => {
        const raw = String(statusSession || '').toLowerCase();
        if (['islogged', 'inchat', 'qrreadsuccess', 'chatsavailable'].some((k) => raw.includes(k))) {
          currentStatus = 'connected';
          currentQr = null;
          await updateAgentStatus({
            status: 'connected',
            qr_code_base64: null,
            connected_at: new Date().toISOString(),
            last_error: '',
          });
        } else if (['notlogged', 'browserclose', 'desconnectedmobile', 'autoclosecalled'].some((k) => raw.includes(k))) {
          currentStatus = 'disconnected';
          await updateAgentStatus({ status: 'disconnected' });
        }
      },
    });

    clientInstance = client;
    currentStatus = 'connected';
    currentQr = null;

    let connectedPhone = '';
    let connectedName = '';
    try {
      const host = await client.getHostDevice();
      connectedPhone = host?.id?.user || host?.wid?.user || '';
      connectedName = host?.pushname || host?.name || '';
    } catch {
      // ignore
    }

    await updateAgentStatus({
      status: 'connected',
      qr_code_base64: null,
      connected_phone: connectedPhone,
      connected_name: connectedName,
      connected_at: new Date().toISOString(),
      last_error: '',
    });

    client.onMessage((message) => {
      handleIncomingWppMessage(message).catch((err) => console.error('Erro onMessage:', err));
    });

    client.onStateChange(async (state) => {
      const s = String(state || '').toLowerCase();
      if (s.includes('conflict') || s.includes('unpaired') || s.includes('unlaunched')) {
        currentStatus = 'disconnected';
        await updateAgentStatus({ status: 'disconnected', last_error: `Estado WhatsApp: ${state}` });
      }
    });
  } catch (err) {
    console.error('Erro ao iniciar WPPConnect:', err);
    currentStatus = 'disconnected';
    await updateAgentStatus({
      status: 'disconnected',
      last_error: err?.message || 'Falha ao iniciar o WPPConnect.',
    });
  } finally {
    startingSession = false;
  }
}

async function disconnectWppSession() {
  try {
    if (clientInstance) {
      try {
        await clientInstance.logout();
      } catch {
        // ignore
      }
      try {
        await clientInstance.close();
      } catch {
        // ignore
      }
      clientInstance = null;
    }
  } finally {
    currentStatus = 'disconnected';
    currentQr = null;
    await updateAgentStatus({
      status: 'disconnected',
      qr_code_base64: null,
      connected_phone: '',
      connected_name: '',
      requested_action: 'none',
    });
  }
}

async function pollAdminCommands() {
  const { data } = await supabase
    .from('whatsapp_agent_status')
    .select('requested_action')
    .eq('id', 1)
    .maybeSingle();

  const action = data?.requested_action;
  if (!action || action === 'none') return;

  await updateAgentStatus({ requested_action: 'none' });
  if (action === 'connect') {
    await startWppSession(false);
  } else if (action === 'restart') {
    await startWppSession(true);
  } else if (action === 'disconnect') {
    await disconnectWppSession();
  }
}

const app = express();
app.use(cors());
app.use(express.json());

app.get('/status', async (_req, res) => {
  const { data } = await supabase.from('whatsapp_agent_status').select('*').eq('id', 1).maybeSingle();
  res.json({ status: currentStatus, qr: currentQr, db: data });
});

app.post('/connect', async (_req, res) => {
  startWppSession(false);
  res.json({ ok: true, message: 'Iniciando WPPConnect e gerando QR Code...' });
});

app.post('/restart', async (_req, res) => {
  startWppSession(true);
  res.json({ ok: true, message: 'Reiniciando sessão para gerar novo QR Code...' });
});

app.post('/disconnect', async (_req, res) => {
  await disconnectWppSession();
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`WB Studio WPPConnect Agent rodando na porta ${PORT}`);
  // Se já existir sessão salva em tokens/, reconecta automaticamente
  if (fs.existsSync(path.join(process.cwd(), 'tokens', SESSION_NAME))) {
    startWppSession(false);
  }
});

setInterval(() => pollAdminCommands().catch(() => undefined), 3000);
setInterval(() => processOutboundQueue().catch(() => undefined), 4000);
setInterval(() => runAutomationsTick().catch(() => undefined), 60000);
