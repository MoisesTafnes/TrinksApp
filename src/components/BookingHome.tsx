import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  ExternalLink,
  MapPin,
  Maximize2,
  QrCode,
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
import { InstallBanner } from './InstallPrompt';

interface BookingHomeProps {
  user: User;
  clinic: ClinicSettings;
  categories: Category[];
  services: Service[];
  onBookingCreated: (appointment: Appointment) => void;
  onOpenWhatsApp: () => void;
  onOpenInstallModal: () => void;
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
  onOpenInstallModal,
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

  // Índice da foto principal visível por serviço
  const [activePhotoByService, setActivePhotoByService] = useState<Record<number, number>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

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
    <div className="space-y-4">
      <InstallBanner clinicName={clinic.name} onOpenModal={onOpenInstallModal} />

      {/* Card simples e direto da Agenda (sem badge Perfil Admin) */}
      <section className="rounded-[22px] p-4 text-white shadow-md" style={{ background: 'var(--header-grad)' }}>
        <h1 className="text-lg font-bold tracking-tight">Agende seu horário</h1>
        <p className="mt-0.5 text-xs text-white/80">
          Escolha atendimento com pagamento prévio ou avaliação presencial gratuita.
        </p>

        <div className="mt-3.5 grid grid-cols-2 rounded-2xl bg-black/25 p-1 border border-white/15">
          <button
            type="button"
            onClick={() => {
              setMode('paid');
              setSelectedCategoryId('all');
              setSuccessAppt(null);
            }}
            className="rounded-xl px-2.5 py-2 text-xs font-bold transition"
            style={
              mode === 'paid'
                ? { backgroundColor: 'var(--brand-primary)', color: '#fff' }
                : { color: 'rgba(255,255,255,0.78)' }
            }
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
            className="rounded-xl px-2.5 py-2 text-xs font-bold transition"
            style={
              mode === 'evaluation'
                ? { backgroundColor: 'var(--brand-primary)', color: '#fff' }
                : { color: 'rgba(255,255,255,0.78)' }
            }
          >
            Avaliação Presencial
          </button>
        </div>
      </section>

