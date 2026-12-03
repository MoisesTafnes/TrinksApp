import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  MapPin,
  QrCode,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { backend } from '../lib/backend';
import {
  formatDateBR,
  formatMoney,
  type Appointment,
  type Category,
  type ClinicSettings,
  type Service,
  type TimeSlot,
  type User,
} from '../types';

interface BookingHomeProps {
  user: User;
  clinic: ClinicSettings;
  categories: Category[];
  services: Service[];
  onBookingCreated: (appointment: Appointment) => void;
  onOpenWhatsApp: () => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function BookingHome({
  user,
  clinic,
  categories,
  services,
  onBookingCreated,
  onOpenWhatsApp,
}: BookingHomeProps) {
  const [mode, setMode] = useState<'paid' | 'evaluation'>('paid');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [date, setDate] = useState<string>(getTodayDateString());
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [notes, setNotes] = useState('');

  const [showCheckout, setShowCheckout] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card'>('pix');
  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successAppt, setSuccessAppt] = useState<Appointment | null>(null);

  const visibleServices = useMemo(() => {
    return services.filter((s) => {
      const modeMatch = mode === 'evaluation' ? s.is_evaluation : !s.is_evaluation;
      const catMatch = selectedCategoryId === 'all' || s.category_id === selectedCategoryId;
      return modeMatch && catMatch;
    });
  }, [services, mode, selectedCategoryId]);

  const selectedService = useMemo(
    () => visibleServices.find((s) => s.id === selectedServiceId) || visibleServices[0] || null,
    [visibleServices, selectedServiceId]
  );

  useEffect(() => {
    if (selectedService) {
      setSelectedServiceId(selectedService.id);
      const validStaff = selectedService.staff.some((st) => st.id === selectedStaffId);
      if (!validStaff) {
        setSelectedStaffId(selectedService.staff[0]?.id ?? null);
      }
      backend.recordClientVisit(user, selectedService.id).catch(() => undefined);
    } else {
      setSelectedServiceId(null);
      setSelectedStaffId(null);
    }
    setSelectedSlot(null);
  }, [selectedService?.id, mode]);

