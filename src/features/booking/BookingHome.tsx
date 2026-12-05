import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  CreditCard,
  ExternalLink,
  Info,
  MapPin,
  QrCode,
  UserCheck,
  X,
} from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import {
  calcDepositCents,
  formatDateBR,
  formatMoney,
  type Appointment,
  type Category,
  type ClinicSettings,
  type Service,
  type TimeSlot,
  type User,
} from '../../domain/types';
import { WhatsAppSymbolSvg } from '../admin/AdminPanel';
import { InstallBanner } from '../../shared/components/InstallPrompt';

interface BookingHomeProps {
  user: User;
  clinic: ClinicSettings;
  categories: Category[];
  services: Service[];
  onBookingCreated: (appointment: Appointment) => void;
  onUserUpdated: (user: User) => void;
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

export function normalizeBrWhatsApp(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function buildBookingConfirmationMessage(appt: Appointment, clinicName: string): string {
  const modalidade =
    appt.type === 'evaluation'
      ? 'Avaliação Presencial Gratuita'
      : appt.payment_status === 'paid'
        ? `Pago (${formatMoney(appt.amount_cents)})`
        : appt.payment_status === 'deposit_paid'
          ? `Sinal 30% pago (${formatMoney(appt.deposit_cents)}) • Restante ${formatMoney(
            Math.max(0, appt.amount_cents - appt.deposit_cents)
          )} no atendimento`
          : `A pagar (${formatMoney(appt.amount_cents)})`;

  return [
    `CONFIRMAR AGENDAMENTO #${appt.id}`,
    appt.rescheduled_from_id
      ? `Olá! Remarquei meu atendimento (antes #${appt.rescheduled_from_id}) no ${clinicName}:`
      : `Olá! Acabei de agendar no ${clinicName}:`,
    `• Serviço: ${appt.service_name}`,
    `• Data: ${formatDateBR(appt.date)}`,
    `• Horário: ${appt.start_time} às ${appt.end_time}`,
    `• Profissional: ${appt.staff_name}`,
    `• Cliente: ${appt.client_name}`,
    `• Modalidade: ${modalidade}`,
    `Por favor, confirme minha agenda!`,
  ].join('\n');
}

export function BookingHome({
  user,
  clinic,
  categories,
  services,
  onBookingCreated,
  onUserUpdated,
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
  const [bookingPhone, setBookingPhone] = useState(user.phone || '');
  const [requireUpfront, setRequireUpfront] = useState<boolean>(() => readUpfrontPref());

  // Índice da foto principal + contador visível por 2s + arraste por toque/mouse
  const [activePhotoByService, setActivePhotoByService] = useState<Record<number, number>>({});
  const [counterVisibleByService, setCounterVisibleByService] = useState<Record<number, boolean>>({});
  const counterTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const swipeStartRef = useRef<{ serviceId: number; x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const shownCounterOnceRef = useRef<Set<number>>(new Set());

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
  const [confirmWhatsappModal, setConfirmWhatsappModal] = useState<Appointment | null>(null);

  useEffect(() => {
    setBookingPhone(user.phone || '');
  }, [user.phone]);

  useEffect(() => {
    const syncPref = () => setRequireUpfront(readUpfrontPref());
    window.addEventListener('wb-preferences-changed', syncPref);
    return () => window.removeEventListener('wb-preferences-changed', syncPref);
  }, []);

  const flashCounter = (serviceId: number) => {
    setCounterVisibleByService((prev) => ({ ...prev, [serviceId]: true }));
    if (counterTimersRef.current[serviceId]) {
      clearTimeout(counterTimersRef.current[serviceId]);
    }
    counterTimersRef.current[serviceId] = setTimeout(() => {
      setCounterVisibleByService((prev) => ({ ...prev, [serviceId]: false }));
    }, 2000);
  };

  const visibleServices = useMemo(() => {
    return services.filter((s) => {
      const modeMatch = mode === 'evaluation' ? s.is_evaluation : !s.is_evaluation;
      const catMatch = selectedCategoryId === 'all' || s.category_id === selectedCategoryId;
      return modeMatch && catMatch;
    });
  }, [services, mode, selectedCategoryId]);

  // Exibir contador apenas na primeira carga da 1ª foto (só reaparece ao recarregar a página)
  useEffect(() => {
    visibleServices.forEach((svc) => {
      if (svc.photos.length > 0 && !shownCounterOnceRef.current.has(svc.id)) {
        shownCounterOnceRef.current.add(svc.id);
        flashCounter(svc.id);
      }
    });
  }, [visibleServices.map((s) => s.id).join(',')]);

  useEffect(() => {
    const multiServices = visibleServices.filter((s) => (s.photos?.length || 0) > 1);
    if (multiServices.length === 0) return;

    const timer = setInterval(() => {
      setActivePhotoByService((prev) => {
        const next = { ...prev };
        for (const svc of multiServices) {
          if (swipeStartRef.current?.serviceId === svc.id) continue;
          const cur = next[svc.id] ?? 0;
          next[svc.id] = (cur + 1) % svc.photos.length;
        }
        return next;
      });
    }, 4000);

    return () => clearInterval(timer);
  }, [visibleServices]);

  useEffect(() => {
    return () => {
      Object.values(counterTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  const activeBookingService =
    bookingModalService || visibleServices.find((s) => s.id === selectedServiceId) || null;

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
    setSelectedServiceId(svc.id);
    setSelectedStaffId(svc.staff[0]?.id ?? null);
    setBookingModalService(svc);
  };

  const submitBooking = async (chosenMethod: 'pix' | 'card' | null) => {
    if (!activeBookingService || !selectedStaffId || !selectedSlot) return;
    setSubmitting(true);
    setError('');
    try {
      let activeUser = user;
      if (user.role === 'client' && !user.phone) {
        if (!bookingPhone.trim()) {
          setError('Informe seu número de WhatsApp com DDD para confirmar sua agenda.');
          setSubmitting(false);
          return;
        }
        activeUser = await backend.updateUserProfile(user.id, { phone: bookingPhone.trim() });
        onUserUpdated(activeUser);
      }

      const created = await backend.createAppointment(activeUser, {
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
      setConfirmWhatsappModal(created);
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
    if (user.role === 'client' && !user.phone && !bookingPhone.trim()) {
      setError('Informe seu número de WhatsApp com DDD para receber a confirmação.');
      return;
    }
    if (!activeBookingService || !selectedStaffId || !selectedSlot) {
      setError('Escolha o profissional, a data e um horário disponível.');
      return;
    }
    if (mode === 'paid' && requireUpfront) {
      setShowCheckout(true);
    } else {
      submitBooking(null);
    }
  };

  const changePhoto = (serviceId: number, total: number, deltaOrIndex: number, isAbsolute = false) => {
    if (total <= 1) return;
    setActivePhotoByService((prev) => {
      const cur = prev[serviceId] ?? 0;
      const next = isAbsolute ? deltaOrIndex : (cur + deltaOrIndex + total) % total;
      return { ...prev, [serviceId]: next };
    });
  };

  const clinicWaDigits = normalizeBrWhatsApp(clinic.provider_whatsapp);

  return (
    <div className="space-y-5">
      <InstallBanner clinicName={clinic.name} onOpenModal={onOpenInstallModal} />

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
            ? 'Sinal de 30% garante seu horário. O restante é pago no atendimento.'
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

      {/* Eyebrow SERVIÇOS + Pílulas em linha única deslizável horizontalmente */}
      <section className="space-y-3">
        <p className="text-center text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
          SERVIÇOS
        </p>

        {mode === 'paid' && (
          <div className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto px-0.5 py-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className="shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition border"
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
                  className="shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition border"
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

        {/* Cards editoriais de tratamento */}
        {visibleServices.length === 0 ? (
          <div className="brand-card p-6 text-center text-xs opacity-70">
            Nenhum serviço cadastrado ainda. O administrador pode cadastrar serviços em{' '}
            <strong>Perfil → Serviços</strong>.
          </div>
        ) : (
          <div className="space-y-4">
            {visibleServices.map((svc) => {
              const photos = svc.photos || [];
              const photoIdx = activePhotoByService[svc.id] ?? 0;
              const mainPhoto = photos[photoIdx] || photos[0];
              const showCounter = counterVisibleByService[svc.id] ?? false;

              return (
                <article
                  key={svc.id}
                  className="relative min-h-[370px] rounded-[26px] overflow-hidden border select-none touch-pan-y flex flex-col justify-between cursor-grab active:cursor-grabbing"
                  style={{
                    borderColor: 'var(--border)',
                    boxShadow: '0 14px 34px rgba(20, 17, 15, 0.14)',
                    background: mainPhoto ? '#14110F' : 'var(--header-grad)',
                  }}
                  onPointerDown={(e) => {
                    suppressClickRef.current = false;
                    swipeStartRef.current = { serviceId: svc.id, x: e.clientX, y: e.clientY };
                  }}
                  onPointerUp={(e) => {
                    const start = swipeStartRef.current;
                    swipeStartRef.current = null;
                    if (!start || start.serviceId !== svc.id) return;
                    const dx = e.clientX - start.x;
                    const dy = e.clientY - start.y;
                    if (Math.abs(dx) >= 35 && Math.abs(dx) > Math.abs(dy)) {
                      suppressClickRef.current = true;
                      changePhoto(svc.id, photos.length, dx < 0 ? 1 : -1, false);
                    }
                  }}
                  onPointerCancel={() => {
                    swipeStartRef.current = null;
                  }}
                  onClick={() => {
                    if (!mainPhoto) return;
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false;
                      return;
                    }
                    setLightboxUrl(mainPhoto);
                  }}
                >
                  {/* Foto cobrindo toda a área do card */}
                  {mainPhoto && (
                    <img
                      src={mainPhoto}
                      alt={svc.name}
                      draggable={false}
                      className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
                    />
                  )}

                  {/* Gradiente escuro suave para leitura sobre a imagem */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/15" />

                  {/* Topo: Categoria à esquerda + Contador único (apenas na 1ª carga) à direita */}
                  <div className="relative z-10 flex items-center justify-between p-3.5">
                    <span
                      className="rounded-full bg-white/90 backdrop-blur-xs px-3 py-1 text-[11px] font-bold shadow-sm"
                      style={{ color: 'var(--text)' }}
                    >
                      {svc.category_name}
                    </span>

                    {photos.length > 0 && (
                      <span
                        className={`pointer-events-none rounded-full bg-black/55 backdrop-blur-sm px-2.5 py-1 text-[11px] font-bold text-white transition-opacity duration-300 ${showCounter ? 'opacity-100' : 'opacity-0'
                          }`}
                      >
                        {photoIdx + 1}/{photos.length}
                      </span>
                    )}
                  </div>

                  {/* Base: Nome + Valor + Botões translúcidos sobre a foto */}
                  <div className="relative z-10 p-5 pt-16 text-center space-y-3">
                    {photos.length > 1 && (
                      <div className="flex items-center justify-center gap-1.5">
                        {photos.map((_, idx) => {
                          const isActive = idx === photoIdx;
                          return (
                            <button
                              key={`${svc.id}-dot-${idx}`}
                              type="button"
                              aria-label={`Ir para foto ${idx + 1}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                changePhoto(svc.id, photos.length, idx, true);
                              }}
                              className={`h-1.5 rounded-full transition-all ${isActive ? 'w-5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'
                                }`}
                            />
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <h3 className="text-[19px] font-extrabold tracking-tight leading-snug text-white drop-shadow-md">
                        {svc.name}
                      </h3>
                      <span className="inline-block rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-3.5 py-1 text-[13px] font-extrabold tracking-tight text-white shadow-sm">
                        {svc.is_evaluation ? 'Avaliação Gratuita' : formatMoney(svc.price_cents)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openBookingFor(svc);
                        }}
                        className="flex-1 rounded-full py-3.5 px-5 text-xs font-extrabold text-white backdrop-blur-md border border-white/30 shadow-lg transition active:scale-[0.98]"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--brand-primary) 78%, transparent)',
                        }}
                      >
                        Agendar este serviço
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailsModalService(svc);
                        }}
                        aria-label="Detalhes do serviço"
                        title="Detalhes do serviço"
                        className="h-11 w-11 shrink-0 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/35 text-white shadow-lg flex items-center justify-center transition active:scale-95"
                      >
                        <Info className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Rodapé da Agenda: Logo da empresa + Nome do responsável */}
      <footer className="pt-4 pb-2 flex flex-col items-center text-center gap-1.5 opacity-85">
        <img
          src={clinic.logo_url || '/logo-gendlez-v1.png'}
          alt={clinic.name}
          className="h-12 w-12 rounded-2xl object-contain drop-shadow-sm"
        />
        <p className="text-xs font-extrabold tracking-tight">{clinic.provider_name}</p>
        <p className="text-[10.5px] opacity-65">{clinic.name}</p>
      </footer>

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
                    ? 'Avaliação Gratuita'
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

            {detailsModalService.photos.length > 0 && (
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
            )}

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
              Agendar este serviço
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
                        <p className="text-[11px] text-slate-500 truncate">{st.specialty || 'Especialista'}</p>
                      </div>
                      {chosen && <UserCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--brand-accent)' }} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Data + WhatsApp do cliente se ainda não preenchido */}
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

              {user.role === 'client' && !user.phone && (
                <div className="mt-2.5">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                    Seu WhatsApp (com DDD) *
                  </label>
                  <input
                    required
                    type="tel"
                    value={bookingPhone}
                    onChange={(e) => setBookingPhone(e.target.value)}
                    placeholder="Ex: 81999998888"
                    className="w-full rounded-xl border border-amber-300 bg-amber-50/50 px-3 py-2 text-xs font-semibold"
                  />
                </div>
              )}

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
                  ? `Continuar · Sinal 30% (${formatMoney(calcDepositCents(bookingModalService.price_cents))})`
                  : 'Confirmar Agendamento'}
            </button>
          </div>
        </div>
      )}

      {/* Popup automático pós-agendamento: Confirme sua agenda pelo WhatsApp */}
      {confirmWhatsappModal && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[390px] rounded-[24px] bg-white p-5 text-center text-slate-900 shadow-2xl space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 shadow-sm">
              <WhatsAppSymbolSvg className="h-8 w-8" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold">Confirme sua agenda pelo WhatsApp!</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Toque no botão abaixo para abrir a conversa no WhatsApp com o studio já preenchida e receber a confirmação da nossa IA.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left text-[11px] text-slate-700 whitespace-pre-line leading-relaxed max-h-44 overflow-y-auto">
              {buildBookingConfirmationMessage(confirmWhatsappModal, clinic.name)}
            </div>

            <div className="space-y-2 pt-1">
              <a
                href={
                  clinicWaDigits
                    ? `https://wa.me/${clinicWaDigits}?text=${encodeURIComponent(
                      buildBookingConfirmationMessage(confirmWhatsappModal, clinic.name)
                    )}`
                    : `https://wa.me/?text=${encodeURIComponent(
                      buildBookingConfirmationMessage(confirmWhatsappModal, clinic.name)
                    )}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] hover:bg-[#1FB858] py-3.5 text-xs font-extrabold text-white shadow-md transition"
              >
                Abrir WhatsApp e Enviar Confirmação
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <button
                type="button"
                onClick={() => setConfirmWhatsappModal(null)}
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Checkout Pix / Cartão */}
      {showCheckout && activeBookingService && selectedSlot && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[390px] rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold">Sinal de 30% · Pagamento Prévio</h3>
                <p className="text-xs text-slate-500">
                  {activeBookingService.name} • Total {formatMoney(activeBookingService.price_cents)}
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

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-1 divide-y divide-slate-200 text-xs">
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-500">Valor do serviço</span>
                <span className="font-bold">{formatMoney(activeBookingService.price_cents)}</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-bold">Sinal agora (30%)</span>
                <span className="font-extrabold" style={{ color: 'var(--brand-accent)' }}>
                  {formatMoney(calcDepositCents(activeBookingService.price_cents))}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-500">Restante no atendimento (70%)</span>
                <span className="font-bold">
                  {formatMoney(
                    activeBookingService.price_cents - calcDepositCents(activeBookingService.price_cents)
                  )}
                </span>
              </div>
            </div>

            <p className="mt-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[10.5px] leading-relaxed text-amber-900">
              Cancelamento pelo app com no mínimo <strong>24h de antecedência</strong>. O sinal não é perdido: vira
              crédito e você tem <strong>24h para remarcar</strong> outro dia ou horário.
            </p>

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
                <p className="mt-2.5 text-xs font-bold">
                  Sinal: {formatMoney(calcDepositCents(activeBookingService.price_cents))}
                </p>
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
              {submitting ? 'Processando...' : 'Pagar sinal e agendar'}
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
