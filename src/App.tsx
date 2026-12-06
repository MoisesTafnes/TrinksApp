import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUp,
  BarChart3,
  Building2,
  Calendar,
  CalendarCheck,
  CreditCard,
  FlaskConical,
  LogOut,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  User as UserIcon,
} from 'lucide-react';
import { AdminPanel, ProfileAvatarPicker } from './features/admin/AdminPanel';
import { ProviderOnboardingModal } from './features/admin/ProviderOnboardingModal';
import { StaffTutorialModal } from './features/admin/StaffTutorialModal';
import { AppointmentsList } from './features/appointments/AppointmentsList';
import { EvaluationActionModal } from './features/appointments/EvaluationActionModal';
import { ProcedurePhotosModal } from './features/appointments/ProcedurePhotosModal';
import { LoginScreen } from './features/auth/LoginScreen';
import { BookingHome, normalizeBrWhatsApp } from './features/booking/BookingHome';
import { EventsPage } from './features/events/EventsPage';
import { PaymentsPage } from './features/payments/PaymentsPage';
import { ProductsPage } from './features/products/ProductsPage';
import { LogsPage } from './features/super-admin/LogsPage';
import { MonthlyRevenuePage } from './features/super-admin/MonthlyRevenuePage';
import { SuperAdminDashboard } from './features/super-admin/SuperAdminDashboard';
import { SuperAdminPanel } from './features/super-admin/SuperAdminPanel';
import { backend } from './infrastructure/backend';
import {
  checkAndNotifyClientReminders,
  checkAndNotifyProviderEvents,
  checkAndNotifyValidatedPayments,
  requestAppNotificationPermission,
} from './infrastructure/notificationService';
import { supabase } from './infrastructure/supabaseClient';
import { applyThemePalette, loadCachedTheme } from './infrastructure/themeEngine';
import { AutoInstallModal, showAppNotification } from './shared/components/InstallPrompt';
import {
  isAdminRole,
  isSuperAdminRole,
  type Appointment,
  type Category,
  type ClinicSettings,
  type Product,
  type ProductOrder,
  type Service,
  type StaffMember,
  type StudioEvent,
  type User,
} from './domain/types';

