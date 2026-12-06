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
const AUTO_START = process.env.AUTO_START_WPP !== 'false';
const AI_AGENT_URL = (process.env.AI_AGENT_URL || 'http://ai-agent:3006').replace(/\/$/, '');
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const supabase =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    : null;

if (!supabase) {
  console.warn('[WPP] Iniciando sem SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY (modo standalone Docker ativo para QR Code e Áudio).');
}

let clientInstance = null;
let startingSession = false;
let currentStatus = 'disconnected';
let currentQr = null;
let qrUpdatedAt = null;
let connectedPhone = '';
let connectedName = '';
let connectedAt = null;
let voiceEnabled = true;
let voiceName = process.env.WPP_VOICE_NAME || 'pt-BR-FranciscaNeural';
let lastError = '';
let processingQueue = false;

function normalizeQr(base64Qr) {
  if (!base64Qr) return null;
  if (typeof base64Qr === 'object') {
    base64Qr = base64Qr.base64Qr || base64Qr.base64 || base64Qr.qrcode || base64Qr.data || '';
  }
  if (typeof base64Qr !== 'string') return null;
  const qr = base64Qr.trim();
  if (qr.startsWith('data:image')) return qr;
  if (qr.length > 300 && /^[A-Za-z0-9+/=]+$/.test(qr)) return `data:image/png;base64,${qr}`;
  return null;
}

function formatChatId(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('55') && digits.length >= 12) return `${digits}@c.us`;
  if (digits.length >= 10 && digits.length <= 11) return `55${digits}@c.us`;
  return `${digits}@c.us`;
}

function phonesMatchBR(a, b) {
  const da = String(a || '').replace(/\D/g, '');
  const db = String(b || '').replace(/\D/g, '');
  if (da.length < 8 || db.length < 8) return false;
  return da.slice(-8) === db.slice(-8);
}

function formatDateBRShort(isoDate) {
  if (!isoDate || !isoDate.includes('-')) return isoDate || '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function buildStatusPayload() {
  return {
    id: 1,
    status: currentStatus,
    qr_code_base64: currentQr,
    qr_updated_at: qrUpdatedAt,
    connected_phone: connectedPhone,
    connected_name: connectedName,
    connected_at: connectedAt,
    voice_enabled: voiceEnabled,
    voice_name: voiceName,
    agent_url: '/wpp-api',
    requested_action: 'none',
    last_error: lastError,
    updated_at: new Date().toISOString(),
  };
}

async function getAgentSettings() {
  if (!supabase) {
    return { voice_enabled: voiceEnabled, voice_name: voiceName };
  }
  const { data } = await supabase.from('whatsapp_agent_status').select('*').eq('id', 1).maybeSingle();
  if (data) {
    voiceEnabled = Boolean(data.voice_enabled);
    voiceName = data.voice_name || voiceName;
  }
  return { voice_enabled: voiceEnabled, voice_name: voiceName };
}