      {successAppt && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 shadow-sm space-y-2.5">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-xs font-extrabold">Agendamento registrado! ({successAppt.service_name})</h3>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                {formatDateBR(successAppt.date)} • {successAppt.start_time} às {successAppt.end_time} com{' '}
                <strong>{successAppt.staff_name}</strong>.
              </p>
              <p className="text-[11px] text-emerald-700 mt-1">
                Confirme sua presença respondendo <strong>CONFIRMAR</strong> no WhatsApp.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenWhatsApp}
            className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white shadow"
          >
            Ver no WhatsApp
          </button>
        </div>
      )}

      {/* 1. Serviços com fotos grandes e claras */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider opacity-60">
          1. Escolha o serviço
        </h2>

        {mode === 'paid' && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition border"
              style={
                selectedCategoryId === 'all'
                  ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                  : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
              }
            >
              Todas
            </button>
            {categories
              .filter((c) => c.name.toLowerCase() !== 'avaliação')
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition border"
                  style={
                    selectedCategoryId === cat.id
                      ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                      : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
                  }
                >
                  {cat.name}
                </button>
              ))}
          </div>
        )}

        {visibleServices.length === 0 ? (
          <div className="brand-card p-5 text-center text-xs opacity-70">
            Nenhum serviço disponível nesta modalidade.
          </div>
        ) : (
          <div className="space-y-3.5">
            {visibleServices.map((svc) => {
              const active = selectedService?.id === svc.id;
              const photos = svc.photos || [];
              const photoIdx = activePhotoByService[svc.id] ?? 0;
              const mainPhoto = photos[photoIdx] || photos[0];

              return (
                <div
                  key={svc.id}
                  onClick={() => setSelectedServiceId(svc.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setSelectedServiceId(svc.id)}
                  className="brand-card overflow-hidden text-left transition cursor-pointer"
                  style={
                    active
                      ? {
                          borderColor: 'var(--brand-primary)',
                          boxShadow: '0 0 0 2px var(--brand-soft)',
                        }
                      : undefined
                  }
                >
                  {/* Foto principal GRANDE em destaque */}
                  {mainPhoto && (
                    <div className="relative bg-slate-900">
                      <img
                        src={mainPhoto}
                        alt={svc.name}
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxUrl(mainPhoto);
                        }}
                        className="h-56 w-full object-cover"
                      />

                      <span
                        className="absolute top-3 left-3 rounded-full px-2.5 py-1 text-[10px] font-bold text-white shadow"
                        style={{ backgroundColor: svc.category_color || 'var(--brand-primary)' }}
                      >
                        {svc.category_name}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxUrl(mainPhoto);
                        }}
                        className="absolute top-3 right-3 rounded-full bg-black/55 p-1.5 text-white"
                        title="Ampliar foto"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>

                      {photos.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActivePhotoByService((prev) => ({
                                ...prev,
                                [svc.id]: (photoIdx - 1 + photos.length) % photos.length,
                              }));
                            }}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-1.5 text-white"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActivePhotoByService((prev) => ({
                                ...prev,
                                [svc.id]: (photoIdx + 1) % photos.length,
                              }));
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-1.5 text-white"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                          <span className="absolute bottom-2.5 right-3 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-bold text-white">
                            {photoIdx + 1} / {photos.length}
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Miniaturas grandes (4 colunas) para trocar a foto principal */}
                  {photos.length > 1 && (
                    <div className="grid grid-cols-4 gap-1.5 p-2.5 pb-0">
                      {photos.slice(0, 4).map((url, idx) => (
                        <button
                          key={`${svc.id}-thumb-${idx}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActivePhotoByService((prev) => ({ ...prev, [svc.id]: idx }));
                          }}
                          className="relative h-16 overflow-hidden rounded-xl border-2 transition"
                          style={{
                            borderColor: idx === photoIdx ? 'var(--brand-primary)' : 'transparent',
                            opacity: idx === photoIdx ? 1 : 0.72,
                          }}
                        >
                          <img src={url} alt={`${svc.name} ${idx + 1}`} className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold leading-snug">{svc.name}</h3>
                      <span
                        className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                        style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-accent)' }}
                      >
                        {svc.is_evaluation ? 'Gratuito' : formatMoney(svc.price_cents)}
                      </span>
                    </div>

                    <p className="text-xs opacity-75 leading-relaxed">{svc.description}</p>

                    <div
                      className="flex items-center justify-between gap-2 pt-2 text-[11px]"
                      style={{ borderTop: '1px solid var(--border)' }}
                    >
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Clock className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
                        {svc.duration_minutes} min
                      </span>
                      <span className="inline-flex items-center gap-1 truncate max-w-[205px] opacity-80">
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        {svc.staff.map((st) => st.name.split(' ').slice(0, 2).join(' ')).join(', ') || 'Sem responsável'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Responsável, Data e Horário */}
      {selectedService && (
        <section className="brand-card p-4 space-y-4">
          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-wider opacity-60 mb-2">
              2. Profissional responsável
            </label>
            <div className="space-y-2">
              {selectedService.staff.map((st) => {
                const chosen = selectedStaffId === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStaffId(st.id)}
                    className="flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition"
                    style={
                      chosen
                        ? { borderColor: 'var(--brand-primary)', backgroundColor: 'var(--brand-soft)' }
                        : { borderColor: 'var(--border)' }
                    }
                  >
                    <img src={st.avatar_url || ''} alt={st.name} className="h-9 w-9 rounded-full shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{st.name}</p>
                      <p className="text-[11px] opacity-70 truncate">{st.specialty}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-wider opacity-60 mb-2">
              3. Data do atendimento
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 opacity-50" />
              <input
                type="date"
                min={getTodayDateString()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border bg-white pl-10 pr-3 py-2 text-xs font-semibold"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Alguma observação? (opcional)"
              className="mt-2.5 w-full rounded-xl border bg-white px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-60">
                4. Horário (Início e Fim)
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
              <p className="text-xs opacity-60 py-2">Carregando horários...</p>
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
                            : { backgroundColor: '#fff', borderColor: 'var(--border)', color: 'var(--text)' }
                      }
                    >
                      {slot.start_time}–{slot.end_time}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {mode === 'evaluation' && (
            <div className="brand-soft-box rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--brand-accent)' }} />
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider">Local da Avaliação Presencial</p>
                  <p className="text-xs opacity-85 mt-0.5">{clinic.address}</p>
                </div>
              </div>
              <a
                href={clinic.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="brand-btn flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold"
              >
                <MapPin className="h-3.5 w-3.5" />
                Abrir endereço no Google Maps
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={!selectedSlot || submitting}
            onClick={handleConfirmStep}
            className="brand-btn w-full rounded-2xl py-3.5 text-xs font-extrabold shadow-md"
          >
            {submitting
              ? 'Agendando...'
              : mode === 'paid'
                ? `Pagar ${formatMoney(selectedService.price_cents)} e Agendar`
                : 'Confirmar Avaliação Presencial'}
          </button>
        </section>
      )}

      {showCheckout && selectedService && selectedSlot && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[390px] rounded-[22px] bg-white p-5 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold">Pagamento Prévio</h3>
                <p className="text-xs text-slate-500">
                  {selectedService.name} • {formatMoney(selectedService.price_cents)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckout(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('pix')}
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold"
                style={
                  paymentMethod === 'pix'
                    ? { borderColor: 'var(--brand-primary)', backgroundColor: 'var(--brand-soft)' }
                    : { borderColor: '#e2e8f0' }
                }
              >
                <QrCode className="h-4 w-4" />
                Pix
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold"
                style={
                  paymentMethod === 'card'
                    ? { borderColor: 'var(--brand-primary)', backgroundColor: 'var(--brand-soft)' }
                    : { borderColor: '#e2e8f0' }
                }
              >
                <CreditCard className="h-4 w-4" />
                Cartão
              </button>
            </div>

            {paymentMethod === 'pix' ? (
              <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-center border border-slate-200">
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl bg-white border border-slate-200">
                  <QrCode className="h-16 w-16 text-slate-800" />
                </div>
                <p className="mt-2.5 text-xs font-bold">{formatMoney(selectedService.price_cents)}</p>
                <p className="mt-1 text-[10px] text-slate-500 break-all bg-white rounded-lg p-2 border border-slate-100">
                  00020126580014BR.GOV.BCB.PIX0136wb-studio-beleza-pix
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <input
                  type="text"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder="Número do cartão"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Nome no cartão"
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
              className="brand-btn mt-4 w-full rounded-2xl py-3 text-xs font-extrabold"
            >
              {submitting ? 'Processando...' : 'Confirmar Pagamento e Agendar'}
            </button>
          </div>
        </div>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="Prévia do serviço"
            className="max-h-[82dvh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-5 right-5 rounded-full bg-white/15 p-2 text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
