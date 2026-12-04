import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Sparkles,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { backend } from '../lib/backend';
import { formatDateBR, formatMoney, type Appointment, type User } from '../types';

interface AppointmentsListProps {
  user: User;
  appointments: Appointment[];
  onRefresh: () => Promise<void>;
  onOpenEvaluationAction: (appt: Appointment) => void;
  onOpenPhotos: (appt: Appointment) => void;
  onOpenWhatsApp: () => void;
}

export function AppointmentsList({
  user,
  appointments,
  onRefresh,
  onOpenEvaluationAction,
  onOpenPhotos,
  onOpenWhatsApp,
}: AppointmentsListProps) {
  const [filter, setFilter] = useState<'all' | 'pending_confirmation' | 'confirmed' | 'evaluation' | 'completed'>('all');
  const [busyId, setBusyId] = useState<number | null>(null);

  const isStaffOrAdmin = user.role === 'admin' || user.role === 'staff';
  const title = user.role === 'client' ? 'Minhas Agendas' : 'Agendados';

  const filtered = useMemo(() => {
    return appointments.filter((a) => {
      if (filter === 'all') return true;
      if (filter === 'evaluation') return a.type === 'evaluation';
      return a.status === filter;
    });
  }, [appointments, filter]);

  const handleCancel = async (id: number) => {
    setBusyId(id);
    try {
      await backend.cancelAppointment(id);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const statusInfo = (appt: Appointment) => {
    switch (appt.status) {
      case 'confirmed':
        return {
          label: appt.confirmed_via_whatsapp ? 'Confirmado via WhatsApp' : 'Confirmado',
          cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        };
      case 'pending_confirmation':
        return {
          label: 'Aguardando WhatsApp',
          cls: 'bg-amber-100 text-amber-800 border-amber-200',
        };
      case 'in_progress':
        return {
          label: 'Em atendimento',
          cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        };
      case 'completed':
        return {
          label: 'Concluído',
          cls: 'bg-slate-200 text-slate-800 border-slate-300',
        };
      case 'cancelled':
        return {
          label: 'Cancelado',
          cls: 'bg-rose-100 text-rose-700 border-rose-200',
        };
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div>
          <h1 className="text-lg font-extrabold">{title}</h1>
          <p className="text-[11px] opacity-70 mt-0.5">
            {user.role === 'client'
              ? 'Suas agendas e confirmações exclusivas.'
              : 'Todos os clientes agendados, avaliações e fotos.'}
          </p>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'pending_confirmation', label: 'Pendentes' },
            { id: 'confirmed', label: 'Confirmados' },
            { id: 'evaluation', label: 'Avaliações' },
            { id: 'completed', label: 'Concluídos' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold border transition"
              style={
                filter === tab.id
                  ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                  : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
              }
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="brand-card p-8 text-center">
          <p className="text-xs font-bold">Nenhum agendamento nesta visualização.</p>
          <p className="text-[11px] opacity-70 mt-1">
            Use a aba <strong>Agenda</strong> para marcar um horário.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((appt) => {
            const st = statusInfo(appt);
            const beforeCount = appt.photos.filter((p) => p.phase === 'before').length;
            const afterCount = appt.photos.filter((p) => p.phase === 'after').length;
            const totalPhotos = beforeCount + afterCount;

            return (
              <div key={appt.id} className="brand-card p-4 space-y-3">
                {/* Linha 1: Categoria + Status + Valor/Tipo */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: appt.category_color || 'var(--brand-primary)' }}
                    >
                      {appt.category_name}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${st.cls}`}>
                      {appt.status === 'confirmed' && <CheckCircle2 className="mr-1 inline h-3 w-3" />}
                      {st.label}
                    </span>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      appt.type === 'evaluation'
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {appt.type === 'evaluation'
                      ? 'Avaliação Gratuita'
                      : `${appt.payment_status === 'paid' ? 'Pago' : 'A pagar'} • ${formatMoney(appt.amount_cents)}`}
                  </span>
                </div>

                {/* Título do Serviço */}
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold leading-snug">{appt.service_name}</h3>
                  {appt.execution_mode === 'on_the_spot' && (
                    <span className="shrink-0 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                      Na hora
                    </span>
                  )}
                </div>

                {/* Bloco de dados limpo em largura total (sem quebra espremida) */}
                <div
                  className="rounded-2xl p-3 space-y-1.5 text-xs"
                  style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 opacity-70">
                      <Clock className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
                      Data e Horário
                    </span>
                    <span className="font-bold">
                      {formatDateBR(appt.date)} • {appt.start_time} às {appt.end_time}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 opacity-70">
                      <UserIcon className="h-3.5 w-3.5" />
                      Profissional
                    </span>
                    <span className="font-semibold text-right">{appt.staff_name}</span>
                  </div>

                  {isStaffOrAdmin && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="opacity-70">Cliente</span>
                      <span className="font-semibold text-right">
                        {appt.client_name} {appt.client_phone ? `• ${appt.client_phone}` : ''}
                      </span>
                    </div>
                  )}

                  {appt.notes && (
                    <p className="pt-1 text-[11px] opacity-75 italic border-t" style={{ borderColor: 'var(--border)' }}>
                      “{appt.notes}”
                    </p>
                  )}
                </div>

                {appt.type === 'evaluation' && (
                  <a
                    href={appt.google_maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="brand-soft-box flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold"
                  >
                    <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--brand-accent)' }} />
                    Ver endereço no Google Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}

                {appt.evaluation_outcome && (
                  <div className="rounded-xl bg-sky-50 px-3 py-2 text-[11px] text-sky-900 font-semibold">
                    Desfecho:{' '}
                    {appt.evaluation_outcome === 'rescheduled'
                      ? 'Nova agenda criada para o procedimento'
                      : 'Atendimento iniciado na hora'}
                  </div>
                )}

                {appt.photos.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pt-1">
                    <span className="text-[10px] font-bold opacity-65 shrink-0">
                      {beforeCount}/3 Antes • {afterCount}/3 Depois:
                    </span>
                    {appt.photos.map((photo) => (
                      <div key={photo.id} className="relative shrink-0">
                        <img
                          src={photo.file_url}
                          alt={`${photo.phase} ${photo.slot_index}`}
                          className="h-12 w-12 rounded-xl object-cover border border-black/10"
                        />
                        <span
                          className={`absolute -bottom-1 -right-1 rounded px-1 text-[9px] font-bold text-white ${
                            photo.phase === 'before' ? 'bg-amber-600' : 'bg-emerald-600'
                          }`}
                        >
                          {photo.phase === 'before' ? 'A' : 'D'}
                          {photo.slot_index}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Barra inferior de ações */}
                <div className="flex items-center gap-2 pt-1">
                  {user.role === 'client' && appt.status === 'pending_confirmation' && (
                    <button
                      type="button"
                      onClick={onOpenWhatsApp}
                      className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Confirmar no WhatsApp
                    </button>
                  )}

                  {isStaffOrAdmin && appt.type === 'evaluation' && appt.status !== 'cancelled' && !appt.evaluation_outcome && (
                    <button
                      type="button"
                      onClick={() => onOpenEvaluationAction(appt)}
                      className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Desfecho da Avaliação
                    </button>
                  )}

                  {isStaffOrAdmin && appt.type !== 'evaluation' && appt.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => onOpenPhotos(appt)}
                      className="brand-btn-dark flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Fotos ({totalPhotos}/6)
                    </button>
                  )}

                  {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={busyId === appt.id}
                      onClick={() => handleCancel(appt.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-semibold opacity-75 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
