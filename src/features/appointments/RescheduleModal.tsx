import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, ExternalLink, UserCheck, X } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import {
  formatDateTimeBR,
  formatMoney,
  type Appointment,
  type Service,
  type StaffMember,
  type TimeSlot,
  type User,
} from '../../domain/types';
import { WhatsAppSymbolSvg } from '../admin/AdminPanel';
import { buildBookingConfirmationMessage, normalizeBrWhatsApp } from '../booking/BookingHome';

interface RescheduleModalProps {
  user: User;
  appointment: Appointment;
  service: Service | undefined;
  clinicName: string;
  clinicWhatsapp: string;
  onClose: () => void;
  onRescheduled: (created: Appointment) => Promise<void>;
}

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function RescheduleModal({
  user,
  appointment,
  service,
  clinicName,
  clinicWhatsapp,
  onClose,
  onRescheduled,
}: RescheduleModalProps) {
  const staffOptions: StaffMember[] =
    service?.staff && service.staff.length > 0
      ? service.staff
      : [
          {
            id: appointment.staff_id,
            name: appointment.staff_name,
            specialty: appointment.staff_specialty,
            avatar_url: appointment.staff_avatar,
            phone: '',
          },
        ];

  const initialStaffId = staffOptions.some((s) => s.id === appointment.staff_id)
    ? appointment.staff_id
    : staffOptions[0]?.id || appointment.staff_id;

  const [staffId, setStaffId] = useState<string>(initialStaffId);
  const [date, setDate] = useState<string>(getTodayDateString());
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdResult, setCreatedResult] = useState<Appointment | null>(null);

  useEffect(() => {
    if (!staffId || !date) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    setSelectedSlot(null);
    backend
      .getAvailability(appointment.service_id, staffId, date)
      .then(setSlots)
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [appointment.service_id, staffId, date]);

  const handleConfirmReschedule = async () => {
    if (!selectedSlot) {
      setError('Escolha um horário disponível para remarcar.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const created = await backend.createAppointment(user, {
        serviceId: appointment.service_id,
        staffId,
        date,
        startTime: selectedSlot.start_time,
        type: 'paid',
        paymentMethod: appointment.payment_method || 'pix',
        creditFromId: appointment.id,
      });
      await onRescheduled(created);
      setCreatedResult(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remarcar atendimento.');
    } finally {
      setSubmitting(false);
    }
  };

  const clinicDigits = normalizeBrWhatsApp(clinicWhatsapp);
  const contactMessage = `Olá! Preciso de ajuda para remarcar meu agendamento #${appointment.id} (${appointment.service_name}), com sinal pago de ${formatMoney(appointment.deposit_cents)}.`;
  const contactHref = clinicDigits
    ? `https://wa.me/${clinicDigits}?text=${encodeURIComponent(contactMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(contactMessage)}`;

  if (createdResult) {
    const waMsg = buildBookingConfirmationMessage(createdResult, clinicName);
    const waHref = clinicDigits
      ? `https://wa.me/${clinicDigits}?text=${encodeURIComponent(waMsg)}`
      : `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

    return (
      <div className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
        <div className="w-full max-w-[390px] rounded-[24px] bg-white p-5 text-center text-slate-900 shadow-2xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 shadow-sm">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          </div>

          <div className="space-y-1">
            <h3 className="text-base font-extrabold">Remarcação confirmada!</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Seu sinal de <strong>{formatMoney(createdResult.deposit_cents)}</strong> foi reaproveitado para a nova data.
              Envie a confirmação abaixo no WhatsApp do Studio.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left text-[11px] text-slate-700 whitespace-pre-line leading-relaxed max-h-44 overflow-y-auto">
            {waMsg}
          </div>

          <div className="space-y-2 pt-1">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] hover:bg-[#1FB858] py-3.5 text-xs font-extrabold text-white shadow-md transition"
            >
              <WhatsAppSymbolSvg className="h-4 w-4" />
              Confirmar no WhatsApp
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[410px] max-h-[90dvh] overflow-y-auto rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--brand-accent)' }}>
              REMARK · CRÉDITO DE SINAL
            </p>
            <h3 className="text-base font-extrabold leading-snug">Remarcar atendimento</h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">{appointment.service_name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950 space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Crédito reaproveitado</span>
            <span className="font-extrabold">{formatMoney(appointment.deposit_cents)}</span>
          </div>
          {appointment.reschedule_deadline && (
            <p className="text-[11px] text-emerald-800">
              Prazo máximo (24h): <strong>{formatDateTimeBR(appointment.reschedule_deadline)}</strong>
            </p>
          )}
        </div>

        {/* 1. Profissional */}
        <div>
          <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            1. Profissional
          </label>
          <div className="space-y-2">
            {staffOptions.map((st) => {
              const chosen = staffId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStaffId(st.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition"
                  style={
                    chosen
                      ? { borderColor: 'var(--brand-primary)', backgroundColor: 'var(--brand-soft)' }
                      : { borderColor: '#e2e8f0' }
                  }
                >
                  <img src={st.avatar_url || ''} alt={st.name} className="h-9 w-9 rounded-full shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{st.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{st.specialty || 'Especialista'}</p>
                  </div>
                  {chosen && <UserCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--brand-accent)' }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Nova Data */}
        <div>
          <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            2. Nova data
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="date"
              min={getTodayDateString()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 py-2 text-xs font-semibold"
            />
          </div>
        </div>

        {/* 3. Novo Horário */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              3. Novo horário
            </span>
            {selectedSlot && (
              <span
                className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-accent)' }}
              >
                {selectedSlot.start_time} às {selectedSlot.end_time}
              </span>
            )}
          </div>

          {loadingSlots ? (
            <p className="text-xs text-slate-500 py-2">Carregando horários...</p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {slots.map((slot) => {
                const isSelected = selectedSlot?.start_time === slot.start_time;
                return (
                  <button
                    key={slot.start_time}
                    type="button"
                    disabled={!slot.available}
                    onClick={() => setSelectedSlot(slot)}
                    className="rounded-xl border px-2 py-2 text-center text-[11px] font-bold transition"
                    style={
                      !slot.available
                        ? { backgroundColor: '#f1f5f9', borderColor: '#e2e8f0', color: '#94a3b8', textDecoration: 'line-through' }
                        : isSelected
                          ? { backgroundColor: 'var(--brand-primary)', borderColor: 'var(--brand-primary)', color: '#fff' }
                          : { backgroundColor: '#fff', borderColor: '#e2e8f0', color: '#1e293b' }
                    }
                  >
                    {slot.start_time}–{slot.end_time}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={!selectedSlot || submitting}
            onClick={handleConfirmReschedule}
            className="brand-btn w-full rounded-2xl py-3.5 text-xs font-extrabold shadow-md flex items-center justify-center gap-1.5"
          >
            <Clock className="h-4 w-4" />
            {submitting ? 'Remarcando...' : 'Confirmar nova data (usando crédito)'}
          </button>

          <a
            href={contactHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <WhatsAppSymbolSvg className="h-3.5 w-3.5" />
            Prefiro falar com o Studio no WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