async function updateAgentStatus(patch) {
  if (!supabase) return;
  try {
    await supabase
      .from('whatsapp_agent_status')
      .upsert({ id: 1, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  } catch {
    // ignore
  }
}

async function uploadVoiceAudioToStorage(buffer, tag) {
  if (!supabase) return null;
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
    let audio = null;
    try {
      const ttsRes = await fetch(`${AI_AGENT_URL}/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceName: settings.voice_name || 'pt-BR-FranciscaNeural',
        }),
      });
      if (ttsRes.ok) {
        const buffer = Buffer.from(await ttsRes.arrayBuffer());
        if (buffer.length > 0) {
          audio = {
            buffer,
            mimeType: 'audio/mpeg',
            base64DataUrl: `data:audio/mpeg;base64,${buffer.toString('base64')}`,
          };
        }
      }
    } catch {
      // fallback para tts local caso ai-agent esteja indisponível
    }
    if (!audio) {
      audio = await synthesizeGestVezVoice(text, settings.voice_name || 'pt-BR-FranciscaNeural');
    }
    if (audio) {
      try {
        await clientInstance.sendPttFromBase64(chatId, audio.base64DataUrl, `audio-${tag}.mp3`);
        sentAsAudio = true;
        audioUrl = await uploadVoiceAudioToStorage(audio.buffer, tag);
      } catch (err) {
        console.warn('[WPP] Falha ao enviar áudio PTT:', err?.message || err);
      }
    }
  }

  return { audioUrl, sentAsAudio };
}

async function generateAiReply(clientName, incomingText, verifiedContext = '') {
  try {
    const res = await fetch(`${AI_AGENT_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: incomingText,
        clientName,
        verifiedContext,
        includeAudio: false,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.reply) return data.reply;
    }
  } catch (err) {
    console.warn('[WPP] ai-agent indisponível, usando fallback local:', err?.message || err);
  }

  if (verifiedContext) {
    return verifiedContext;
  }

  let clinic = {
    name: 'WB — Studio Beleza Walkiane Buàrque',
    address: 'Av. Paulista, 1578 - Bela Vista, São Paulo - SP',
    google_maps_url:
      'https://www.google.com/maps/search/?api=1&query=Av.+Paulista,+1578+-+Bela+Vista,+Sao+Paulo+-+SP',
  };
  let catalogText = '';

  if (supabase) {
    const { data: cl } = await supabase.from('clinic_settings').select('*').eq('id', 1).maybeSingle();
    if (cl) clinic = cl;

    const { data: services } = await supabase
      .from('services')
      .select('name, price_cents, duration_minutes, is_evaluation')
      .eq('active', true)
      .order('id', { ascending: true });

    catalogText = (services || [])
      .map((s) => {
        const price = s.is_evaluation
          ? 'Gratuito (Avaliação Presencial)'
          : (s.price_cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        return `- ${s.name}: ${price} (${s.duration_minutes} min)`;
      })
      .join('\n');
  }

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
                    text: `Você é a assistente virtual de WhatsApp da clínica ${clinic.name}. Responda em português do Brasil de forma breve, acolhedora e clara (para também ser falada em áudio) ao cliente ${clientName}.
Endereço: ${clinic.address}
Google Maps: ${clinic.google_maps_url}
${catalogText ? `Serviços:\n${catalogText}` : ''}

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
      // fallback abaixo
    }
  }

  const lower = incomingText.toLowerCase();
  const first = clientName.split(' ')[0];
  if (lower.includes('endereco') || lower.includes('endereço') || lower.includes('onde') || lower.includes('mapa')) {
    return `Olá ${first}! Nosso estúdio fica em ${clinic.address}. Link do Google Maps: ${clinic.google_maps_url}`;
  }
  if (lower.includes('preco') || lower.includes('preço') || lower.includes('valor') || lower.includes('servi')) {
    return catalogText
      ? `Olá ${first}! Aqui estão nossos principais atendimentos:\n${catalogText}\n\nVocê pode agendar pelo nosso aplicativo ou marcar uma Avaliação Presencial gratuita!`
      : `Olá ${first}! Você pode conferir todos os nossos serviços, preços e agendar direto pelo nosso aplicativo.`;
  }
  return `Oi ${first}! Aqui é a assistente do ${clinic.name}. Como posso te ajudar hoje com sua agenda ou avaliação presencial?`;
}

async function handleIncomingWppMessage(msg) {
  if (!msg || msg.fromMe || msg.isGroupMsg || msg.from === 'status@broadcast') return;
  const text = String(msg.body || msg.caption || '').trim();
  if (!text) return;

  const senderDigits = String(msg.from || '').replace(/\D/g, '');
  console.log(`[WPP] Mensagem recebida de ${senderDigits}: ${text}`);
  let matched = null;

  if (supabase) {
    const { data: clients } = await supabase.from('profiles').select('id, name, phone');
    matched = (clients || []).find((c) => phonesMatchBR(c.phone, senderDigits)) || null;
  }

  const clientName = matched?.name || msg.notifyName || msg.sender?.pushname || 'Cliente';
  const clientPhone = matched?.phone || senderDigits;

  const idMatch = text.match(/#(\d+)/);
  const requestedApptId = idMatch ? Number(idMatch[1]) : null;
  const norm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const isConfirm = /\b(confirmar|confirmo|confirmado|sim|ok|vou sim|estarei la|combinado)\b/.test(norm);

  if (supabase) {
    await supabase.from('whatsapp_messages').insert({
      recipient_role: 'client',
      recipient_phone: clientPhone,
      recipient_name: clientName,
      user_id: matched?.id || null,
      appointment_id: requestedApptId,
      direction: 'inbound',
      kind: 'confirmation_reply',
      body: text,
      delivery_status: 'received',
    });

    if (isConfirm || requestedApptId) {
      let targetAppt = null;
      const selectCols =
        'id, client_id, date, start_time, end_time, status, type, payment_status, amount_cents, services(name), client:profiles!appointments_client_id_fkey(id, name, phone), staff:profiles!appointments_staff_id_fkey(name)';

      if (requestedApptId) {
        const { data: byId } = await supabase
          .from('appointments')
          .select(selectCols)
          .eq('id', requestedApptId)
          .maybeSingle();
        if (byId) targetAppt = byId;
      }

      if (!targetAppt && matched) {
        const { data: pending } = await supabase
          .from('appointments')
          .select(selectCols)
          .eq('client_id', matched.id)
          .eq('status', 'pending_confirmation')
          .order('date', { ascending: true })
          .order('start_time', { ascending: true })
          .limit(1)
          .maybeSingle();
        if (pending) targetAppt = pending;
      }

      if (targetAppt) {
        const svcName = targetAppt.services?.name || 'procedimento';
        const staffName = targetAppt.staff?.name || 'nossa equipe';
        const targetClientName = targetAppt.client?.name || clientName;
        const first = targetClientName.split(' ')[0];
        const dateBr = formatDateBRShort(targetAppt.date);

        let verifiedSummary = '';
        if (targetAppt.status === 'cancelled') {
          verifiedSummary = `Oi ${first}! Verificamos no sistema e o agendamento #${targetAppt.id} (${svcName}) consta como cancelado. Caso queira remarcar, basta escolher um novo horário no aplicativo.`;
        } else if (targetAppt.status === 'confirmed') {
          verifiedSummary = `Tudo certo, ${first}! Confirmamos no nosso sistema que seu agendamento #${targetAppt.id} de ${svcName} no dia ${dateBr}, das ${targetAppt.start_time} às ${targetAppt.end_time}, com ${staffName}, já está confirmado.`;
        } else {
          await supabase
            .from('appointments')
            .update({
              status: 'confirmed',
              confirmed_via_whatsapp: true,
              confirmed_at: new Date().toISOString(),
            })
            .eq('id', targetAppt.id);

          if (targetAppt.client?.id && !String(targetAppt.client?.phone || '').trim() && senderDigits) {
            await supabase
              .from('profiles')
              .update({ phone: `+${senderDigits}` })
              .eq('id', targetAppt.client.id);
          }

          verifiedSummary = `Agendamento #${targetAppt.id} verificado e CONFIRMADO no banco de dados para ${targetClientName}: Serviço ${svcName}, dia ${dateBr}, das ${targetAppt.start_time} às ${targetAppt.end_time}, com ${staffName}. Enviaremos um lembrete duas horas antes.`;
        }

        const aiAck = await generateAiReply(targetClientName, text, verifiedSummary);
        const { audioUrl, sentAsAudio } = await sendTextAndOptionalVoice(msg.from, aiAck, `ack-${targetAppt.id}`);

        await supabase.from('whatsapp_messages').insert({
          recipient_role: 'client',
          recipient_phone: clientPhone,
          recipient_name: targetClientName,
          user_id: targetAppt.client_id || matched?.id || null,
          appointment_id: targetAppt.id,
          direction: 'outbound',
          kind: 'confirmation_ack',
          body: aiAck,
          delivery_status: 'sent',
          audio_url: audioUrl,
          sent_as_audio: sentAsAudio,
        });
        return;
      }
    }
  }

  const aiReply = await generateAiReply(clientName, text);
  const { audioUrl, sentAsAudio } = await sendTextAndOptionalVoice(msg.from, aiReply, 'ai');

  if (supabase) {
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
}