  useEffect(() => {
    if (!selectedService || !selectedStaffId || !date) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    setSelectedSlot(null);
    backend
      .getAvailability(selectedService.id, selectedStaffId, date)
      .then(setSlots)
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [selectedService?.id, selectedStaffId, date]);

  const submitBooking = async (chosenMethod: 'pix' | 'card' | null) => {
    if (!selectedService || !selectedStaffId || !selectedSlot) return;
    setSubmitting(true);
    setError('');
    try {
      const created = await backend.createAppointment(user, {
        serviceId: selectedService.id,
        staffId: selectedStaffId,
        date,
        startTime: selectedSlot.start_time,
        type: mode,
        paymentMethod: chosenMethod,
        notes,
      });
      setShowCheckout(false);
      setSuccessAppt(created);
      setNotes('');
      onBookingCreated(created);
      const refreshed = await backend.getAvailability(selectedService.id, selectedStaffId, date);
      setSlots(refreshed);
      setSelectedSlot(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao concluir o agendamento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStep = () => {
    setError('');
    if (!selectedService || !selectedStaffId || !selectedSlot) {
      setError('Escolha o serviço, o responsável e um horário disponível.');
      return;
    }
    if (mode === 'paid') {
      setShowCheckout(true);
    } else {
      submitBooking(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-900 p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              {user.role === 'client' ? `Seu espaço: /${user.space_slug}` : `Modo ${user.role.toUpperCase()}`}
            </span>
            <h1 className="mt-2 text-xl sm:text-2xl font-extrabold tracking-tight">
              Olá, {user.name.split(' ')[0]}! Agende seu horário
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              Escolha entre agendamento com pagamento prévio ou avaliação presencial gratuita.
            </p>
          </div>

          <div className="grid grid-cols-2 rounded-2xl bg-slate-950/60 p-1 border border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode('paid');
                setSelectedCategoryId('all');
                setSuccessAppt(null);
              }}
              className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                mode === 'paid' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-300 hover:text-white'
              }`}
            >
              Pagamento Prévio
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('evaluation');
                setSelectedCategoryId('all');
                setSuccessAppt(null);
              }}
              className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                mode === 'evaluation' ? 'bg-sky-400 text-slate-950 shadow' : 'text-slate-300 hover:text-white'
              }`}
            >
              Avaliação Presencial
            </button>
          </div>
        </div>
      </section>

      {successAppt && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-extrabold">
                  Agendamento registrado! ({successAppt.service_name})
                </h3>
                <p className="text-xs text-emerald-800 mt-1">
                  {formatDateBR(successAppt.date)} • {successAppt.start_time} às {successAppt.end_time} com{' '}
                  <strong>{successAppt.staff_name}</strong>.
                </p>
                <p className="text-xs text-emerald-700 mt-1">
                  O assistente de WhatsApp já enviou a notificação para você e para o prestador. Confirme seu
                  comparecimento respondendo <strong>CONFIRMAR</strong> no WhatsApp!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenWhatsApp}
              className="shrink-0 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-700"
            >
              Abrir WhatsApp para Confirmar
            </button>
          </div>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
          1. Escolha o serviço ({mode === 'evaluation' ? 'Sem pagamento' : 'Com pagamento prévio'})
        </h2>

        {mode === 'paid' && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                selectedCategoryId === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              Todas categorias
            </button>
            {categories
              .filter((c) => c.name.toLowerCase() !== 'avaliação')
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedCategoryId === cat.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
          </div>
        )}

        {visibleServices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
            Nenhum serviço disponível nesta modalidade.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleServices.map((svc) => {
              const active = selectedService?.id === svc.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setSelectedServiceId(svc.id)}
                  className={`flex flex-col justify-between rounded-3xl border p-4 text-left transition ${
                    active
                      ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: svc.category_color || '#059669' }}
                      >
                        {svc.category_name}
                      </span>
                      <span className="text-sm font-extrabold text-slate-900">
                        {svc.is_evaluation ? 'Gratuito' : formatMoney(svc.price_cents)}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-900">{svc.name}</h3>
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2">{svc.description}</p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                      <Clock className="h-3.5 w-3.5 text-emerald-600" />
                      Duração: {svc.duration_minutes} min
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                      <span className="truncate max-w-[170px]">
                        {svc.staff.map((st) => st.name.split(' ').slice(0, 2).join(' ')).join(', ') ||
                          'Sem responsável'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {selectedService && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                2. Responsável pelo atendimento
              </label>
              <div className="space-y-2">
                {selectedService.staff.map((st) => {
                  const chosen = selectedStaffId === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStaffId(st.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                        chosen ? 'border-emerald-500 bg-emerald-50/50' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <img
                        src={st.avatar_url || ''}
                        alt={st.name}
                        className="h-9 w-9 rounded-full bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{st.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">{st.specialty}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                3. Data do atendimento
              </label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="date"
                  min={getTodayDateString()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <label className="block text-xs font-bold text-slate-600 mt-4 mb-1.5">Observações (opcional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Alguma preferência ou observação?"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                4. Horário (Início e Fim — {selectedService.duration_minutes} min)
              </span>
              {selectedSlot && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  Selecionado: {selectedSlot.start_time} às {selectedSlot.end_time}
                </span>
              )}
            </div>

            {loadingSlots ? (
              <p className="text-xs text-slate-500 py-3">Carregando horários disponíveis...</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {slots.map((slot) => {
                  const isSelected = selectedSlot?.start_time === slot.start_time;
                  return (
                    <button
                      key={slot.start_time}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSelectedSlot(slot)}
                      className={`rounded-xl border px-2.5 py-2 text-center text-xs font-bold transition ${
                        !slot.available
                          ? 'border-slate-100 bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                          : isSelected
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-400'
                      }`}
                    >
                      {slot.start_time} – {slot.end_time}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {mode === 'evaluation' && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-sky-900">
                      Local da Avaliação Presencial
                    </p>
                    <p className="text-xs text-sky-800 mt-0.5">{clinic.address}</p>
                  </div>
                </div>
                <a
                  href={clinic.google_maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-sky-700"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Abrir no Google Maps
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="text-xs text-slate-600">
              {selectedSlot ? (
                <>
                  <strong>{selectedService.name}</strong> • {formatDateBR(date)} ({selectedSlot.start_time} às{' '}
                  {selectedSlot.end_time}) •{' '}
                  <strong className="text-slate-900">
                    {mode === 'evaluation' ? 'Sem pagamento prévio' : formatMoney(selectedService.price_cents)}
                  </strong>
                </>
              ) : (
                'Selecione um horário acima para continuar'
              )}
            </div>

            <button
              type="button"
              disabled={!selectedSlot || submitting}
              onClick={handleConfirmStep}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {submitting
                ? 'Agendando...'
                : mode === 'paid'
                  ? `Pagar ${formatMoney(selectedService.price_cents)} e Agendar`
                  : 'Confirmar Avaliação Presencial'}
            </button>
          </div>
        </section>
      )}

      {showCheckout && selectedService && selectedSlot && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold">Pagamento Prévio</h3>
                <p className="text-xs text-slate-500">
                  {selectedService.name} • {formatMoney(selectedService.price_cents)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckout(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('pix')}
                className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-bold transition ${
                  paymentMethod === 'pix'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <QrCode className="h-4 w-4" />
                Pix Instantâneo
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-bold transition ${
                  paymentMethod === 'card'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <CreditCard className="h-4 w-4" />
                Cartão de Crédito
              </button>
            </div>

            {paymentMethod === 'pix' ? (
              <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-center border border-slate-200">
                <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl bg-white border border-slate-200 shadow-inner">
                  <QrCode className="h-20 w-20 text-slate-800" />
                </div>
                <p className="mt-3 text-xs font-bold text-slate-800">
                  Valor: {formatMoney(selectedService.price_cents)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 break-all bg-white rounded-lg p-2 border border-slate-100">
                  00020126580014BR.GOV.BCB.PIX0136studio-essence-agenda-pix
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                <input
                  type="text"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder="Número do cartão (0000 0000 0000 0000)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Nome impresso no cartão"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cardExp}
                    onChange={(e) => setCardExp(e.target.value)}
                    placeholder="MM/AA"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                    placeholder="CVV"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={() => submitBooking(paymentMethod)}
              className="mt-5 w-full rounded-2xl bg-emerald-600 py-3 text-sm font-extrabold text-white shadow hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'Processando pagamento...' : 'Confirmar Pagamento e Concluir Agenda'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
