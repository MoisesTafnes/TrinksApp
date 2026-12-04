import { useEffect, useMemo, useState } from 'react';
import { BellRing, Bot, CheckCheck, Send, Smartphone, Store } from 'lucide-react';
import { backend } from '../lib/backend';
import type { Appointment, User, WhatsAppMessage } from '../types';

interface WhatsAppSimulatorProps {
  user: User;
  appointments: Appointment[];
  onRefreshAppointments: () => Promise<void>;
}

export function WhatsAppSimulator({
  user,
  appointments,
  onRefreshAppointments,
}: WhatsAppSimulatorProps) {
  const [phoneTab, setPhoneTab] = useState<'client' | 'provider'>('client');
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');

  const isStaffOrAdmin = user.role === 'admin' || user.role === 'staff';

  const loadMessages = async () => {
    try {
      const list = await backend.getWhatsAppMessages(user, isStaffOrAdmin ? phoneTab : undefined);
      setMessages(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadMessages();
  }, [phoneTab, user.id]);

  const pendingAppts = useMemo(
    () => appointments.filter((a) => a.status === 'pending_confirmation'),
    [appointments]
  );

  const upcomingAppts = useMemo(
    () => appointments.filter((a) => a.status === 'pending_confirmation' || a.status === 'confirmed'),
    [appointments]
  );

  const sendReply = async (textToSend: string, targetUserId?: string, appointmentId?: number) => {
    if (!textToSend.trim()) return;
    setSending(true);
    setFeedback('');
    try {
      const res = await backend.sendInboundWhatsApp(user, {
        text: textToSend,
        targetUserId: targetUserId ?? (user.role === 'client' ? user.id : pendingAppts[0]?.client_id),
        appointmentId,
      });
      setReplyText('');
      await loadMessages();
      await onRefreshAppointments();
      if (res.confirmedAppointmentId) {
        setFeedback('Comparecimento confirmado pelo WhatsApp! O status já mudou para Confirmado no sistema.');
      }
    } finally {
      setSending(false);
    }
  };

  const triggerReminder2h = async (apptId: number) => {
    setSending(true);
    try {
      await backend.simulateAutomation({ appointmentId: apptId });
      setFeedback('Lembrete de 2 horas antes enviado para o WhatsApp do cliente!');
      await loadMessages();
      await onRefreshAppointments();
    } finally {
      setSending(false);
    }
  };

  const triggerAbandonedDay = async (day: 1 | 2 | 3) => {
    setSending(true);
    try {
      const targetClient = user.role === 'client' ? user.id : appointments[0]?.client_id;
      await backend.simulateAutomation({ abandonedDay: day, clientId: targetClient });
      setFeedback(`IA de abandono (Dia ${day}/3) enviada no WhatsApp do cliente!`);
      await loadMessages();
    } finally {
      setSending(false);
    }
  };

  const kindLabel = (kind: string) => {
    const map: Record<string, string> = {
      booking_client: 'Agenda Cliente',
      booking_provider: 'Aviso Prestador',
      confirmation_reply: 'Resposta Cliente',
      confirmation_ack: 'Confirmado',
      reminder_2h: 'Lembrete 2h antes',
      abandoned_day_1: 'IA Dia 1/3',
      abandoned_day_2: 'IA Dia 2/3',
      abandoned_day_3: 'IA Dia 3/3',
      ai_chat: 'Assistente IA',
    };
    return map[kind] || kind;
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2.5">
        <div>
          <h1 className="text-lg font-extrabold">Assistente WhatsApp & IA</h1>
          <p className="text-[11px] opacity-70 mt-0.5">
            Notificações diferentes para cliente e prestador, confirmação, lembrete 2h antes e follow-up de 3 dias.
          </p>
        </div>

        {isStaffOrAdmin && (
          <div className="grid grid-cols-2 rounded-2xl bg-black/5 p-1">
            <button
              type="button"
              onClick={() => setPhoneTab('client')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold transition"
              style={
                phoneTab === 'client'
                  ? { backgroundColor: 'var(--surface)', color: 'var(--text)' }
                  : { color: '#64748b' }
              }
            >
              <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
              Celular Cliente
            </button>
            <button
              type="button"
              onClick={() => setPhoneTab('provider')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold transition"
              style={
                phoneTab === 'provider'
                  ? { backgroundColor: 'var(--surface)', color: 'var(--text)' }
                  : { color: '#64748b' }
              }
            >
              <Store className="h-3.5 w-3.5 text-indigo-600" />
              Celular Prestador
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          {feedback}
        </div>
      )}

      <div className="space-y-4">
        <div className="flex flex-col rounded-3xl border border-slate-200 bg-[#efeae2] overflow-hidden shadow-sm min-h-[380px] max-h-[460px]">
          <div className="flex items-center justify-between bg-[#075e54] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500 font-bold">
                <Bot className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-sm font-bold">
                  {phoneTab === 'provider' ? 'Celular do Prestador (Notificações)' : 'Studio Essence • WhatsApp IA'}
                </p>
                <p className="text-[11px] text-emerald-100">
                  {phoneTab === 'provider' ? 'Recebe resumo operacional dos agendamentos' : 'Online • Confirmação & Lembretes'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-sm rounded-2xl bg-white/90 p-4 text-center text-xs text-slate-600 shadow-sm">
                Nenhuma mensagem nesta caixa ainda. Faça um agendamento ou dispare uma simulação ao lado!
              </div>
            ) : (
              messages.map((msg) => {
                const isInbound = msg.direction === 'inbound';
                return (
                  <div key={msg.id} className={`flex flex-col ${isInbound ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs shadow-sm whitespace-pre-line ${
                        isInbound ? 'bg-[#d9fdd3] text-slate-900 rounded-tr-none' : 'bg-white text-slate-900 rounded-tl-none'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-700">
                        <span>{kindLabel(msg.kind)}</span>
                        {isStaffOrAdmin && <span className="text-slate-400">{msg.recipient_name}</span>}
                      </div>
                      <p className="leading-relaxed">{msg.body}</p>
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                        <span>
                          {new Date(msg.created_at).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <CheckCheck className="h-3 w-3 text-sky-500" />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {phoneTab === 'client' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendReply(replyText);
              }}
              className="flex items-center gap-2 bg-[#f0f2f5] p-3 border-t border-slate-200"
            >
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder='Digite "CONFIRMAR" ou pergunte algo à IA...'
                className="flex-1 rounded-full bg-white px-4 py-2.5 text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00a884] text-white shadow hover:bg-[#008f70] disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              1. Confirmar Comparecimento
            </h2>
            {pendingAppts.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhuma agenda aguardando confirmação no momento.</p>
            ) : (
              pendingAppts.map((ap) => (
                <div key={ap.id} className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                  <p className="text-xs font-bold text-slate-900">{ap.service_name}</p>
                  <p className="text-[11px] text-slate-600">
                    {ap.client_name} • {ap.date} ({ap.start_time}–{ap.end_time})
                  </p>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => sendReply('CONFIRMAR', ap.client_id, ap.id)}
                    className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Enviar "CONFIRMAR" no WhatsApp
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              2. Testar Lembrete (2h antes)
            </h2>
            {upcomingAppts.length === 0 ? (
              <p className="text-xs text-slate-500">Crie um agendamento para testar o lembrete.</p>
            ) : (
              <button
                type="button"
                disabled={sending}
                onClick={() => triggerReminder2h(upcomingAppts[0].id)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 py-2.5 text-xs font-bold text-white hover:bg-sky-700"
              >
                <BellRing className="h-3.5 w-3.5" />
                Disparar Lembrete 2h Antes
              </button>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-sm">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              3. Testar IA de Abandono (3 dias)
            </h2>
            <p className="text-[11px] text-slate-500">
              Simula o contato da IA quando o cliente entra no sistema e não conclui o agendamento.
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {[1, 2, 3].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={sending}
                  onClick={() => triggerAbandonedDay(d as 1 | 2 | 3)}
                  className="rounded-xl border border-slate-200 bg-slate-50 py-2 text-[11px] font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition"
                >
                  Dia {d}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