async function processOutboundQueue() {
  if (!supabase || processingQueue || !clientInstance || currentStatus !== 'connected') return;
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
        await supabase.from('whatsapp_messages').update({ delivery_status: 'failed' }).eq('id', item.id);
        continue;
      }

      try {
        await clientInstance.sendText(chatId, item.body);
        let audioUrl = null;
        let sentAsAudio = false;

        const settings = await getAgentSettings();
        if (item.recipient_role === 'client' && settings.voice_enabled) {
          const audio = await synthesizeGestVezVoice(item.body, settings.voice_name || 'pt-BR-FranciscaNeural');
          if (audio) {
            await clientInstance.sendPttFromBase64(chatId, audio.base64DataUrl, `msg-${item.id}.mp3`);
            sentAsAudio = true;
            audioUrl = await uploadVoiceAudioToStorage(audio.buffer, `msg-${item.id}`);
          }
        }

        await supabase
          .from('whatsapp_messages')
          .update({ delivery_status: 'sent', audio_url: audioUrl, sent_as_audio: sentAsAudio })
          .eq('id', item.id);
      } catch (err) {
        console.error(`[WPP] Erro ao enviar msg #${item.id}:`, err?.message || err);
        await supabase.from('whatsapp_messages').update({ delivery_status: 'failed' }).eq('id', item.id);
      }
    }
  } finally {
    processingQueue = false;
  }
}

