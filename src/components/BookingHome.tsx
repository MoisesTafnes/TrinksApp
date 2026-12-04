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

function readUpfrontPref(): boolean {
  try {
    return localStorage.getItem('wb_require_upfront_payment') !== 'false';
  } catch {
    return true;
  }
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
  const [requireUpfront, setRequireUpfront] = useState<boolean>(() => readUpfrontPref());

  // Índice da foto principal visível por serviço + modais
  const [activePhotoByService, setActivePhotoByService] = useState<Record<number, number>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [detailsModalService, setDetailsModalService] = useState<Service | null>(null);
  const [bookingModalService, setBookingModalService] = useState<Service | null>(null);

  const [showCheckout, setShowCheckout] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card'>('pix');
  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successAppt, setSuccessAppt] = useState<Appointment | null>(null);

  useEffect(() => {
    const syncPref = () => setRequireUpfront(readUpfrontPref());
    window.addEventListener('wb-preferences-changed', syncPref);
    return () => window.removeEventListener('wb-preferences-changed', syncPref);
  }, []);

  const visibleServices = useMemo(() => {
    return services.filter((s) => {
      const modeMatch = mode === 'evaluation' ? s.is_evaluation : !s.is_evaluation;
      const catMatch = selectedCategoryId === 'all' || s.category_id === selectedCategoryId;
      return modeMatch && catMatch;
    });
  }, [services, mode, selectedCategoryId]);

  const activeBookingService = bookingModalService || visibleServices.find((s) => s.id === selectedServiceId) || null;

  useEffect(() => {
    if (!bookingModalService) return;
    setSelectedServiceId(bookingModalService.id);
    const validStaff = bookingModalService.staff.some((st) => st.id === selectedStaffId);
    if (!validStaff) {
      setSelectedStaffId(bookingModalService.staff[0]?.id ?? null);
    }
    backend.recordClientVisit(user, bookingModalService.id).catch(() => undefined);
    setSelectedSlot(null);
    setError('');
  }, [bookingModalService?.id]);

  useEffect(() => {
    if (!activeBookingService || !selectedStaffId || !date || !bookingModalService) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    setSelectedSlot(null);
    backend
      .getAvailability(activeBookingService.id, selectedStaffId, date)
      .then(setSlots)
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [activeBookingService?.id, selectedStaffId, date, Boolean(bookingModalService)]);

  const openBookingFor = (svc: Service) => {
    setError('');
    setSuccessAppt(null);
    setSelectedServiceId(svc.id);
    setSelectedStaffId(svc.staff[0]?.id ?? null);
    setBookingModalService(svc);
  };

  const submitBooking = async (chosenMethod: 'pix' | 'card' | null) => {
    if (!activeBookingService || !selectedStaffId || !selectedSlot) return;
    setSubmitting(true);
    setError('');
    try {
      const created = await backend.createAppointment(user, {
        serviceId: activeBookingService.id,
        staffId: selectedStaffId,
        date,
        startTime: selectedSlot.start_time,
        type: mode,
        paymentMethod: chosenMethod,
        notes,
      });
      setShowCheckout(false);
      setBookingModalService(null);
      setSuccessAppt(created);
      setNotes('');
      onBookingCreated(created);
      const refreshed = await backend.getAvailability(activeBookingService.id, selectedStaffId, date);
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
    if (!activeBookingService || !selectedStaffId || !selectedSlot) {
      setError('Escolha o profissional e um horário disponível.');
      return;
    }
    if (mode === 'paid' && requireUpfront) {
      setShowCheckout(true);
    } else {
      submitBooking(null);
    }
  };

  return (
    <div className="space-y-5">
      <InstallBanner clinicName={clinic.name} onOpenModal={onOpenInstallModal} />

      {/* Cabeçalho Editorial Centralizado */}
      <header className="text-center pt-1 space-y-1">
        <p
          className="text-[11px] font-bold uppercase tracking-[0.18em]"
          style={{ color: 'var(--brand-accent)' }}
        >
          AGENDAMENTO
        </p>
        <h1 className="text-[26px] font-extrabold tracking-tight leading-tight">
          Escolha seu tratamento
        </h1>
      </header>

      {/* Card flutuante de escolha de modalidade */}
      <section
        className="rounded-[24px] border p-5 text-center"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: '0 8px 28px rgba(20, 17, 15, 0.06)',
        }}
      >
        <h2 className="text-[15px] font-extrabold">Como prefere agendar?</h2>
        <p className="mt-1 text-xs opacity-65">
          {mode === 'paid'
            ? 'Pagamento prévio garante seu horário na hora.'
            : 'Avaliação presencial gratuita no studio.'}
        </p>

        <div
          className="mt-4 grid grid-cols-2 rounded-2xl p-1"
          style={{ backgroundColor: 'var(--brand-soft)' }}
        >
          <button
            type="button"
            onClick={() => {
              setMode('paid');
              setSelectedCategoryId('all');
              setSuccessAppt(null);
            }}
            className="rounded-xl py-2.5 px-2 text-xs transition"
            style={
              mode === 'paid'
                ? {
                    backgroundColor: 'var(--brand-dark)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
                  }
                : { color: 'var(--text)', opacity: 0.72, fontWeight: 600 }
            }
          >
            Pagamento prévio
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('evaluation');
              setSelectedCategoryId('all');
              setSuccessAppt(null);
            }}
            className="rounded-xl py-2.5 px-2 text-xs transition"
            style={
              mode === 'evaluation'
                ? {
                    backgroundColor: 'var(--brand-dark)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
                  }
                : { color: 'var(--text)', opacity: 0.72, fontWeight: 600 }
            }
          >
            Avaliação presencial
          </button>
        </div>
      </section>

      {successAppt && (
        <div className="rounded-[22px] border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 shadow-sm space-y-2.5">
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
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow"
          >
            Ver no WhatsApp
          </button>
        </div>
      )}

      {/* Eyebrow SERVIÇOS + Pílulas de Categoria */}
      <section className="space-y-3">
        <p className="text-center text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
          SERVIÇOS
        </p>

        {mode === 'paid' && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className="rounded-full px-4 py-1.5 text-xs font-bold transition border"
              style={
                selectedCategoryId === 'all'
                  ? {
                      backgroundColor: 'var(--brand-dark)',
                      color: '#FFFFFF',
                      borderColor: 'var(--brand-dark)',
                    }
                  : {
                      backgroundColor: 'var(--surface)',
                      color: 'var(--text)',
                      borderColor: 'var(--border)',
                    }
              }
            >
              Todos
            </button>
            {categories
              .filter((c) => c.name.toLowerCase() !== 'avaliação')
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className="rounded-full px-4 py-1.5 text-xs font-bold transition border"
                  style={
                    selectedCategoryId === cat.id
                      ? {
                          backgroundColor: 'var(--brand-dark)',
                          color: '#FFFFFF',
                          borderColor: 'var(--brand-dark)',
                        }
                      : {
                          backgroundColor: 'var(--surface)',
                          color: 'var(--text)',
                          borderColor: 'var(--border)',
                        }
                  }
                >
                  {cat.name}
                </button>
              ))}
          </div>
        )}

        {/* Cards editoriais de tratamento em largura total */}
        {visibleServices.length === 0 ? (
          <div className="brand-card p-6 text-center text-xs opacity-70">
            Nenhum serviço disponível nesta categoria.
          </div>
        ) : (
          <div className="space-y-4">
            {visibleServices.map((svc) => {
              const photos = svc.photos || [];
              const photoIdx = activePhotoByService[svc.id] ?? 0;
              const mainPhoto = photos[photoIdx] || photos[0];

              return (
                <article
                  key={svc.id}
                  className="rounded-[24px] border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    boxShadow: '0 8px 28px rgba(20, 17, 15, 0.06)',
                  }}
                >
                  {/* Carrossel grande de foto com badge categoria, contador e pontinhos */}
                  <div className="relative h-60 w-full bg-slate-900 select-none">
                    {mainPhoto ? (
                      <img
                        src={mainPhoto}
                        alt={svc.name}
                        onClick={() => setLightboxUrl(mainPhoto)}
                        className="h-full w-full object-cover cursor-zoom-in"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-white/60 text-xs">
                        Sem foto
                      </div>
                    )}

                    {/* Badge branca de categoria */}
                    <span
                      className="absolute top-3.5 left-3.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold shadow-sm"
                      style={{ color: 'var(--text)' }}
                    >
                      {svc.category_name}
                    </span>

                    {/* Contador 1/N */}
                    {photos.length > 0 && (
                      <span className="absolute top-3.5 right-3.5 rounded-full bg-black/55 backdrop-blur-sm px-2.5 py-1 text-[11px] font-bold text-white">
                        {photoIdx + 1}/{photos.length}
                      </span>
                    )}

                    {/* Setas laterais e pontinhos inferiores */}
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
                          aria-label="Foto anterior"
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60"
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
                          aria-label="Próxima foto"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>

                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
                        <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-1.5">
                          {photos.map((_, idx) => {
                            const isActive = idx === photoIdx;
                            return (
                              <button
                                key={`${svc.id}-dot-${idx}`}
                                type="button"
                                aria-label={`Ir para foto ${idx + 1}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActivePhotoByService((prev) => ({ ...prev, [svc.id]: idx }));
                                }}
                                className={`h-1.5 rounded-full transition-all ${
                                  isActive ? 'w-5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Corpo centralizado do card */}
                  <div className="p-5 text-center">
                    <h3 className="text-[17px] font-extrabold tracking-tight leading-snug">
                      {svc.name}
                    </h3>
                    <p
                      className="mt-1 text-[20px] font-extrabold tracking-tight"
                      style={{ color: 'var(--brand-accent)' }}
                    >
                      {svc.is_evaluation ? 'Gratuito' : formatMoney(svc.price_cents)}
                    </p>
                    <p className="mt-1.5 text-xs opacity-65 leading-relaxed max-w-[320px] mx-auto">
                      {svc.duration_minutes} min · {svc.description}
                    </p>

                    <div className="mt-4 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => openBookingFor(svc)}
                        className="brand-btn flex-1 rounded-2xl py-3 px-3 text-xs font-extrabold shadow-sm"
                      >
                        {mode === 'paid'
                          ? requireUpfront
                            ? 'Agendar e pagar via Pix'
                            : 'Agendar tratamento'
                          : 'Agendar avaliação gratuita'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailsModalService(svc)}
                        className="rounded-2xl border bg-white px-5 py-3 text-xs font-bold transition hover:bg-black/[0.02]"
                        style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                      >
                        Detalhes
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal de Detalhes do Serviço */}
      {detailsModalService && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[410px] max-h-[88dvh] overflow-y-auto rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span
                  className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: detailsModalService.category_color || 'var(--brand-primary)' }}
                >
                  {detailsModalService.category_name}
                </span>
                <h3 className="mt-1.5 text-base font-extrabold">{detailsModalService.name}</h3>
                <p className="text-sm font-extrabold" style={{ color: 'var(--brand-accent)' }}>
                  {detailsModalService.is_evaluation
                    ? 'Gratuito'
                    : formatMoney(detailsModalService.price_cents)}{' '}
                  <span className="text-xs font-medium text-slate-500">
                    · {detailsModalService.duration_minutes} min
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsModalService(null)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">{detailsModalService.description}</p>

            {/* Galeria completa de fotos */}
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Fotos do procedimento ({detailsModalService.photos.length})
              </p>
              <div className="grid grid-cols-2 gap-2">
                {detailsModalService.photos.map((url, idx) => (
                  <button
                    key={`${detailsModalService.id}-gal-${idx}`}
                    type="button"
                    onClick={() => setLightboxUrl(url)}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 aspect-[4/3]"
                  >
                    <img
                      src={url}
                      alt={`${detailsModalService.name} ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Profissionais */}
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Profissionais disponíveis
              </p>
              <div className="space-y-1.5">
                {detailsModalService.staff.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center gap-2.5 rounded-2xl border border-slate-100 bg-slate-50 p-2.5"
                  >
                    <img src={st.avatar_url || ''} alt={st.name} className="h-8 w-8 rounded-full" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{st.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{st.specialty}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const target = detailsModalService;
                setDetailsModalService(null);
                openBookingFor(target);
              }}
              className="brand-btn w-full rounded-2xl py-3.5 text-xs font-extrabold shadow-md"
            >
              Agendar este tratamento
            </button>
          </div>
        </div>
      )}

      {/* Modal Bottom-Sheet de Escolha de Profissional, Data e Horário */}
      {bookingModalService && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[410px] max-h-[90dvh] overflow-y-auto rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--brand-accent)' }}>
                  {bookingModalService.category_name}
                </p>
                <h3 className="text-base font-extrabold leading-snug">{bookingModalService.name}</h3>
                <p className="text-xs font-bold text-slate-600 mt-0.5">
                  {bookingModalService.is_evaluation
                    ? 'Avaliação Gratuita'
                    : formatMoney(bookingModalService.price_cents)}{' '}
                  · {bookingModalService.duration_minutes} min
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModalService(null)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Profissional */}
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                1. Profissional responsável
              </label>
              <div className="space-y-2">
                {bookingModalService.staff.map((st) => {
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
                          : { borderColor: '#e2e8f0' }
                      }
                    >
                      <img src={st.avatar_url || ''} alt={st.name} className="h-9 w-9 rounded-full shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">{st.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">{st.specialty}</p>
                      </div>
                      {chosen && <UserCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--brand-accent)' }} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Data */}
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                2. Data do atendimento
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
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Alguma observação? (opcional)"
                className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            </div>

            {/* Horários */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  3. Horário disponível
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
              className="brand-btn w-full rounded-2xl py-3.5 text-xs font-extrabold shadow-md flex items-center justify-center gap-1.5"
            >
              <Clock className="h-4 w-4" />
              {submitting
                ? 'Agendando...'
                : mode === 'paid' && requireUpfront
                  ? `Pagar ${formatMoney(bookingModalService.price_cents)} e Agendar`
                  : mode === 'paid'
                    ? 'Confirmar Agendamento'
                    : 'Confirmar Avaliação Presencial'}
            </button>
          </div>
        </div>
      )}

      {/* Modal Checkout Pix / Cartão */}
      {showCheckout && activeBookingService && selectedSlot && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[390px] rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold">Pagamento Prévio</h3>
                <p className="text-xs text-slate-500">
                  {activeBookingService.name} • {formatMoney(activeBookingService.price_cents)}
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
                <p className="mt-2.5 text-xs font-bold">{formatMoney(activeBookingService.price_cents)}</p>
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
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4"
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
