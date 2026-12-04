import { useCallback, useEffect, useState } from 'react';
import { Calendar, CalendarCheck, Download, LogOut, Palette, User as UserIcon } from 'lucide-react';
import { AdminPanel, ProfileAvatarPicker } from './components/AdminPanel';
import { AppointmentsList } from './components/AppointmentsList';
import { BookingHome } from './components/BookingHome';
import { EvaluationActionModal } from './components/EvaluationActionModal';
import { AutoInstallModal, showAppNotification } from './components/InstallPrompt';
import { LoginScreen } from './components/LoginScreen';
import { ProcedurePhotosModal } from './components/ProcedurePhotosModal';
import { backend } from './lib/backend';
import { supabase } from './lib/supabase';
import { applyThemePalette, loadCachedTheme, THEME_PRESETS, type ThemePalette } from './lib/theme';
import type { Appointment, Category, ClinicSettings, Service, StaffMember, User } from './types';

type ActiveTab = 'home' | 'appointments' | 'profile';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [clientPalette, setClientPalette] = useState<ThemePalette>(() => loadCachedTheme());
  const [showAllClientPalettes, setShowAllClientPalettes] = useState(false);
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
    const applied = applyThemePalette(cl.theme_palette || loadCachedTheme());
    setClientPalette(applied);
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
          <img src="/logo-app-v7.png" alt="Studio Beleza" className="h-24 w-24 object-contain animate-pulse drop-shadow-xl" />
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

  const appointmentsLabel = user.role === 'client' ? 'Minhas Agendas' : 'Agendados';

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Calendar }> = [
    { id: 'home', label: 'Agenda', icon: Calendar },
    { id: 'appointments', label: appointmentsLabel, icon: CalendarCheck },
    { id: 'profile', label: 'Perfil', icon: UserIcon },
  ];

  const headerMeta: Record<ActiveTab, { eyebrow: string; title: string }> = {
    home: { eyebrow: 'AGENDAMENTO', title: 'Escolha seu tratamento' },
    appointments: {
      eyebrow: user.role === 'client' ? 'MINHA AGENDA' : 'PAINEL',
      title: user.role === 'client' ? 'Minhas Agendas' : 'Agendamentos',
    },
    profile: { eyebrow: 'CONTA', title: 'Perfil' },
  };

  return (
    <>
      <div className="app-shell">
        {/* Header dinâmico com o título da página ativa (sem logo e sem nome fixo) */}
        <header className="ntwm-header">
          <div className="text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">
              {headerMeta[activeTab].eyebrow}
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
              clinicWhatsapp={clinic.provider_whatsapp}
              appointments={appointments}
              onRefresh={() => loadAppointments(user)}
              onOpenEvaluationAction={(appt) => setEvalModalAppt(appt)}
              onOpenPhotos={(appt) => setPhotosModalAppt(appt)}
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
                    PALETA DA MARCA
                  </p>
                  <div className="space-y-2.5">
                    {(showAllClientPalettes ? THEME_PRESETS : THEME_PRESETS.slice(0, 3)).map((preset) => {
                      const active = clientPalette.preset_id === preset.preset_id;
                      return (
                        <button
                          key={preset.preset_id}
                          type="button"
                          onClick={() => {
                            const next = applyThemePalette(preset);
                            setClientPalette(next);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-[20px] border px-4 py-3.5 text-left transition"
                          style={{
                            backgroundColor: 'var(--surface)',
                            borderColor: active ? 'var(--brand-primary)' : 'var(--border)',
                            borderWidth: active ? '1.5px' : '1px',
                          }}
                        >
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-extrabold truncate">{preset.name}</p>
                            <p className="mt-0.5 text-[11px] font-medium uppercase opacity-55 tracking-wide">
                              {preset.brand_dark} · {preset.brand_primary} · {preset.bg_color}
                            </p>
                          </div>
                          <div className="flex items-center shrink-0">
                            {[preset.brand_dark, preset.brand_primary, preset.bg_color].map((hex, idx) => (
                              <span
                                key={`${preset.preset_id}-cl-${idx}`}
                                className="h-6 w-6 rounded-full border border-black/10 -ml-1 first:ml-0"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {THEME_PRESETS.length > 3 && (
                    <div className="flex justify-center pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowAllClientPalettes((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-full border bg-white px-3.5 py-1 text-[11px] font-bold opacity-75 hover:opacity-100"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <Palette className="h-3 w-3" style={{ color: 'var(--brand-accent)' }} />
                        {showAllClientPalettes ? 'Mostrar menos cores' : `Ver mais cores (+${THEME_PRESETS.length - 3})`}
                      </button>
                    </div>
                  )}
                </section>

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
                        placeholder="+55 11 99999-9999"
                        className="flex-1 rounded-xl border px-3 py-2 text-xs"
                        style={{ borderColor: 'var(--border)' }}
                      />
                      <button type="submit" disabled={savingPhone} className="brand-btn rounded-xl px-4 py-2 text-xs font-bold">
                        Salvar
                      </button>
                    </div>
                  </form>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setForceInstallModal(true)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl border bg-white py-3 text-xs font-bold"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Instalar App
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sair
                    </button>
                  </div>
                  {THEME_PRESETS.length > 3 && (
                    <div className="flex justify-center pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowAllClientPalettes((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-full border bg-white px-3.5 py-1 text-[11px] font-bold opacity-75 hover:opacity-100"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <Palette className="h-3 w-3" style={{ color: 'var(--brand-accent)' }} />
                        {showAllClientPalettes ? 'Mostrar menos cores' : `Ver mais cores (+${THEME_PRESETS.length - 3})`}
                      </button>
                    </div>
                  )}
                </section>
              </div>
            ))}
        </main>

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
