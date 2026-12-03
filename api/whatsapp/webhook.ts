import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

function isConfirmationText(text: string): boolean {
  const norm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return /\b(confirmar|confirmo|confirmado|sim|ok|vou sim|estarei la|combinado)\b/.test(norm);
}

async function forwardWhatsApp(to: string, text: string) {
  const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL;
  if (!webhookUrl || !to) return;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.WHATSAPP_API_TOKEN
          ? { Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({ to, text }),
    });
  } catch {
    // Keep resilient
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    res.status(500).json({ error: 'Supabase server credentials not configured.' });
    return;
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { phone, text, userId, appointmentId } = (req.body || {}) as {
    phone?: string;
    text?: string;
    userId?: string;
    appointmentId?: number;
  };

  if (!text?.trim()) {
    res.status(400).json({ error: 'Mensagem de texto é obrigatória.' });
    return;
  }

  let profile: { id: string; name: string; phone: string } | null = null;
  if (userId) {
    const { data } = await supabase.from('profiles').select('id, name, phone').eq('id', userId).maybeSingle();
    profile = data;
  } else if (phone) {
    const cleanPhone = phone.replace(/\D/g, '');
    const { data } = await supabase.from('profiles').select('id, name, phone').eq('role', 'client');
    profile = (data || []).find((p) => p.phone.replace(/\D/g, '') === cleanPhone && cleanPhone.length > 0) || null;
  }

  const clientName = profile?.name || 'Cliente';
  const clientPhone = profile?.phone || phone || 'WhatsApp';

  await supabase.from('whatsapp_messages').insert({
    recipient_role: 'client',
    recipient_phone: clientPhone,
    recipient_name: clientName,
    user_id: profile?.id || null,
    appointment_id: appointmentId || null,
    direction: 'inbound',
    kind: 'confirmation_reply',
    body: text.trim(),
  });

  if (isConfirmationText(text) && profile) {
    const query = supabase
      .from('appointments')
      .select('id, date, start_time, end_time, services(name)')
      .eq('client_id', profile.id)
      .eq('status', 'pending_confirmation')
      .order('date', { ascending: true })
      .order('start_time', { ascending: true })
      .limit(1);

    const { data: pendingList } = appointmentId
      ? await supabase
          .from('appointments')
          .select('id, date, start_time, end_time, services(name)')
          .eq('id', appointmentId)
          .eq('client_id', profile.id)
          .eq('status', 'pending_confirmation')
      : await query;

    const pending = pendingList?.[0] as
      | { id: number; date: string; start_time: string; end_time: string; services: { name: string } | null }
      | undefined;

    if (pending) {
      await supabase
        .from('appointments')
        .update({
          status: 'confirmed',
          confirmed_via_whatsapp: true,
          confirmed_at: new Date().toISOString(),
        })
        .eq('id', pending.id);

      const ackText = `Presença CONFIRMADA! ✅ Obrigado, ${clientName.split(' ')[0]}! Seu atendimento de *${pending.services?.name || 'Procedimento'}* em ${pending.date} (${pending.start_time} às ${pending.end_time}) já aparece como confirmado no sistema.`;

      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: clientPhone,
        recipient_name: clientName,
        user_id: profile.id,
        appointment_id: pending.id,
        direction: 'outbound',
        kind: 'confirmation_ack',
        body: ackText,
      });

      await forwardWhatsApp(clientPhone, ackText);
      res.status(200).json({ confirmedAppointmentId: pending.id, reply: ackText });
      return;
    }
  }

  const { data: clinic } = await supabase.from('clinic_settings').select('*').eq('id', 1).single();
  let aiReply = `Oi ${clientName.split(' ')[0]}! 👋 Sou o assistente da ${clinic?.name || 'clínica'}. Posso te ajudar a concluir seu agendamento ou enviar o link da Avaliação Presencial gratuita no Google Maps!`;

  if (process.env.GEMINI_API_KEY) {
    try {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Assistente WhatsApp em PT-BR para ${clinic?.name}. Endereço: ${clinic?.address}. Maps: ${clinic?.google_maps_url}. Responda ao cliente ${clientName}: "${text}"`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (geminiRes.ok) {
        const gData = (await geminiRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        aiReply = gData.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || aiReply;
      }
    } catch {
      // keep fallback
    }
  }

  await supabase.from('whatsapp_messages').insert({
    recipient_role: 'client',
    recipient_phone: clientPhone,
    recipient_name: clientName,
    user_id: profile?.id || null,
    appointment_id: appointmentId || null,
    direction: 'outbound',
    kind: 'ai_chat',
    body: aiReply,
  });

  await forwardWhatsApp(clientPhone, aiReply);
  res.status(200).json({ confirmedAppointmentId: null, reply: aiReply });
}
