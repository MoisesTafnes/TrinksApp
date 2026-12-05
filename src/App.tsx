import { useCallback, useEffect, useState } from 'react';
import { Calendar, CalendarCheck, CreditCard, LogOut, MessageCircle, ScrollText, ShoppingBag, Sparkles, User as UserIcon } from 'lucide-react';
import { AdminPanel, ProfileAvatarPicker } from './features/admin/AdminPanel';
import { AppointmentsList } from './features/appointments/AppointmentsList';
import { EvaluationActionModal } from './features/appointments/EvaluationActionModal';
import { ProcedurePhotosModal } from './features/appointments/ProcedurePhotosModal';
import { LoginScreen } from './features/auth/LoginScreen';
import { BookingHome, normalizeBrWhatsApp } from './features/booking/BookingHome';
import { EventsPage } from './features/events/EventsPage';
import { PaymentsPage } from './features/payments/PaymentsPage';
import { ProductsPage } from './features/products/ProductsPage';
import { LogsPage } from './features/super-admin/LogsPage';
import { SuperAdminPanel } from './features/super-admin/SuperAdminPanel';
import { backend } from './infrastructure/backend';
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
  const [profileMode, setProfileMode] = useState<'super' | 'studio'>('super');

  useEffect(() => {
    applyThemePalette(loadCachedTheme());
  }, []);

  const loadCatalog = useCallback(async () => {
    const [cl, cats, svcs, st, prods] = await Promise.all([
      backend.getClinic(),
      backend.getCategories(),
      backend.getServices(),
      backend.getStaff(),
      backend.getProducts(),
    ]);
    setClinic(cl);
    applyThemePalette(cl.theme_palette || loadCachedTheme());
    setCategories(cats);
    setServices(svcs);
    setStaff(st);
    setProducts(prods);
  }, []);

  const loadAppointments = useCallback(async (activeUser: User | null) => {
    if (!activeUser) {
      setAppointments([]);
      setEvents([]);
      setProductOrders([]);
      return;
    }
    try {
      const [list, evs, orders] = await Promise.all([
        backend.getAppointments(activeUser),
        backend.getEvents(activeUser),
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
  }, []);

  useEffect(() => {
    Promise.all([backend.getCurrentUser().catch(() => null), loadCatalog().catch(() => undefined)]).then(
      ([currentUser]) => {
        setUser(currentUser);
        setAuthLoaded(true);
      }
    );

    if (supabase) {
      const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
        const currentUser = await backend.getCurrentUser().catch(() => null);
        setUser(currentUser);
        if (session && (window.location.search.includes('code=') || window.location.hash.includes('access_token='))) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      });
      return () => listener.subscription.unsubscribe();
    }
  }, [loadCatalog]);

  useEffect(() => {
    loadAppointments(user);
    if (user?.phone) setPhoneInput(user.phone);
  }, [user?.id, loadAppointments]);

  const handleLogout = async () => {
    await backend.signOut();
    setUser(null);
    setActiveTab('home');
  };

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !phoneInput.trim()) return;
    setSavingPhone(true);
    try {
      const updated = await backend.updateUserProfile(user.id, { phone: phoneInput.trim() });
      setUser(updated);
      setPhoneFeedback('Alterado com sucesso!');
      setTimeout(() => setPhoneFeedback(''), 4000);
    } finally {
      setSavingPhone(false);
    }
  };

  if (!authLoaded || !clinic) {
    return (
      <div className="login-wrap items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <img src="/logo-gendlez-v1.png" alt="Gendlez" className="h-24 w-24 object-contain animate-pulse drop-shadow-xl" />
          <p className="text-xs font-semibold text-[#5B4D40]">Carregando seu espaço...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginScreen
          clinicName={clinic.name}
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

  const appointmentsLabel = user.role === 'client' ? 'Agendas' : 'Agendados';

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Calendar }> = [
    { id: 'home', label: 'Agenda', icon: Calendar },
    { id: 'appointments', label: appointmentsLabel, icon: CalendarCheck },
    { id: 'products', label: 'Produtos', icon: ShoppingBag },
    { id: 'payments', label: 'Pagamentos', icon: CreditCard },
    { id: 'events', label: 'Eventos', icon: Sparkles },
    ...(isSuperAdminRole(user.role) ? [{ id: 'logs' as ActiveTab, label: 'Logs', icon: ScrollText }] : []),
    { id: 'profile', label: 'Perfil', icon: UserIcon },
  ];

  const headerMeta: Record<ActiveTab, { eyebrow: string; title: string }> = {
    home: { eyebrow: 'AGENDAMENTO', title: 'Escolha seu tratamento' },
    appointments: {
      eyebrow: user.role === 'client' ? 'MINHA AGENDA' : 'PAINEL',
      title: user.role === 'client' ? 'Minhas Agendas' : 'Agendamentos',
    },
    products: { eyebrow: 'LOJA', title: 'Produtos' },
    payments: { eyebrow: 'FINANCEIRO', title: 'Pagamentos' },
    events: { eyebrow: 'STUDIO', title: 'Eventos' },
    logs: { eyebrow: 'AUDITORIA', title: 'Logs do Sistema' },
    profile: { eyebrow: 'CONTA', title: 'Perfil' },
  };

  return (
    <>
      <div className="app-shell">
        {/* Header dinâmico com o Nome Fantasia da empresa e título da página ativa */}
        <header className="ntwm-header">
          <div className="text-center">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-white/80 truncate px-2">
              {clinic.name}
            </p>
            <h1 className="text-[20px] font-extrabold tracking-tight text-white leading-tight mt-0.5">
              {headerMeta[activeTab].title}
            </h1>
          </div>
        </header>

        <main className="flex-1 px-4 py-4 space-y-4">
          {user.role === 'client' && !user.phone && (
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

          {activeTab === 'home' && (
            <BookingHome
              user={user}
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
          )}

          {activeTab === 'appointments' && (
            <AppointmentsList
              user={user}
              clinicName={clinic.name}
              clinicWhatsapp={clinic.provider_whatsapp}
              services={services}
              appointments={appointments}
              onRefresh={() => loadAppointments(user)}
              onOpenEvaluationAction={(appt) => setEvalModalAppt(appt)}
              onOpenPhotos={(appt) => setPhotosModalAppt(appt)}
            />
          )}

          {activeTab === 'products' && (
            <ProductsPage
              user={user}
              clinic={clinic}
              products={products}
              orders={productOrders}
              onRefresh={async () => {
                await Promise.all([loadCatalog(), loadAppointments(user)]);
              }}
              onUserUpdated={(updated) => setUser(updated)}
            />
          )}

          {activeTab === 'payments' && (
            <PaymentsPage
              user={user}
              clinicName={clinic.name}
              appointments={appointments}
              onRefresh={() => loadAppointments(user)}
            />
          )}

          {activeTab === 'events' && (
            <EventsPage
              user={user}
              clinic={clinic}
              events={events}
              onRefresh={() => loadAppointments(user)}
            />
          )}

          {activeTab === 'logs' && isSuperAdminRole(user.role) && <LogsPage />}

          {activeTab === 'profile' &&
            (isSuperAdminRole(user.role) ? (
              <div className="space-y-4">
                <div
                  className="grid grid-cols-2 rounded-2xl border p-1 shadow-xs"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => setProfileMode('super')}
                    className="rounded-xl py-2.5 text-xs font-extrabold transition"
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
                    className="rounded-xl py-2.5 text-xs font-extrabold transition"
                    style={
                      profileMode === 'studio'
                        ? { backgroundColor: 'var(--brand-dark)', color: '#fff' }
                        : { color: 'var(--text)', opacity: 0.72 }
                    }
                  >
                    Gestão do Studio
                  </button>
                </div>

                {profileMode === 'super' ? (
                  <>
                    <SuperAdminPanel currentUser={user} onProfilesChanged={loadCatalog} />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700"
                    >
                      <LogOut className="h-4 w-4" />
                      Sair da conta ({user.name})
                    </button>
                  </>
                ) : (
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
                )}
              </div>
            ) : isAdminRole(user.role) ? (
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
            ) : (
              <div className="space-y-6">
                <header className="flex flex-col items-center text-center pt-1 gap-2.5">
                  <ProfileAvatarPicker user={user} onUpdated={(updated) => setUser(updated)} />
                  <p className="text-xs opacity-65">Toque na foto para alterar • {user.name}</p>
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
                className="flex flex-col items-center justify-center gap-0.5 py-1 text-[9.5px] font-bold transition"
                style={{ color: active ? 'var(--brand-primary)' : '#64748B' }}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="truncate max-w-full px-0.5">{item.label}</span>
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
    </>
  );
}