async function runAutomationsTick() {
  if (!supabase || currentStatus !== 'connected') return;
  const { data: clinic } = await supabase.from('clinic_settings').select('*').eq('id', 1).maybeSingle();
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const nowMin = now.getHours() * 60 + now.getMinutes();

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
  lastError = '';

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

    const tokenRoot = path.join(process.cwd(), 'tokens');
    fs.mkdirSync(tokenRoot, { recursive: true });

    const tokenDir = path.join(tokenRoot, SESSION_NAME);
    if (resetTokens && fs.existsSync(tokenDir)) {
      fs.rmSync(tokenDir, { recursive: true, force: true });
    }
    if (fs.existsSync(tokenDir)) {
      for (const lockName of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
        try {
          fs.rmSync(path.join(tokenDir, lockName), { force: true });
        } catch {
          // ignore
        }
      }
    }

    const puppeteerOptions = {
      headless: HEADLESS,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--no-zygote',
      ],
    };
    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
      puppeteerOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
    }

    console.log(`[WPP] Iniciando sessão "${SESSION_NAME}" (headless=${HEADLESS}, exec=${puppeteerOptions.executablePath || 'bundled'})`);

    const client = await wppconnect.create({
      session: SESSION_NAME,
      folderNameToken: tokenRoot,
      headless: HEADLESS,
      logQR: true,
      autoClose: 0,
      disableWelcome: true,
      updatesLog: false,
      puppeteerOptions,
      catchQR: async (base64Qr, _asciiQR, attempts) => {
        const normalized = normalizeQr(base64Qr);
        if (normalized) {
          currentQr = normalized;
          currentStatus = 'qr_ready';
          qrUpdatedAt = new Date().toISOString();
          lastError = '';
          console.log(`[WPP] QR Code gerado (tentativa ${attempts})`);
          await updateAgentStatus({
            status: 'qr_ready',
            qr_code_base64: normalized,
            qr_updated_at: qrUpdatedAt,
            last_error: '',
          });
        }
      },
      statusFind: async (statusSession) => {
        const raw = String(statusSession || '').toLowerCase();
        console.log(`[WPP] statusFind: ${statusSession}`);
        if (['islogged', 'inchat', 'qrreadsuccess', 'chatsavailable'].some((k) => raw.includes(k))) {
          currentStatus = 'connected';
          currentQr = null;
          connectedAt = connectedAt || new Date().toISOString();
          lastError = '';
          await updateAgentStatus({
            status: 'connected',
            qr_code_base64: null,
            connected_at: connectedAt,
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
    connectedAt = new Date().toISOString();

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
      connected_at: connectedAt,
      last_error: '',
    });

    client.onMessage((message) => {
      handleIncomingWppMessage(message).catch((err) => console.error('[WPP] Erro onMessage:', err));
    });

    client.onStateChange(async (state) => {
      const s = String(state || '').toLowerCase();
      if (s.includes('conflict') || s.includes('unpaired') || s.includes('unlaunched')) {
        currentStatus = 'disconnected';
        lastError = `Estado WhatsApp: ${state}`;
        await updateAgentStatus({ status: 'disconnected', last_error: lastError });
      }
    });
  } catch (err) {
    console.error('[WPP] Erro ao iniciar WPPConnect:', err);
    currentStatus = 'disconnected';
    lastError = err?.message || 'Falha ao iniciar o WPPConnect.';
    await updateAgentStatus({ status: 'disconnected', last_error: lastError });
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
    connectedPhone = '';
    connectedName = '';
    connectedAt = null;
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
  if (!supabase) return;
  const { data } = await supabase
    .from('whatsapp_agent_status')
    .select('requested_action, voice_enabled, voice_name')
    .eq('id', 1)
    .maybeSingle();

  if (data) {
    voiceEnabled = Boolean(data.voice_enabled);
    voiceName = data.voice_name || voiceName;
  }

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

app.get('/status', (_req, res) => {
  res.json(buildStatusPayload());
});

app.get('/qr', (_req, res) => {
  res.json({
    status: currentStatus,
    qr_code_base64: currentQr,
    qr_updated_at: qrUpdatedAt,
    last_error: lastError,
  });
});

app.post('/config', async (req, res) => {
  const { voice_enabled, voice_name } = req.body || {};
  if (typeof voice_enabled === 'boolean') voiceEnabled = voice_enabled;
  if (typeof voice_name === 'string' && voice_name.trim()) voiceName = voice_name.trim();
  await updateAgentStatus({ voice_enabled: voiceEnabled, voice_name: voiceName });
  res.json(buildStatusPayload());
});

app.post('/connect', (_req, res) => {
  startWppSession(false);
  res.json({ ok: true, ...buildStatusPayload() });
});

app.post('/restart', (_req, res) => {
  startWppSession(true);
  res.json({ ok: true, ...buildStatusPayload() });
});

app.post('/disconnect', async (_req, res) => {
  await disconnectWppSession();
  res.json({ ok: true, ...buildStatusPayload() });
});

async function resolveVerifiedChatId(client, phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const candidates = [];
  if (digits.startsWith('55') && digits.length === 13) {
    candidates.push(`${digits}@c.us`, `${digits.slice(0, 4)}${digits.slice(5)}@c.us`);
  } else if (digits.length === 11) {
    candidates.push(`55${digits}@c.us`, `55${digits.slice(0, 2)}${digits.slice(3)}@c.us`);
  } else if (digits.length === 10) {
    candidates.push(`55${digits.slice(0, 2)}9${digits.slice(2)}@c.us`, `55${digits}@c.us`);
  } else {
    candidates.push(`${digits}@c.us`);
  }

  for (const cand of candidates) {
    try {
      const check = await client.checkNumberStatus(cand);
      if (check?.numberExists && check?.id?._serialized) {
        return check.id._serialized;
      }
    } catch {
      // try next candidate
    }
  }
  return candidates[0];
}

app.post('/send', async (req, res) => {
  const { phone, message } = req.body || {};
  const rawChatId = formatChatId(phone);
  if (!rawChatId || !String(message || '').trim()) {
    res.status(400).json({ error: 'Telefone e mensagem são obrigatórios.' });
    return;
  }
  if (!clientInstance || currentStatus !== 'connected') {
    res.status(503).json({ error: 'WPPConnect não está conectado no momento.' });
    return;
  }
  try {
    const digits = String(phone || '').replace(/\D/g, '');
    const tries = [];
    if (digits.startsWith('55') && digits.length === 13) {
      tries.push(`${digits}@c.us`, `${digits.slice(0, 4)}${digits.slice(5)}@c.us`);
    } else if (digits.length === 11) {
      tries.push(`55${digits}@c.us`, `55${digits.slice(0, 2)}${digits.slice(3)}@c.us`);
    } else {
      tries.push(rawChatId);
    }

    let lastErr = '';
    for (const cand of tries) {
      try {
        const verified = await clientInstance.checkNumberStatus(cand).catch(() => null);
        const targetId = verified?.id?._serialized || cand;
        await clientInstance.sendText(targetId, String(message).trim(), { createChat: true });
        res.json({ ok: true, chatId: targetId });
        return;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
    }
    res.status(500).json({ error: lastErr || 'Falha ao enviar mensagem.', tries });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// ---------------- MULTI-TENANT PER-PROVIDER SESSIONS ----------------
const providerSessions = new Map();

function getProviderState(providerId) {
  const key = String(providerId || '').trim();
  if (!providerSessions.has(key)) {
    providerSessions.set(key, {
      providerId: key,
      sessionName: `gendlez-${key.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)}`,
      client: null,
      starting: false,
      status: 'disconnected',
      qr: null,
      qrUpdatedAt: null,
      connectedPhone: '',
      connectedName: '',
      connectedAt: null,
      voiceEnabled: true,
      voiceName: process.env.WPP_VOICE_NAME || 'pt-BR-FranciscaNeural',
      lastError: '',
    });
  }
  return providerSessions.get(key);
}

function buildProviderPayload(st) {
  return {
    id: 1,
    provider_id: st.providerId,
    status: st.status,
    qr_code_base64: st.qr,
    qr_updated_at: st.qrUpdatedAt,
    connected_phone: st.connectedPhone,
    connected_name: st.connectedName,
    connected_at: st.connectedAt,
    voice_enabled: st.voiceEnabled,
    voice_name: st.voiceName,
    agent_url: '/wpp-api',
    requested_action: 'none',
    last_error: st.lastError,
    updated_at: new Date().toISOString(),
  };
}

async function syncProviderStatusToDb(st) {
  if (!supabase) return;
  try {
    await supabase
      .from('whatsapp_agent_status')
      .upsert(
        {
          provider_id: st.providerId,
          session_name: st.sessionName,
          status: st.status,
          qr_code_base64: st.qr,
          qr_updated_at: st.qrUpdatedAt,
          connected_phone: st.connectedPhone,
          connected_name: st.connectedName,
          connected_at: st.connectedAt,
          voice_enabled: st.voiceEnabled,
          voice_name: st.voiceName,
          last_error: st.lastError,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'provider_id' }
      );
  } catch {
    // ignore if migration_v11 not yet applied
  }
}

async function startProviderWppSession(providerId, resetTokens = false) {
  const st = getProviderState(providerId);
  if (st.starting) return;
  st.starting = true;
  st.status = 'starting';
  st.lastError = '';
  if (resetTokens) st.qr = null;
  await syncProviderStatusToDb(st);

  try {
    if (st.client) {
      try {
        await st.client.close();
      } catch {
        // ignore
      }
      st.client = null;
    }

    const tokenRoot = path.join(process.cwd(), 'tokens');
    fs.mkdirSync(tokenRoot, { recursive: true });
    const tokenDir = path.join(tokenRoot, st.sessionName);
    if (resetTokens && fs.existsSync(tokenDir)) {
      fs.rmSync(tokenDir, { recursive: true, force: true });
    }
    if (fs.existsSync(tokenDir)) {
      for (const lockName of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
        try {
          fs.rmSync(path.join(tokenDir, lockName), { force: true });
        } catch {
          // ignore
        }
      }
    }

    const puppeteerOptions = {
      headless: HEADLESS,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--no-zygote',
      ],
    };
    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
      puppeteerOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
    }

    const client = await wppconnect.create({
      session: st.sessionName,
      folderNameToken: tokenRoot,
      headless: HEADLESS,
      logQR: true,
      autoClose: 0,
      disableWelcome: true,
      updatesLog: false,
      puppeteerOptions,
      catchQR: async (base64Qr) => {
        const normalized = normalizeQr(base64Qr);
        if (normalized) {
          st.qr = normalized;
          st.status = 'qr_ready';
          st.qrUpdatedAt = new Date().toISOString();
          st.lastError = '';
          await syncProviderStatusToDb(st);
        }
      },
      statusFind: async (statusSession) => {
        const raw = String(statusSession || '').toLowerCase();
        if (['islogged', 'inchat', 'qrreadsuccess', 'chatsavailable'].some((k) => raw.includes(k))) {
          st.status = 'connected';
          st.qr = null;
          st.connectedAt = st.connectedAt || new Date().toISOString();
          await syncProviderStatusToDb(st);
        } else if (['notlogged', 'desconnectedmobile', 'browserclose'].some((k) => raw.includes(k))) {
          st.status = 'disconnected';
          await syncProviderStatusToDb(st);
        }
      },
    });

    st.client = client;
    st.status = 'connected';
    st.qr = null;
    st.connectedAt = new Date().toISOString();
    try {
      const host = await client.getHostDevice();
      st.connectedPhone = host?.id?.user || host?.wid?.user || '';
      st.connectedName = host?.pushname || 'WhatsApp Fornecedor';
    } catch {
      // ignore
    }
    await syncProviderStatusToDb(st);

    client.onMessage(async (msg) => {
      try {
        if (!msg || msg.fromMe || msg.isGroupMsg || msg.from === 'status@broadcast') return;
        const body = String(msg.body || '').trim();
        if (!body) return;
        const senderName = msg.sender?.pushname || msg.notifyName || 'Cliente';
        const res = await fetch(`${AI_AGENT_URL}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: body,
            clientName: senderName,
            providerId: st.providerId,
            includeAudio: false,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.reply) {
            await client.sendText(msg.from, data.reply);
          }
        }
      } catch {
        // ignore
      }
    });
  } catch (err) {
    st.status = 'disconnected';
    st.lastError = err instanceof Error ? err.message : String(err);
    await syncProviderStatusToDb(st);
  } finally {
    st.starting = false;
  }
}

async function disconnectProviderWppSession(providerId) {
  const st = getProviderState(providerId);
  try {
    if (st.client) {
      try {
        await st.client.logout();
      } catch {
        // ignore
      }
      try {
        await st.client.close();
      } catch {
        // ignore
      }
      st.client = null;
    }
  } finally {
    st.status = 'disconnected';
    st.qr = null;
    st.connectedPhone = '';
    st.connectedName = '';
    st.connectedAt = null;
    await syncProviderStatusToDb(st);
  }
}

app.get('/sessions/:providerId/status', (req, res) => {
  res.json(buildProviderPayload(getProviderState(req.params.providerId)));
});

app.get('/sessions/:providerId/qr', (req, res) => {
  const st = getProviderState(req.params.providerId);
  res.json({
    status: st.status,
    qr_code_base64: st.qr,
    qr_updated_at: st.qrUpdatedAt,
    last_error: st.lastError,
  });
});

app.post('/sessions/:providerId/config', async (req, res) => {
  const st = getProviderState(req.params.providerId);
  const { voice_enabled, voice_name } = req.body || {};
  if (typeof voice_enabled === 'boolean') st.voiceEnabled = voice_enabled;
  if (typeof voice_name === 'string' && voice_name.trim()) st.voiceName = voice_name.trim();
  await syncProviderStatusToDb(st);
  res.json(buildProviderPayload(st));
});

app.post('/sessions/:providerId/connect', (req, res) => {
  const { providerId } = req.params;
  startProviderWppSession(providerId, false);
  res.json({ ok: true, ...buildProviderPayload(getProviderState(providerId)) });
});

app.post('/sessions/:providerId/restart', (req, res) => {
  const { providerId } = req.params;
  startProviderWppSession(providerId, true);
  res.json({ ok: true, ...buildProviderPayload(getProviderState(providerId)) });
});

app.post('/sessions/:providerId/disconnect', async (req, res) => {
  const { providerId } = req.params;
  await disconnectProviderWppSession(providerId);
  res.json({ ok: true, ...buildProviderPayload(getProviderState(providerId)) });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`WB Studio WPPConnect Agent rodando na porta ${PORT}`);
  if (AUTO_START || fs.existsSync(path.join(process.cwd(), 'tokens', SESSION_NAME))) {
    startWppSession(false);
  }
});

setInterval(() => pollAdminCommands().catch(() => undefined), 3000);
setInterval(() => processOutboundQueue().catch(() => undefined), 4000);
setInterval(() => runAutomationsTick().catch(() => undefined), 60000);
