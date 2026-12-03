import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (process.env.CRON_SECRET) {
    const authHeader = req.headers.authorization;
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    res.status(500).json({ error: 'Supabase server credentials not configured.' });
    return;
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data: clinic } = await supabase.from('clinic_settings').select('*').eq('id', 1).single();

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const nowMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();

  let remindersSent = 0;
  let abandonedSent = 0;

  // 1. Lembrete 2 horas antes
  const { data: appts } = await supabase
    .from('appointments')
    .select('id, client_id, date, start_time, end_time, profiles!appointments_client_id_fkey(name, phone), services(name)')
    .eq('date', todayStr)
    .eq('reminder_2h_sent', false)
    .in('status', ['pending_confirmation', 'confirmed']);

  for (const appt of appts || []) {
    const [hh, mm] = String(appt.start_time).split(':').map(Number);
    const diff = hh * 60 + mm - nowMinutes;
    if (diff >= 0 && diff <= 120) {
      const client = (appt as unknown as { profiles?: { name: string; phone: string } }).profiles;
      const svc = (appt as unknown as { services?: { name: string } }).services;
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: client?.phone || 'Sem WhatsApp',
        recipient_name: client?.name || 'Cliente',
        user_id: appt.client_id,
        appointment_id: appt.id,
        direction: 'outbound',
        kind: 'reminder_2h',
        body: `⏰ *Lembrete — Faltam 2 horas!* Olá ${(client?.name || 'Cliente').split(' ')[0]}, lembramos do seu horário hoje (${appt.date}) das *${appt.start_time} às ${appt.end_time}* para *${svc?.name || 'Atendimento'}*.\n📍 ${clinic?.address}\n🗺️ ${clinic?.google_maps_url}`,
      });
      await supabase.from('appointments').update({ reminder_2h_sent: true }).eq('id', appt.id);
      remindersSent++;
    }
  }

  // 2. Follow-up IA de 3 dias para quem acessou e não agendou
  const { data: sessions } = await supabase
    .from('abandoned_sessions')
    .select('*, profiles(name, phone)')
    .eq('status', 'active');

  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  for (const sess of sessions || []) {
    const client = (sess as unknown as { profiles?: { name: string; phone: string } }).profiles;
    const firstName = (client?.name || 'Cliente').split(' ')[0];

    if (!sess.day_1_sent_at && nowMs - new Date(sess.visited_at).getTime() >= 60 * 60 * 1000) {
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: client?.phone || 'Sem WhatsApp',
        recipient_name: client?.name || 'Cliente',
        user_id: sess.client_id,
        direction: 'outbound',
        kind: 'abandoned_day_1',
        body: `Oi ${firstName}! 🤖✨ Notamos que você acessou o sistema da ${clinic?.name || 'clínica'}, mas não concluiu seu agendamento. Precisa de ajuda? (Dia 1/3)`,
      });
      await supabase.from('abandoned_sessions').update({ day_1_sent_at: nowIso }).eq('id', sess.id);
      abandonedSent++;
    } else if (
      sess.day_1_sent_at &&
      !sess.day_2_sent_at &&
      nowMs - new Date(sess.day_1_sent_at).getTime() >= 24 * 60 * 60 * 1000
    ) {
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: client?.phone || 'Sem WhatsApp',
        recipient_name: client?.name || 'Cliente',
        user_id: sess.client_id,
        direction: 'outbound',
        kind: 'abandoned_day_2',
        body: `Olá ${firstName}! 💬 Passando para saber se podemos ajudar a finalizar seu agendamento ou marcar uma Avaliação Presencial gratuita. (Dia 2/3)`,
      });
      await supabase.from('abandoned_sessions').update({ day_2_sent_at: nowIso }).eq('id', sess.id);
      abandonedSent++;
    } else if (
      sess.day_2_sent_at &&
      !sess.day_3_sent_at &&
      nowMs - new Date(sess.day_2_sent_at).getTime() >= 24 * 60 * 60 * 1000
    ) {
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: client?.phone || 'Sem WhatsApp',
        recipient_name: client?.name || 'Cliente',
        user_id: sess.client_id,
        direction: 'outbound',
        kind: 'abandoned_day_3',
        body: `Oi ${firstName}! 🌟 Último aviso do nosso assistente: quando quiser concluir seu agendamento, basta responder por aqui ou abrir seu espaço no app. (Dia 3/3)`,
      });
      await supabase
        .from('abandoned_sessions')
        .update({ day_3_sent_at: nowIso, status: 'completed' })
        .eq('id', sess.id);
      abandonedSent++;
    }
  }

  res.status(200).json({ ok: true, remindersSent, abandonedSent });
}
