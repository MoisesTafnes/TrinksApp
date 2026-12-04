import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Camera,
  Check,
  ExternalLink,
  MapPin,
  MessageCircle,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { backend } from '../lib/backend';
import {
  CANCEL_MIN_HOURS,
  RESCHEDULE_WINDOW_HOURS,
  formatDateBR,
  formatDateTimeBR,
  formatMoney,
  getEffectiveCreditStatus,
  hoursUntilAppointment,
  type Appointment,
  type Service,
  type User,
} from '../types';
import { WhatsAppSymbolSvg } from './AdminPanel';
import { normalizeBrWhatsApp } from './BookingHome';
import { RescheduleModal } from './RescheduleModal';

interface AppointmentsListProps {
  user: User;
  clinicName: string;
  clinicWhatsapp: string;
  services: Service[];
  appointments: Appointment[];
  onRefresh: () => Promise<void>;
  onOpenEvaluationAction: (appt: Appointment) => void;
  onOpenPhotos: (appt: Appointment) => void;
}

export function AppointmentsList({
  user,
  clinicName,
  clinicWhatsapp,
  services,
  appointments,
  onRefresh,
  onOpenEvaluationAction,
  onOpenPhotos,
}: AppointmentsListProps) {
  const [filter, setFilter] = useState<'all' | 'pending_confirmation' | 'confirmed' | 'evaluation' | 'completed'>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmCancelAppt, setConfirmCancelAppt] = useState<Appointment | null>(null);
  const [blockedCancelAppt, setBlockedCancelAppt] = useState<Appointment | null>(null);
  const [rescheduleAppt, setRescheduleAppt] = useState<Appointment | null>(null);
  const [cancelError, setCancelError] = useState('');

  const isStaffOrAdmin = user.role === 'admin' || user.role === 'staff';
  const clinicDigits = normalizeBrWhatsApp(clinicWhatsapp);

  const totalCount = appointments.length;
  const pendingCount = useMemo(
    () => appointments.filter((a) => a.status === 'pending_confirmation').length,
    [appointments]
  );
  const confirmedCount = useMemo(
    () => appointments.filter((a) => a.status === 'confirmed').length,
    [appointments]
  );

  const filtered = useMemo(() => {
    return appointments.filter((a) => {
      if (filter === 'all') return true;
      if (filter === 'evaluation') return a.type === 'evaluation';
      return a.status === filter;
    });
  }, [appointments, filter]);

  const handleConfirmCancel = async () => {
    if (!confirmCancelAppt) return;
    const target = confirmCancelAppt;
    setBusyId(target.id);
    setCancelError('');
    try {
      const res = await backend.cancelAppointment(user, target.id);
      setConfirmCancelAppt(null);
      await onRefresh();
      if (res.creditAvailable) {
        setRescheduleAppt({
          ...target,
          status: 'cancelled',
          credit_status: 'available',
          reschedule_deadline: res.deadline,
        });
      }
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Não foi possível cancelar o agendamento.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestCancel = (appt: Appointment) => {
    const hasDeposit =
      (appt.payment_status === 'deposit_paid' || appt.payment_status === 'paid') &&
      (appt.deposit_cents || 0) > 0;
    if (user.role === 'client' && hasDeposit && hoursUntilAppointment(appt) < CANCEL_MIN_HOURS) {
      setBlockedCancelAppt(appt);
      return;
    }
    setCancelError('');
    setConfirmCancelAppt(appt);
  };

  const statusInfo = (appt: Appointment) => {
    if (appt.type === 'evaluation' && appt.status === 'pending_confirmation') {
      return {
        label: 'Avaliação gratuita',
        bg: '#E8F2FC',
        color: '#1E4E8C',
        check: false,
      };
    }
    switch (appt.status) {
      case 'confirmed':
        return {
          label: appt.confirmed_via_whatsapp ? 'Confirmado via WhatsApp' : 'Confirmado',
          bg: '#E3F7ED',
          color: '#166534',
          check: true,
        };
      case 'pending_confirmation':
        return {
          label: 'Aguardando WhatsApp',
          bg: '#FEF3C7',
          color: '#92400E',
          check: false,
        };
      case 'in_progress':
        return {
          label: 'Em atendimento',
          bg: '#EDE9FE',
          color: '#5B21B6',
          check: false,
        };
      case 'completed':
        return {
          label: 'Concluído',
          bg: '#F1F5F9',
          color: '#334155',
          check: true,
        };
      case 'cancelled':
        return {
          label: 'Cancelado',
          bg: '#FFE4E6',
          color: '#BE123C',
          check: false,
        };
    }
  };

  return (
    <div className="space-y-4">
      {/* 3 KPI Stat Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { label: 'Total', value: totalCount },
          { label: 'Pendentes', value: pendingCount },
          { label: 'Confirmados', value: confirmedCount },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-[20px] border py-3.5 px-2 text-center"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
            }}
          >
            <p className="text-[22px] font-extrabold leading-none">{kpi.value}</p>
            <p className="mt-1.5 text-[11px] font-medium opacity-60">{kpi.label}</p>
          </div>
        ))}
      </div>

      {/* Filtros horizontais em pílula sem scrollbar */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 justify-start sm:justify-center">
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
            className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold border transition"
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

      {filtered.length === 0 ? (
        <div
          className="rounded-[24px] border p-8 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
          }}
        >
          <p className="text-xs font-bold">Nenhum agendamento nesta visualização.</p>
          <p className="text-[11px] opacity-65 mt-1">
            Use a aba <strong>Agenda</strong> para marcar um horário.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((appt) => {
            const st = statusInfo(appt);
            const beforeCount = appt.photos.filter((p) => p.phase === 'before').length;
            const afterCount = appt.photos.filter((p) => p.phase === 'after').length;
            const totalPhotos = beforeCount + afterCount;
            const shortDate = `${appt.date.slice(8, 10)}/${appt.date.slice(5, 7)}`;
            const confirmMessage = `CONFIRMAR AGENDAMENTO #${appt.id}\nOlá! Quero confirmar ${appt.service_name} no dia ${formatDateBR(appt.date)} às ${appt.start_time}.`;
            const waConfirmUrl = clinicDigits
              ? `https://wa.me/${clinicDigits}?text=${encodeURIComponent(confirmMessage)}`
              : `https://wa.me/?text=${encodeURIComponent(confirmMessage)}`;

            const effCredit = getEffectiveCreditStatus(appt);
            const remainingCents = Math.max(0, (appt.amount_cents || 0) - (appt.deposit_cents || 0));
            const blockedContactMsg = `Olá! Preciso falar sobre o agendamento #${appt.id} (${appt.service_name} em ${formatDateBR(appt.date)} às ${appt.start_time}), pois faltam menos de ${CANCEL_MIN_HOURS}h.`;
            const expiredContactMsg = `Olá! O prazo de ${RESCHEDULE_WINDOW_HOURS}h para remarcar o agendamento cancelado #${appt.id} (${appt.service_name}) encerrou. Gostaria de verificar com o Studio.`;
            const expiredContactHref = clinicDigits
              ? `https://wa.me/${clinicDigits}?text=${encodeURIComponent(expiredContactMsg)}`
              : `https://wa.me/?text=${encodeURIComponent(expiredContactMsg)}`;

            return (
              <article
                key={appt.id}
                className="rounded-[24px] border p-5 space-y-3.5"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
                }}
              >
                {/* Pílulas superiores centralizadas */}
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <span
                    className="rounded-full px-3 py-1 text-[11px] font-bold"
                    style={{
                      backgroundColor: appt.category_color ? `${appt.category_color}1D` : '#F3ECFF',
                      color: appt.category_color || '#6D28D9',
                    }}
                  >
                    {appt.category_name}
                  </span>

                  <span
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: st.bg, color: st.color }}
                  >
                    {st.check && <Check className="h-3 w-3 stroke-[2.5]" />}
                    {st.label}
                  </span>

                  {appt.execution_mode === 'on_the_spot' && (
                    <span className="rounded-full bg-purple-100 px-2.5 py-1 text-[10px] font-bold text-purple-800">
                      Na hora
                    </span>
                  )}

                  {appt.rescheduled_from_id && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                      Remarcado do #{appt.rescheduled_from_id}
                    </span>
                  )}
                </div>

                {/* Título centralizado */}
                <h3 className="text-[16px] font-extrabold text-center leading-snug">
                  {appt.service_name}
                </h3>

                {/* Tabela Key-Value limpa em caixa bege */}
                <div
                  className="rounded-[18px] border px-4 py-1 divide-y text-xs"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div
                    className="flex items-center justify-between gap-2 py-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span className="opacity-60">Data e horário</span>
                    <span className="font-bold text-right">
                      {shortDate} · {appt.start_time}–{appt.end_time}
                    </span>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 py-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span className="opacity-60">Profissional</span>
                    <span className="font-bold text-right">{appt.staff_name}</span>
                  </div>

                  {isStaffOrAdmin && (
                    <div
                      className="flex items-center justify-between gap-2 py-2.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="opacity-60">Cliente</span>
                      <div className="text-right">
                        <span className="font-bold block leading-tight">{appt.client_name}</span>
                        {appt.client_phone && (
                          <span className="text-[10px] opacity-60">{appt.client_phone}</span>
                        )}
                      </div>
                    </div>
                  )}

                  <div
                    className="flex items-center justify-between gap-2 py-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span className="opacity-60">Pagamento</span>
                    <span className="font-bold text-right">
                      {appt.type === 'evaluation'
                        ? 'Avaliação gratuita'
                        : appt.payment_status === 'deposit_paid'
                          ? `Sinal 30% pago · ${formatMoney(appt.deposit_cents)}`
                          : appt.payment_status === 'paid'
                            ? `Pago · ${formatMoney(appt.amount_cents)}`
                            : `A pagar · ${formatMoney(appt.amount_cents)}`}
                    </span>
                  </div>

                  {appt.type !== 'evaluation' && appt.payment_status === 'deposit_paid' && remainingCents > 0 && (
                    <div
                      className="flex items-center justify-between gap-2 py-2.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="opacity-60">Restante no atendimento</span>
                      <span className="font-bold text-right">{formatMoney(remainingCents)}</span>
                    </div>
                  )}
                </div>

                {appt.notes && (
                  <p className="text-center text-[11.5px] italic opacity-60 leading-snug">
                    “{appt.notes}”
                  </p>
                )}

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

                {appt.status === 'cancelled' && (appt.deposit_cents || 0) > 0 && (
                  <>
                    {effCredit === 'available' && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 space-y-2 text-center">
                        <p className="text-[11px] font-bold text-amber-950">
                          Crédito de {formatMoney(appt.deposit_cents)} disponível para remarcar até{' '}
                          {appt.reschedule_deadline ? formatDateTimeBR(appt.reschedule_deadline) : `${RESCHEDULE_WINDOW_HOURS}h`}
                        </p>
                        <button
                          type="button"
                          onClick={() => setRescheduleAppt(appt)}
                          className="brand-btn w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          Remarcar agora
                        </button>
                      </div>
                    )}

                    {effCredit === 'expired' && (
                      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 space-y-2 text-center">
                        <p className="text-[11px] font-bold text-rose-900">
                          Prazo de {RESCHEDULE_WINDOW_HOURS}h para remarcação encerrado — entre em contato com o Studio.
                        </p>
                        <a
                          href={expiredContactHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] text-white py-2.5 text-xs font-extrabold"
                        >
                          <WhatsAppSymbolSvg className="h-3.5 w-3.5" />
                          Entrar em contato
                        </a>
                      </div>
                    )}

                    {effCredit === 'used' && (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-[11px] font-bold text-emerald-900">
                        Remarcado — sinal de {formatMoney(appt.deposit_cents)} reaproveitado
                      </div>
                    )}
                  </>
                )}

                {appt.evaluation_outcome && (
                  <div className="rounded-xl bg-sky-50 px-3 py-2 text-center text-[11px] text-sky-900 font-semibold">
                    Desfecho:{' '}
                    {appt.evaluation_outcome === 'rescheduled'
                      ? 'Nova agenda criada para o procedimento'
                      : 'Atendimento iniciado na hora'}
                  </div>
                )}

                {appt.photos.length > 0 && (
                  <div className="flex items-center justify-center gap-2 overflow-x-auto pt-0.5">
                    <span className="text-[10px] font-bold opacity-65 shrink-0">
                      {beforeCount}/3 A · {afterCount}/3 D:
                    </span>
                    {appt.photos.map((photo) => (
                      <div key={photo.id} className="relative shrink-0">
                        <img
                          src={photo.file_url}
                          alt={`${photo.phase} ${photo.slot_index}`}
                          className="h-11 w-11 rounded-xl object-cover border border-black/10"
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

                {/* Barra de ações inferior */}
                <div className="flex items-center gap-2.5 pt-0.5">
                  {user.role === 'client' && appt.status === 'pending_confirmation' && (
                    <a
                      href={waConfirmUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Confirmar no WhatsApp
                    </a>
                  )}

                  {isStaffOrAdmin && appt.type === 'evaluation' && appt.status !== 'cancelled' && !appt.evaluation_outcome && (
                    <button
                      type="button"
                      onClick={() => onOpenEvaluationAction(appt)}
                      className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Desfecho da Avaliação
                    </button>
                  )}

                  {isStaffOrAdmin && appt.type !== 'evaluation' && appt.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => onOpenPhotos(appt)}
                      className="brand-btn-dark flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Fotos ({totalPhotos}/6)
                    </button>
                  )}

                  {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={busyId === appt.id}
                      onClick={() => handleRequestCancel(appt)}
                      data-blocked-msg={blockedContactMsg}
                      className="inline-flex items-center justify-center gap-1.5 rounded-2xl border bg-white px-5 py-3 text-xs font-bold transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                      style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancelar
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Popup de Confirmação de Cancelamento */}
      {confirmCancelAppt && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[360px] rounded-[24px] bg-white p-5 text-center text-slate-900 shadow-2xl space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold">Confirmar cancelamento?</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Tem certeza que deseja cancelar{' '}
                <strong className="text-slate-900">{confirmCancelAppt.service_name}</strong> no dia{' '}
                <strong className="text-slate-900">{formatDateBR(confirmCancelAppt.date)}</strong> das{' '}
                <strong className="text-slate-900">
                  {confirmCancelAppt.start_time} às {confirmCancelAppt.end_time}
                </strong>{' '}
                com {confirmCancelAppt.staff_name}?
              </p>
              {(confirmCancelAppt.payment_status === 'deposit_paid' || confirmCancelAppt.payment_status === 'paid') &&
                (confirmCancelAppt.deposit_cents || 0) > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-950 leading-relaxed mt-2">
                    Seu sinal de <strong>{formatMoney(confirmCancelAppt.deposit_cents)}</strong> vira crédito e você
                    terá <strong>{RESCHEDULE_WINDOW_HOURS}h após o cancelamento</strong> para remarcar outra data ou
                    horário.
                  </div>
                )}
              {cancelError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-[11px] font-semibold text-rose-700 mt-2">
                  {cancelError}
                </div>
              )}
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={busyId === confirmCancelAppt.id}
                onClick={() => setConfirmCancelAppt(null)}
                className="flex-1 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Manter horário
              </button>
              <button
                type="button"
                disabled={busyId === confirmCancelAppt.id}
                onClick={handleConfirmCancel}
                className="flex-1 rounded-2xl bg-rose-600 py-2.5 text-xs font-extrabold text-white shadow hover:bg-rose-700 disabled:opacity-50"
              >
                {busyId === confirmCancelAppt.id ? 'Cancelando...' : 'Sim, cancelar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup Cancelamento Indisponível (< 24h) */}
      {blockedCancelAppt && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
          onClick={() => setBlockedCancelAppt(null)}
        >
          <div
            className="w-full max-w-[360px] rounded-[24px] bg-white p-5 text-center text-slate-900 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold">Cancelamento indisponível</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Faltam menos de <strong>{CANCEL_MIN_HOURS}h</strong> para o atendimento{' '}
                <strong>#{blockedCancelAppt.id}</strong> ({blockedCancelAppt.service_name}). Cancelamentos pelo app com
                sinal pago exigem no mínimo {CANCEL_MIN_HOURS}h de antecedência. Entre em contato com o Studio.
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <a
                href={
                  clinicDigits
                    ? `https://wa.me/${clinicDigits}?text=${encodeURIComponent(
                        `Olá! Preciso falar sobre meu agendamento #${blockedCancelAppt.id} (${blockedCancelAppt.service_name} em ${formatDateBR(blockedCancelAppt.date)} às ${blockedCancelAppt.start_time}), pois faltam menos de ${CANCEL_MIN_HOURS}h.`
                      )}`
                    : `https://wa.me/?text=${encodeURIComponent(
                        `Olá! Preciso falar sobre meu agendamento #${blockedCancelAppt.id} (${blockedCancelAppt.service_name}).`
                      )}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] hover:bg-[#1FB858] py-3 text-xs font-extrabold text-white shadow"
              >
                <WhatsAppSymbolSvg className="h-4 w-4" />
                Falar com o Studio no WhatsApp
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setBlockedCancelAppt(null)}
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Remarcação com Crédito */}
      {rescheduleAppt && (
        <RescheduleModal
          user={user}
          appointment={rescheduleAppt}
          service={services.find((s) => s.id === rescheduleAppt.service_id)}
          clinicName={clinicName}
          clinicWhatsapp={clinicWhatsapp}
          onClose={() => setRescheduleAppt(null)}
          onRescheduled={async () => {
            await onRefresh();
          }}
        />
      )}
    </div>
  );
}
