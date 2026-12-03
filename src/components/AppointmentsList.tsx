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
          label: 'Aguardando confirmação WhatsApp',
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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">{title}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {user.role === 'client'
              ? 'Espaço exclusivo com apenas os seus agendamentos e confirmações.'
              : 'Visão completa de todos os clientes agendados, avaliações e registros fotográficos.'}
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
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                filter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-bold text-slate-700">Nenhum agendamento encontrado nesta visualização.</p>
          <p className="text-xs text-slate-500 mt-1">
            Use a aba <strong>Agenda</strong> para marcar um horário com pagamento prévio ou avaliação presencial.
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
              <div
                key={appt.id}
                className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm transition hover:border-slate-300"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: appt.category_color || '#059669' }}
                      >
                        {appt.category_name}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>
                        {appt.status === 'confirmed' && <CheckCircle2 className="mr-1 inline h-3 w-3" />}
                        {st.label}
                      </span>
                      {appt.type === 'evaluation' ? (
                        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
                          Avaliação Presencial (Sem pagamento)
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          {appt.payment_status === 'paid'
                            ? `Pago (${appt.payment_method?.toUpperCase() || 'PIX'}) • ${formatMoney(appt.amount_cents)}`
                            : `A pagar • ${formatMoney(appt.amount_cents)}`}
                        </span>
                      )}
                      {appt.execution_mode === 'on_the_spot' && (
                        <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold text-purple-800">
                          Atendimento na Hora
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900">{appt.service_name}</h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Clock className="h-3.5 w-3.5 text-emerald-600" />
                        {formatDateBR(appt.date)} • {appt.start_time} às {appt.end_time}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                        Responsável: <strong>{appt.staff_name}</strong>
                      </span>
                      {isStaffOrAdmin && (
                        <span className="inline-flex items-center gap-1 text-slate-700">
                          Cliente: <strong>{appt.client_name}</strong> ({appt.client_phone || appt.client_email})
                        </span>
                      )}
                    </div>

                    {appt.notes && <p className="text-xs text-slate-500 italic">“{appt.notes}”</p>}

                    {appt.type === 'evaluation' && (
                      <div className="pt-1">
                        <a
                          href={appt.google_maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:underline"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Ver endereço da avaliação no Google Maps
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                    {user.role === 'client' && appt.status === 'pending_confirmation' && (
                      <button
                        type="button"
                        onClick={onOpenWhatsApp}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Confirmar no WhatsApp
                      </button>
                    )}

                    {isStaffOrAdmin && appt.type === 'evaluation' && appt.status !== 'cancelled' && !appt.evaluation_outcome && (
                      <button
                        type="button"
                        onClick={() => onOpenEvaluationAction(appt)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-700"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Desfecho da Avaliação
                      </button>
                    )}

                    {isStaffOrAdmin && appt.type !== 'evaluation' && appt.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => onOpenPhotos(appt)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition ${
                          totalPhotos === 6
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Fotos Antes/Depois ({totalPhotos}/6)
                      </button>
                    )}

                    {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={busyId === appt.id}
                        onClick={() => handleCancel(appt.id)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancelar
                      </button>
                    )}
                  </div>
                </div>

                {appt.evaluation_outcome && (
                  <div className="mt-3 rounded-2xl bg-sky-50 px-3.5 py-2 text-xs text-sky-900">
                    Desfecho registrado:{' '}
                    <strong>
                      {appt.evaluation_outcome === 'rescheduled'
                        ? 'Nova agenda criada para o procedimento'
                        : 'Atendimento iniciado na hora'}
                    </strong>
                  </div>
                )}

                {appt.photos.length > 0 && (
                  <div className="mt-3 flex items-center gap-2 overflow-x-auto border-t border-slate-100 pt-3">
                    <span className="text-[11px] font-bold text-slate-500 shrink-0">
                      Registro ({beforeCount}/3 Antes • {afterCount}/3 Depois):
                    </span>
                    {appt.photos.map((photo) => (
                      <div key={photo.id} className="relative shrink-0">
                        <img
                          src={photo.file_url}
                          alt={`${photo.phase} ${photo.slot_index}`}
                          className="h-12 w-12 rounded-xl object-cover border border-slate-200"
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
