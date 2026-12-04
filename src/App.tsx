import { useCallback, useEffect, useState } from 'react';
import { Calendar, CalendarCheck, Download, LogOut, MessageCircle, Shield, User as UserIcon } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AppointmentsList } from './components/AppointmentsList';
import { BookingHome } from './components/BookingHome';
import { EvaluationActionModal } from './components/EvaluationActionModal';
import { AutoInstallModal, InstallHeaderButton } from './components/InstallPrompt';
import { LoginScreen } from './components/LoginScreen';
import { ProcedurePhotosModal } from './components/ProcedurePhotosModal';
import { WhatsAppAgentPanel } from './components/WhatsAppAgentPanel';
import { backend } from './lib/backend';
import { supabase } from './lib/supabase';
import { applyThemePalette, loadCachedTheme } from './lib/theme';
import type { Appointment, Category, ClinicSettings, Service, StaffMember, User } from './types';

type ActiveTab = 'home' | 'appointments' | 'whatsapp' | 'profile';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [adminSubTab, setAdminSubTab] = useState<'palette' | 'whatsapp'>('palette');
  const [forceInstallModal, setForceInstallModal] = useState(false);

  const [clinic, setClinic] = useState<ClinicSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const [evalModalAppt, setEvalModalAppt] = useState<Appointment | null>(null);
  const [photosModalAppt, setPhotosModalAppt] = useState<Appointment | null>(null);

  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

  useEffect(() => {
    applyThemePalette(loadCachedTheme());
  }, []);

  const loadCatalog = useCallback(async () => {
    const [cl, cats, svcs, st] = await Promise.all([
      backend.getClinic(),
      backend.getCategories(),
      backend.getServices(),
      backend.getStaff(),
    ]);
    setClinic(cl);
    applyThemePalette(cl.theme_palette || loadCachedTheme());
    setCategories(cats);
    setServices(svcs);
    setStaff(st);
  }, []);

  const loadAppointments = useCallback(async (activeUser: User | null) => {
    if (!activeUser) {
      setAppointments([]);
      return;
    }
    try {
      const list = await backend.getAppointments(activeUser);
      setAppointments(list);
    } catch {
      setAppointments([]);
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
      const { data: listener } = supabase.auth.onAuthStateChange(async () => {
        const currentUser = await backend.getCurrentUser().catch(() => null);
        setUser(currentUser);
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
    } finally {
      setSavingPhone(false);
    }
  };

  if (!authLoaded || !clinic) {
    return (
      <div className="login-wrap items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <img src="/icon-192.png" alt="Studio Beleza" className="h-16 w-16 rounded-2xl animate-pulse" />
          <p className="text-xs font-semibold text-white/80">Carregando seu espaço...</p>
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

  const appointmentsLabel = user.role === 'client' ? 'Minhas Agendas' : 'Agendados';

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Calendar }> = [
    { id: 'home', label: 'Agenda', icon: Calendar },
    { id: 'appointments', label: appointmentsLabel, icon: CalendarCheck },
    { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
    { id: 'profile', label: user.role === 'admin' ? 'Admin' : 'Perfil', icon: user.role === 'admin' ? Shield : UserIcon },
  ];

  return (
    <>
      <div className="app-shell">
        {/* Header estilo NTWM */}
        <header className="ntwm-header">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src="/icon-192.png" alt={clinic.name} className="h-9 w-9 rounded-xl shrink-0 border border-white/20" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white leading-tight">{clinic.name}</p>
                <p className="truncate text-[11px] text-white/80">
                  {user.role === 'client' ? `Espaço de ${user.name.split(' ')[0]}` : `${user.name} (${user.role})`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <InstallHeaderButton onClick={() => setForceInstallModal(true)} />
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
                title="Sair da conta"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Conteúdo Principal */}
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
              }}
              onOpenWhatsApp={() => setActiveTab('whatsapp')}
              onOpenInstallModal={() => setForceInstallModal(true)}
            />
          )}

          {activeTab === 'appointments' && (
            <AppointmentsList
              user={user}
              appointments={appointments}
              onRefresh={() => loadAppointments(user)}
              onOpenEvaluationAction={(appt) => setEvalModalAppt(appt)}
              onOpenPhotos={(appt) => setPhotosModalAppt(appt)}
              onOpenWhatsApp={() => setActiveTab('whatsapp')}
            />
          )}

          {activeTab === 'whatsapp' && (
            <WhatsAppAgentPanel
              user={user}
              onOpenAdminQr={() => {
                setAdminSubTab('whatsapp');
                setActiveTab('profile');
              }}
            />
          )}

          {activeTab === 'profile' &&
            (user.role === 'admin' ? (
              <AdminPanel
                user={user}
                clinic={clinic}
                categories={categories}
                services={services}
                staff={staff}
                initialSubTab={adminSubTab}
                onRefreshAll={loadCatalog}
                onOpenWhatsApp={() => setActiveTab('whatsapp')}
              />
            ) : (
              <div className="space-y-4">
                <div className="brand-card p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <img src={user.avatar_url || ''} alt={user.name} className="h-14 w-14 rounded-full border" />
                    <div>
                      <h2 className="text-base font-extrabold">{user.name}</h2>
                      <p className="text-xs opacity-70">{user.email}</p>
                      <span className="brand-soft-box mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold">
                        Espaço: /{user.space_slug}
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleSavePhone} className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    <label className="block text-xs font-bold opacity-75">Seu WhatsApp para avisos</label>
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+55 11 99999-9999"
                        className="flex-1 rounded-xl border px-3 py-2 text-xs"
                        style={{ borderColor: 'var(--border)' }}
                      />
                      <button type="submit" disabled={savingPhone} className="brand-btn rounded-xl px-4 py-2 text-xs font-bold">
                        Salvar
                      </button>
                    </div>
                  </form>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setForceInstallModal(true)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Instalar App
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sair
                    </button>
                  </div>
                </div>
              </div>
            ))}
        </main>

        {/* Bottom Navigation fixa estilo NTWM */}
        <nav className="bottom-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-bold transition"
                style={{ color: active ? 'var(--brand-primary)' : '#64748B' }}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Prompt automático de instalação logo ao abrir a página */}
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
