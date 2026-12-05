import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Zap, X } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import { formatMoney, type Appointment, type Service, type TimeSlot, type User } from '../../domain/types';

interface EvaluationActionModalProps {
  user: User;
  evaluation: Appointment;
  services: Service[];
  onClose: () => void;
  onCompleted: (createdAppt: Appointment, openPhotos: boolean) => Promise<void>;
}

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function EvaluationActionModal({
  user,
  evaluation,
  services,
  onClose,
  onCompleted,
}: EvaluationActionModalProps) {
  const procedureServices = useMemo(() => services.filter((s) => !s.is_evaluation), [services]);

  const [mode, setMode] = useState<'reschedule' | 'on_the_spot'>('on_the_spot');
  const [serviceId, setServiceId] = useState<number>(procedureServices[0]?.id ?? 0);
  const [staffId, setStaffId] = useState<string>(evaluation.staff_id);
  const [date, setDate] = useState<string>(getTodayDateString());
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [startTime, setStartTime] = useState<string>('');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'unpaid'>('paid');
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card'>('pix');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedService = useMemo(
    () => procedureServices.find((s) => s.id === serviceId) || procedureServices[0],
    [procedureServices, serviceId]
  );

  useEffect(() => {
    if (selectedService && !selectedService.staff.some((st) => st.id === staffId)) {
      setStaffId(selectedService.staff[0]?.id ?? evaluation.staff_id);
    }
  }, [selectedService?.id]);

  useEffect(() => {
    if (mode !== 'reschedule' || !serviceId || !staffId || !date) return;
    backend
      .getAvailability(serviceId, staffId, date)
      .then((list) => {
        setSlots(list);
        const firstAvail = list.find((s) => s.available);
        setStartTime(firstAvail?.start_time || '');
      })
      .catch(() => setSlots([]));
  }, [mode, serviceId, staffId, date]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const created = await backend.handleEvaluationAction(user, evaluation, {
        mode,
        serviceId,
        staffId,
        date: mode === 'reschedule' ? date : undefined,
        startTime: mode === 'reschedule' ? startTime : undefined,
        paymentStatus,
        paymentMethod: paymentStatus === 'paid' ? paymentMethod : null,
        notes,
      });
      await onCompleted(created, mode === 'on_the_spot');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar desfecho da avaliação.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <span className="inline-block rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
              Desfecho da Avaliação Presencial
            </span>
            <h3 className="mt-1 text-base font-extrabold text-slate-900">
              Cliente: {evaluation.client_name}
            </h3>
            <p className="text-xs text-slate-500">
              Crie uma nova agenda para o procedimento ou informe o atendimento realizado na hora.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status do sinal de 30% */}
        <div
          className={`mt-3 rounded-2xl border px-3.5 py-2.5 text-xs font-bold flex items-center justify-between ${
            evaluation.payment_status === 'deposit_paid' || evaluation.payment_status === 'paid'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <span>Sinal de 30%</span>
          <span>
            {evaluation.payment_status === 'deposit_paid' || evaluation.payment_status === 'paid'
              ? `Já pago (${formatMoney(evaluation.deposit_cents || evaluation.amount_cents)})`
              : 'Ainda não pago'}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('on_the_spot')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              mode === 'on_the_spot' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Zap className="h-4 w-4 text-emerald-600" />
            Registrar Atendimento
          </button>
          <button
            type="button"
            onClick={() => setMode('reschedule')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              mode === 'reschedule' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <CalendarPlus className="h-4 w-4 text-sky-600" />
            Inputar Nova Agenda
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Procedimento definido</label>
            <select
              value={serviceId}
              onChange={(e) => setServiceId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold"
            >
              {procedureServices.map((svc) => (
                <option key={svc.id} value={svc.id}>
                  {svc.name} — {formatMoney(svc.price_cents)} ({svc.duration_minutes} min)
                </option>
              ))}
            </select>
          </div>

          {selectedService && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Profissional responsável</label>
              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold"
              >
                {selectedService.staff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.specialty})
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'reschedule' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Data da nova agenda</label>
                <input
                  type="date"
                  min={getTodayDateString()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Horário (Início – Fim)</label>
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                >
                  {slots
                    .filter((s) => s.available)
                    .map((s) => (
                      <option key={s.start_time} value={s.start_time}>
                        {s.start_time} às {s.end_time}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Situação do pagamento</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'unpaid')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                <option value="paid">Pago</option>
                <option value="unpaid">A pagar / Combinado</option>
              </select>
            </div>
            {paymentStatus === 'paid' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Forma</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'pix' | 'card')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                >
                  <option value="pix">Pix</option>
                  <option value="card">Cartão</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Observações clínicas</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Cliente aprovou protocolo após avaliação"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (mode === 'reschedule' && !startTime)}
            className="w-full rounded-2xl bg-slate-900 py-3 text-xs font-extrabold text-white shadow hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting
              ? 'Salvando...'
              : mode === 'reschedule'
                ? 'Criar Nova Agenda e Notificar via WhatsApp'
                : 'Iniciar Atendimento na Hora e Registrar Fotos'}
          </button>
        </form>
      </div>
    </div>
  );
}