type ActiveTab = 'home' | 'appointments' | 'products' | 'payments' | 'events' | 'logs' | 'profile';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [forceInstallModal, setForceInstallModal] = useState(false);

  const [clinic, setClinic] = useState<ClinicSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [events, setEvents] = useState<StudioEvent[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productOrders, setProductOrders] = useState<ProductOrder[]>([]);

  const [evalModalAppt, setEvalModalAppt] = useState<Appointment | null>(null);
  const [photosModalAppt, setPhotosModalAppt] = useState<Appointment | null>(null);

  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneFeedback, setPhoneFeedback] = useState('');
  const [profileMode, setProfileMode] = useState<'super' | 'studio' | 'sandbox'>('super');
  const [sandboxRole, setSandboxRole] = useState<'admin' | 'client' | null>(null);
  const [sandboxUser, setSandboxUser] = useState<User | null>(null);
  const [providers, setProviders] = useState<User[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [boundProviderSlug, setBoundProviderSlug] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = (params.get('fornecedor') || params.get('studio') || '').trim();
      if (fromUrl) {
        localStorage.setItem('gendlez_bound_provider_v1', fromUrl);
        return fromUrl;
      }
      return localStorage.getItem('gendlez_bound_provider_v1') || '';
    } catch {
      return '';
    }
  });
  const [copiedProviderLink, setCopiedProviderLink] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 220);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!user) return;
    requestAppNotificationPermission().catch(() => undefined);
  }, [user?.id]);

  useEffect(() => {
    if (!user || !clinic) return;
    const activeRoleUser = sandboxRole && isSuperAdminRole(user.role) && sandboxUser ? sandboxUser : user;
    checkAndNotifyValidatedPayments(activeRoleUser, appointments, clinic);
    checkAndNotifyClientReminders(activeRoleUser, appointments, clinic);
    checkAndNotifyProviderEvents(activeRoleUser, events, clinic);
    const timer = setInterval(() => {
      checkAndNotifyClientReminders(activeRoleUser, appointments, clinic);
    }, 60_000);
    return () => clearInterval(timer);
  }, [user, sandboxRole, sandboxUser, appointments, events, clinic]);

  const enterSandbox = (role: 'admin' | 'client') => {
    const id = `sandbox-${role}`;
    const storageKey = `gendlez_sandbox_profile_${id}`;
    let loaded: User | null = null;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) loaded = JSON.parse(raw) as User;
    } catch {
      // ignore
    }
    const profile: User = loaded || {
      id,
      email: `${id}@sandbox.gendlez.com.br`,
      name: role === 'admin' ? 'Fornecedor Teste (Sandbox)' : 'Cliente Teste (Sandbox)',
      avatar_url: null,
      phone: '',
      role,
      specialty: role === 'admin' ? 'Fornecedor Sandbox' : '',
      space_slug: id,
      created_at: new Date().toISOString(),
    };
    localStorage.setItem(storageKey, JSON.stringify(profile));
    setSandboxUser(profile);
    setSandboxRole(role);
    setPhoneInput(profile.phone || '');
    setActiveTab('home');
  };

  useEffect(() => {
    applyThemePalette(loadCachedTheme());
    if (window.location.search.includes('fornecedor=') || window.location.search.includes('studio=')) {
      const params = new URLSearchParams(window.location.search);
      const slug = (params.get('fornecedor') || params.get('studio') || '').trim();
      if (slug) {
        localStorage.setItem('gendlez_bound_provider_v1', slug);
        setBoundProviderSlug(slug);
      }
    }
  }, []);

  const resolveProviderScope = useCallback(
    async (activeUser: User | null): Promise<string | undefined> => {
      if (activeUser?.role === 'admin') return activeUser.id;
      if (activeUser?.role === 'staff') return activeUser.provider_id || undefined;
      if (activeUser?.role === 'super_admin') return selectedProviderId || undefined;
      if (boundProviderSlug) {
        const resolved = await backend.resolveProviderIdBySlugOrId(boundProviderSlug).catch(() => null);
        if (resolved) return resolved;
      }
      return activeUser?.provider_id || undefined;
    },
    [boundProviderSlug, selectedProviderId]
  );

  const loadCatalog = useCallback(
    async (explicitProviderId?: string) => {
      const pid = explicitProviderId ?? (await resolveProviderScope(null));
      const [cl, cats, svcs, st, prods] = await Promise.all([
        backend.getClinic(pid),
        backend.getCategories(pid),
        backend.getServices(pid),
        backend.getStaff(pid),
        backend.getProducts(pid),
      ]);
      setClinic(cl);
      applyThemePalette(cl.theme_palette || loadCachedTheme());
      setCategories(cats);
      setServices(svcs);
      setStaff(st);
      setProducts(prods);
    },
    [resolveProviderScope]
  );

  const loadAppointments = useCallback(
    async (activeUser: User | null, explicitProviderId?: string) => {
      if (!activeUser) {
        setAppointments([]);
        setEvents([]);
        setProductOrders([]);
        return;
      }
      try {
        const pid = explicitProviderId ?? (await resolveProviderScope(activeUser));
        const [list, evs, orders] = await Promise.all([
          backend.getAppointments(activeUser, pid),
          backend.getEvents(activeUser, pid),
          backend.getProductOrders(activeUser),
        ]);
        setAppointments(list);
        setEvents(evs);
        setProductOrders(orders);
      } catch {
        setAppointments([]);
        setEvents([]);
        setProductOrders([]);
      }
    },
    [resolveProviderScope]
  );

  useEffect(() => {
    backend
      .getCurrentUser()
      .catch(() => null)
      .then(async (currentUser) => {
        const pid = await resolveProviderScope(currentUser);
        if (currentUser && currentUser.role === 'client' && pid && currentUser.provider_id !== pid) {
          backend.updateUserProfile(currentUser.id, { provider_id: pid }).catch(() => undefined);
          currentUser.provider_id = pid;
        }
        setUser(currentUser);
        await loadCatalog(pid).catch(() => undefined);
        setAuthLoaded(true);
      });

    if (supabase) {
      let lastLoggedSessionUserId = '';
      const { data: listener } = supabase.auth.onAuthStateChange(async (event, session) => {
        const currentUser = await backend.getCurrentUser().catch(() => null);
        setUser(currentUser);
        if (event === 'SIGNED_IN' && currentUser && lastLoggedSessionUserId !== currentUser.id) {
          lastLoggedSessionUserId = currentUser.id;
          backend.logAction(currentUser, {
            action: 'auth.login',
            entity_type: 'auth',
            entity_id: currentUser.id,
            summary: `${currentUser.name} (${currentUser.role}) entrou no sistema`,
          });
        }
        if (session && (window.location.search.includes('code=') || window.location.hash.includes('access_token='))) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      });
      return () => listener.subscription.unsubscribe();
    }
  }, []);

  useEffect(() => {
    if (!authLoaded) return;
    resolveProviderScope(user).then((pid) => {
      loadCatalog(pid).catch(() => undefined);
      loadAppointments(user, pid);
    });
    if (user?.phone) setPhoneInput(user.phone);
    if (user && isSuperAdminRole(user.role)) {
      backend
        .getAllProfiles()
        .then((all) => {
          const list = all.filter((p) => p.role === 'admin' || p.role === 'super_admin');
          setProviders(list);
          setSelectedProviderId((prev) => prev || list[0]?.id || user.id);
        })
        .catch(() => undefined);
    }
  }, [user?.id, user?.role, authLoaded, selectedProviderId, boundProviderSlug]);

  const handleLogout = async () => {
    await backend.signOut();
    localStorage.removeItem('gendlez_bound_provider_v1');
    setBoundProviderSlug('');
    setUser(null);
    setSandboxRole(null);
    setActiveTab('home');
  };

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !phoneInput.trim()) return;
    setSavingPhone(true);
    try {
      const targetUser = sandboxRole && sandboxUser ? sandboxUser : user;
      const updated = await backend.updateUserProfile(targetUser.id, { phone: phoneInput.trim() });
      if (sandboxRole && sandboxUser) {
        setSandboxUser(updated);
      } else {
        setUser(updated);
      }
      setPhoneFeedback('Alterado com sucesso!');
      setTimeout(() => setPhoneFeedback(''), 4000);
    } finally {
      setSavingPhone(false);
    }
  };

  if (!authLoaded || !clinic) {
    return (
      <div className="login-wrap !flex min-h-dvh flex-col items-center justify-center p-6">
        <div className="my-auto flex flex-col items-center gap-6 w-full max-w-[260px]">
          <img
            src="/logo-gendlez-login.png"
            alt="Gendlez"
            className="h-20 w-auto object-contain drop-shadow-[0_10px_24px_rgba(30,23,18,0.16)]"
          />
          <div className="relative w-full h-2 rounded-full bg-[#E6D8CA]/80 overflow-visible">
            <div className="h-full rounded-full bg-gradient-to-r from-[#8E5238] via-[#B87A56] to-[#D4A359] gendlez-loading-bar" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 gendlez-loading-star"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 text-amber-300 drop-shadow-[0_0_8px_rgba(212,163,89,0.95)]"
                fill="currentColor"
              >
                <path d="M12 1L14.6 9.4L23 12L14.6 14.6L12 23L9.4 14.6L1 12L9.4 9.4L12 1Z" />
              </svg>
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginScreen
          clinicName={clinic.name}
          boundProviderName={
            boundProviderSlug && (window.location.search.includes('fornecedor=') || window.location.search.includes('studio='))
              ? clinic.name
              : null
          }
          onAuthenticated={(loggedUser) => {
            setUser(loggedUser);
            setActiveTab('home');
          }}
          onOpenInstallModal={() => setForceInstallModal(true)}
        />
        <AutoInstallModal
          clinicName={clinic.name}
          forceOpen={forceInstallModal}
          onCloseForce={() => setForceInstallModal(false)}
        />
      </>
    );
  }

  const effectiveUser: User =
    sandboxRole && isSuperAdminRole(user.role) && sandboxUser ? sandboxUser : user;

  if (!isSuperAdminRole(effectiveUser.role) && (effectiveUser.blocked || effectiveUser.active === false)) {
    return (
      <div className="login-wrap items-center justify-center p-6">
        <div className="w-full max-w-[380px] rounded-[24px] border bg-white p-6 text-center space-y-4 shadow-xl" style={{ borderColor: 'var(--border)' }}>
          <h2 className="text-lg font-extrabold text-rose-700">Acesso Suspenso</h2>
          <p className="text-xs opacity-75">
            Sua conta foi {effectiveUser.blocked ? 'bloqueada pelo estabelecimento' : 'desativada'}. Entre em contato com o suporte ou com o responsável pelo estúdio.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700"
          >
            Sair da conta
          </button>
        </div>
      </div>
    );
  }
  const handleEffectiveUserUpdated = (updated: User) => {
    if (sandboxRole && isSuperAdminRole(user.role)) {
      setSandboxUser(updated);
    } else {
      setUser(updated);
    }
  };
  const isSuperView = isSuperAdminRole(effectiveUser.role);
  const appointmentsLabel = isSuperView
    ? 'Receita'
    : effectiveUser.role === 'client'
      ? 'Agendas'
      : 'Agendados';

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Calendar }> = [
    {
      id: 'home',
      label: isSuperView ? 'Geral' : 'Agenda',
      icon: isSuperView ? BarChart3 : Calendar,
    },
    {
      id: 'appointments',
      label: appointmentsLabel,
      icon: isSuperView ? TrendingUp : CalendarCheck,
    },
    { id: 'products', label: 'Produtos', icon: ShoppingBag },
    { id: 'payments', label: 'Pagamentos', icon: CreditCard },
    { id: 'events', label: 'Eventos', icon: Sparkles },
    { id: 'profile', label: 'Perfil', icon: UserIcon },
  ];

  const headerMeta: Record<ActiveTab, { eyebrow: string; title: string }> = {
    home: isSuperView
      ? { eyebrow: 'Plataforma Gendlez • Super admin', title: 'Visão geral' }
      : { eyebrow: 'AGENDAMENTO', title: 'Escolha seu serviço' },
    appointments: isSuperView
      ? { eyebrow: 'Plataforma Gendlez • Financeiro', title: 'Rentabilidade Mensal' }
      : {
          eyebrow: effectiveUser.role === 'client' ? 'MINHA AGENDA' : 'PAINEL',
          title: effectiveUser.role === 'client' ? 'Minhas Agendas' : 'Agendamentos',
        },
    products: {
      eyebrow: isSuperView ? 'Plataforma Gendlez • Catálogo' : 'LOJA',
      title: 'Produtos',
    },
    payments: {
      eyebrow: isSuperView ? 'Plataforma Gendlez • Caixa' : 'FINANCEIRO',
      title: 'Pagamentos',
    },
    events: {
      eyebrow: isSuperView ? 'Plataforma Gendlez • Agenda' : 'EVENTOS',
      title: 'Eventos',
    },
    logs: { eyebrow: 'Plataforma Gendlez • Auditoria', title: 'Logs do Sistema' },
    profile: {
      eyebrow: isSuperView ? 'Plataforma Gendlez • Conta' : 'CONTA',
      title: 'Perfil',
    },
  };

  return (
    <>
      <div className="app-shell">
        {sandboxRole && isSuperAdminRole(user.role) && (
          <div className="bg-amber-950 text-amber-50 px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold">
            <div className="flex items-center gap-1.5 min-w-0">
              <FlaskConical className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span className="truncate">
                SANDBOX: {sandboxRole === 'admin' ? 'Fornecedor' : 'Cliente'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => enterSandbox(sandboxRole === 'admin' ? 'client' : 'admin')}
                className="rounded-lg bg-white/15 px-2 py-1 text-[10px] hover:bg-white/25"
              >
                Trocar p/ {sandboxRole === 'admin' ? 'Cliente' : 'Fornecedor'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSandboxRole(null);
                  setSandboxUser(null);
                  setProfileMode('super');
                  setActiveTab('home');
                }}
                className="rounded-lg bg-amber-400 text-amber-950 px-2 py-1 text-[10px] font-extrabold"
              >
                Sair Sandbox
              </button>
            </div>
          </div>
        )}

        {/* Header dinâmico: Super Admin vê Plataforma Gendlez; Fornecedor/Cliente vê logo e nome do fornecedor */}
        <header className="ntwm-header relative overflow-hidden">
          <div className="flex flex-col items-center text-center">
            {!isSuperView && clinic.logo_url && (
              <img
                src={clinic.logo_url}
                alt={clinic.name}
                className="h-9 w-9 rounded-xl object-cover border border-white/25 shadow-sm mb-1"
              />
            )}
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-white/75 truncate px-2 max-w-full">
              {isSuperView ? headerMeta[activeTab].eyebrow : clinic.name}
            </p>
            <h1 className="font-editorial-serif text-[24px] font-bold tracking-tight text-white leading-tight mt-0.5">
              {headerMeta[activeTab].title}
            </h1>
          </div>
        </header>

        <main className="flex-1 px-4 py-4 space-y-4">
          {effectiveUser.role === 'client' && !effectiveUser.phone && (
            <form
              onSubmit={handleSavePhone}
              className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 space-y-2"
            >
              <p className="text-xs font-extrabold text-amber-950">
                Informe seu WhatsApp para confirmações e lembretes (2h antes)
              </p>
              <div className="flex gap-2">
                <input
                  required
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="+55 11 99999-9999"
                  className="flex-1 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={savingPhone}
                  className="brand-btn rounded-xl px-4 py-2 text-xs font-bold"
                >
                  Salvar
                </button>
              </div>
            </form>
          )}

          {activeTab === 'home' &&
            (isSuperView ? (
              <SuperAdminDashboard appointments={appointments} clinicName={clinic.name} />
            ) : (
              <BookingHome
                user={effectiveUser}
                clinic={clinic}
                categories={categories}
                services={services}
                onBookingCreated={async () => {
                  await loadAppointments(user);
                  showAppNotification(
                    clinic.name,
                    'Agendamento registrado! Você receberá confirmação e lembrete no WhatsApp.'
                  );
                }}
                onUserUpdated={(updated) => setUser(updated)}
                onOpenInstallModal={() => setForceInstallModal(true)}
              />
            ))}

          {activeTab === 'appointments' &&
            (isSuperView ? (
              <MonthlyRevenuePage appointments={appointments} />
            ) : (
              <AppointmentsList
                user={effectiveUser}
                clinicName={clinic.name}
                clinicWhatsapp={clinic.provider_whatsapp}
                services={services}
                appointments={appointments}
                onRefresh={() => loadAppointments(user)}
                onOpenEvaluationAction={(appt) => setEvalModalAppt(appt)}
                onOpenPhotos={(appt) => setPhotosModalAppt(appt)}
              />
            ))}

          {activeTab === 'products' && (
            <ProductsPage
              user={effectiveUser}
              clinic={clinic}
              products={products}
              orders={productOrders}
              services={services}
              onRefresh={async () => {
                await Promise.all([loadCatalog(), loadAppointments(user)]);
              }}
              onUserUpdated={(updated) => setUser(updated)}
            />
          )}

          {activeTab === 'payments' && (
            <PaymentsPage
              user={effectiveUser}
              clinicName={clinic.name}
              appointments={appointments}
              onRefresh={() => loadAppointments(user)}
            />
          )}

          {activeTab === 'events' && (
            <EventsPage
              user={effectiveUser}
              clinic={clinic}
              events={events}
              onRefresh={() => loadAppointments(user)}
            />
          )}

          {activeTab === 'logs' && isSuperView && <LogsPage />}

          {activeTab === 'profile' &&
            (isSuperView ? (
              <div className="space-y-4">
                <div
                  className="grid grid-cols-3 rounded-2xl border p-1 shadow-xs gap-1"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => setProfileMode('super')}
                    className="rounded-xl py-2.5 px-1 text-[11px] font-extrabold transition"
                    style={
                      profileMode === 'super'
                        ? { backgroundColor: 'var(--brand-dark)', color: '#fff' }
                        : { color: 'var(--text)', opacity: 0.72 }
                    }
                  >
                    Super Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileMode('studio')}
                    className="rounded-xl py-2.5 px-1 text-[11px] font-extrabold transition"
                    style={
                      profileMode === 'studio'
                        ? { backgroundColor: 'var(--brand-dark)', color: '#fff' }
                        : { color: 'var(--text)', opacity: 0.72 }
                    }
                  >
                    Fornecedores
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileMode('sandbox')}
                    className="rounded-xl py-2.5 px-1 text-[11px] font-extrabold transition inline-flex items-center justify-center gap-1"
                    style={
                      profileMode === 'sandbox'
                        ? { backgroundColor: 'var(--brand-dark)', color: '#fff' }
                        : { color: 'var(--text)', opacity: 0.72 }
                    }
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    Sandbox
                  </button>
                </div>

                {profileMode === 'super' ? (
                  <>
                    <SuperAdminPanel currentUser={user} onProfilesChanged={loadCatalog} />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-rose-200 bg-white hover:bg-rose-50 py-3.5 text-xs font-extrabold text-rose-700 shadow-xs transition active:scale-[0.985]"
                    >
                      <LogOut className="h-4 w-4" />
                      Sair da conta
                    </button>
                  </>
                ) : profileMode === 'sandbox' ? (
                  <section
                    className="rounded-[24px] border p-5 space-y-4"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="h-10 w-10 rounded-2xl flex items-center justify-center text-white"
                        style={{ backgroundColor: 'var(--brand-dark)' }}
                      >
                        <FlaskConical className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="text-sm font-extrabold">Modo Sandbox (Módulo de Testes)</h2>
                        <p className="text-xs opacity-65">
                          Simule a experiência real do fornecedor ou do cliente final sem sair da sua conta.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => enterSandbox('admin')}
                        className="w-full rounded-2xl border bg-white p-4 text-left hover:border-amber-700/40 transition space-y-1"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <p className="text-xs font-extrabold flex items-center gap-2">
                          <Building2 className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                          Modo Teste do Fornecedor
                        </p>
                        <p className="text-[11px] opacity-65">
                          Testa agendamentos recebidos, atendimento, produtos, pagamentos e configurações do fornecedor.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => enterSandbox('client')}
                        className="w-full rounded-2xl border bg-white p-4 text-left hover:border-emerald-700/40 transition space-y-1"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <p className="text-xs font-extrabold flex items-center gap-2">
                          <UserIcon className="h-4 w-4 text-emerald-600" />
                          Modo Teste do Cliente
                        </p>
                        <p className="text-[11px] opacity-65">
                          Testa a tela de escolha de tratamentos, agendamento, remarcação, compras e perfil do cliente.
                        </p>
                      </button>
                    </div>
                  </section>
                ) : (
                  <div className="space-y-3">
                    <div
                      className="rounded-[20px] border p-3.5 space-y-2"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider opacity-65">
                        Selecionar Fornecedor
                      </label>
                      <select
                        value={selectedProviderId}
                        onChange={(e) => setSelectedProviderId(e.target.value)}
                        className="w-full rounded-xl border bg-white px-3 py-2 text-xs font-bold"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        {providers.length === 0 ? (
                          <option value={user.id}>{clinic.name}</option>
                        ) : (
                          providers.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.email}) — {p.role === 'super_admin' ? 'Matriz' : 'Fornecedor'}
                            </option>
                          ))
                        )}
                      </select>
                      <p className="text-[10.5px] opacity-60">
                        Fornecedor selecionado:{' '}
                        <strong>
                          {providers.find((p) => p.id === selectedProviderId)?.name || clinic.name}
                        </strong>
                      </p>
                      {(() => {
                        const selProv = providers.find((p) => p.id === selectedProviderId);
                        const slug = selProv?.space_slug || selProv?.id || 'matriz';
                        const shareUrl = `${window.location.origin}/?fornecedor=${encodeURIComponent(slug)}`;
                        return (
                          <div className="rounded-xl border bg-white px-3 py-2 flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--border)' }}>
                            <span className="truncate font-mono text-[10px] opacity-75">{shareUrl}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(shareUrl);
                                setCopiedProviderLink(true);
                                setTimeout(() => setCopiedProviderLink(false), 2500);
                              }}
                              className="shrink-0 rounded-lg px-2.5 py-1 text-[10.5px] font-bold text-white"
                              style={{ backgroundColor: 'var(--brand-dark)' }}
                            >
                              {copiedProviderLink ? 'Copiado!' : 'Copiar link'}
                            </button>
                          </div>
                        );
                      })()}
                    </div>

                    <AdminPanel
                      user={user}
                      clinic={clinic}
                      categories={categories}
                      services={services}
                      staff={staff}
                      onRefreshAll={loadCatalog}
                      onUserUpdated={(updated) => setUser(updated)}
                      onLogout={handleLogout}
                    />

                    {/* Serviços e Produtos realmente cadastrados pelo fornecedor selecionado */}
                    <section
                      className="rounded-[22px] border p-4 space-y-3"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <h3 className="text-xs font-extrabold uppercase tracking-wider opacity-70">
                        Serviços do Fornecedor ({services.length})
                      </h3>
                      {services.length === 0 ? (
                        <p className="text-xs opacity-60">Nenhum serviço cadastrado por este fornecedor.</p>
                      ) : (
                        <div className="space-y-2">
                          {services.map((svc) => (
                            <div
                              key={svc.id}
                              className="flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-xs"
                              style={{ borderColor: 'var(--border)' }}
                            >
                              <div className="min-w-0">
                                <p className="font-bold truncate">
                                  <span className="font-mono text-[10px] opacity-60 mr-1.5">#{svc.id}</span>
                                  {svc.name}
                                </p>
                                <p className="text-[10.5px] opacity-60 truncate">
                                  {svc.category_name} · {svc.duration_minutes} min
                                </p>
                              </div>
                              <span className="font-extrabold shrink-0">
                                {svc.is_evaluation ? 'Gratuito' : `R$ ${(svc.price_cents / 100).toFixed(2).replace('.', ',')}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section
                      className="rounded-[22px] border p-4 space-y-3"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <h3 className="text-xs font-extrabold uppercase tracking-wider opacity-70">
                        Produtos do Fornecedor ({products.length})
                      </h3>
                      {products.length === 0 ? (
                        <p className="text-xs opacity-60">Nenhum produto cadastrado por este fornecedor.</p>
                      ) : (
                        <div className="space-y-2">
                          {products.map((prod) => (
                            <div
                              key={prod.id}
                              className="flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-xs"
                              style={{ borderColor: 'var(--border)' }}
                            >
                              <div className="min-w-0">
                                <p className="font-bold truncate">
                                  <span className="font-mono text-[10px] opacity-60 mr-1.5">#{prod.id}</span>
                                  {prod.name}
                                </p>
                                <p className="text-[10.5px] opacity-60 truncate">
                                  {prod.category} · Estoque: {prod.stock_qty}
                                </p>
                              </div>
                              <span className="font-extrabold shrink-0">
                                R$ {(prod.price_cents / 100).toFixed(2).replace('.', ',')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </div>
            ) : isAdminRole(effectiveUser.role) ? (
              <AdminPanel
                user={effectiveUser}
                clinic={clinic}
                categories={categories}
                services={services}
                staff={staff}
                onRefreshAll={loadCatalog}
                onUserUpdated={handleEffectiveUserUpdated}
                onLogout={handleLogout}
              />
            ) : (
              <div className="space-y-6">
                <header className="flex flex-col items-center text-center pt-1 gap-2.5">
                  <ProfileAvatarPicker user={effectiveUser} onUpdated={handleEffectiveUserUpdated} />
                  <p className="text-xs opacity-65">Toque na foto para alterar • {effectiveUser.name}</p>
                </header>

                <section className="space-y-2.5">
                  <p className="text-center text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
                    PREFERÊNCIAS
                  </p>
                  <form
                    onSubmit={handleSavePhone}
                    className="rounded-[20px] border p-4 space-y-2.5"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <label className="block text-xs font-bold">Seu WhatsApp para confirmações e lembretes</label>
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+55 81 99999-9999"
                        className="flex-1 rounded-xl border px-3 py-2 text-xs"
                        style={{ borderColor: 'var(--border)' }}
                      />
                      <button type="submit" disabled={savingPhone} className="brand-btn rounded-xl px-4 py-2 text-xs font-bold">
                        Salvar
                      </button>
                    </div>
                    {phoneFeedback && (
                      <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-extrabold text-emerald-800 text-center">
                        {phoneFeedback}
                      </p>
                    )}
                  </form>

                  <div className="flex gap-2">
                    <a
                      href={
                        normalizeBrWhatsApp(clinic.provider_whatsapp)
                          ? `https://wa.me/${normalizeBrWhatsApp(clinic.provider_whatsapp)}?text=${encodeURIComponent(
                              `Olá! Gostaria de solicitar acesso como Fornecedor de Serviços no ${clinic.name}. Meu e-mail de acesso é: ${user.email}`
                            )}`
                          : `https://wa.me/?text=${encodeURIComponent(
                              `Olá! Gostaria de solicitar acesso como Fornecedor de Serviços no ${clinic.name}. Meu e-mail de acesso é: ${user.email}`
                            )}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl border bg-white py-3 px-2 text-xs font-bold text-center"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--brand-accent)' }} />
                      <span className="truncate">Fornecer serviços (Suporte)</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sair
                    </button>
                  </div>
                </section>
              </div>
            ))}
        </main>

        <nav
          className="bottom-nav"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-0.5 py-2 px-0.5 text-[10px] font-semibold transition"
                style={{
                  color: active ? 'var(--brand-accent, #A87651)' : '#64748B',
                }}
              >
                <Icon className="h-[23px] w-[23px]" strokeWidth={active ? 2.4 : 1.8} />
                <span className="leading-tight whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <AutoInstallModal
        clinicName={clinic.name}
        forceOpen={forceInstallModal}
        onCloseForce={() => setForceInstallModal(false)}
      />

      {evalModalAppt && (
        <EvaluationActionModal
          user={user}
          evaluation={evalModalAppt}
          services={services}
          onClose={() => setEvalModalAppt(null)}
          onCompleted={async (createdAppt, openPhotos) => {
            setEvalModalAppt(null);
            await loadAppointments(user);
            if (openPhotos) {
              setPhotosModalAppt(createdAppt);
            }
          }}
        />
      )}

      {photosModalAppt && (
        <ProcedurePhotosModal
          user={user}
          appointment={photosModalAppt}
          onClose={() => setPhotosModalAppt(null)}
          onUpdated={async (updated) => {
            setPhotosModalAppt(updated);
            await loadAppointments(user);
          }}
        />
      )}

      {effectiveUser.role === 'admin' && !clinic.onboarding_completed && (
        <ProviderOnboardingModal
          user={effectiveUser}
          clinic={clinic}
          categories={categories}
          services={services}
          onCompleted={async () => {
            await loadCatalog(effectiveUser.id);
          }}
        />
      )}

      {effectiveUser.role === 'staff' &&
        !effectiveUser.staff_tutorial_seen &&
        !localStorage.getItem(`gendlez_staff_tutorial_seen_${effectiveUser.id}`) && (
          <StaffTutorialModal
            user={effectiveUser}
            clinicName={clinic.name}
            onCompleted={(updated) => {
              setUser(updated);
            }}
          />
        )}

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Voltar ao topo"
          title="Voltar ao topo"
          className="fixed bottom-20 right-4 z-40 h-9 w-9 rounded-full border shadow-lg flex items-center justify-center transition hover:scale-105 active:scale-95"
          style={{
            backgroundColor: 'var(--brand-dark)',
            color: '#fff',
            borderColor: 'rgba(255,255,255,0.2)',
          }}
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}
    </>
  );
}
