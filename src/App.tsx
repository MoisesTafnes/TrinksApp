import { useCallback, useEffect, useState } from 'react';
import { Calendar, CalendarCheck, LogOut, MessageCircle, Settings, Shield } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AppointmentsList } from './components/AppointmentsList';
import { BookingHome } from './components/BookingHome';
import { EvaluationActionModal } from './components/EvaluationActionModal';
import { InstallPrompt } from './components/InstallPrompt';
import { LoginScreen } from './components/LoginScreen';
import { ProcedurePhotosModal } from './components/ProcedurePhotosModal';
import { WhatsAppSimulator } from './components/WhatsAppSimulator';
import { backend } from './lib/backend';
import { supabase } from './lib/supabase';
import type { Appointment, Category, ClinicSettings, Service, StaffMember, User } from './types';

type ActiveTab = 'home' | 'appointments' | 'whatsapp' | 'admin';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');

  const [clinic, setClinic] = useState<ClinicSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const [evalModalAppt, setEvalModalAppt] = useState<Appointment | null>(null);
  const [photosModalAppt, setPhotosModalAppt] = useState<Appointment | null>(null);

  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

  const loadCatalog = useCallback(async () => {
    const [cl, cats, svcs, st] = await Promise.all([
      backend.getClinic(),
      backend.getCategories(),
      backend.getServices(),
      backend.getStaff(),
    ]);
    setClinic(cl);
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
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <div className="flex flex-col items-center gap-3">
          <img src="/icon-192.png" alt="Studio Essence" className="h-14 w-14 rounded-2xl animate-pulse" />
          <p className="text-xs font-semibold text-slate-300">Carregando seu espaço...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        clinicName={clinic.name}
        onAuthenticated={(loggedUser) => {
          setUser(loggedUser);
          setActiveTab('home');
        }}
      />
    );
  }

  const appointmentsLabel = user.role === 'client' ? 'Minhas Agendas' : 'Agendados';

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Calendar; show: boolean }> = [
    { id: 'home', label: 'Agenda', icon: Calendar, show: true },
    { id: 'appointments', label: appointmentsLabel, icon: CalendarCheck, show: true },
    { id: 'whatsapp', label: 'WhatsApp IA', icon: MessageCircle, show: true },
    { id: 'admin', label: 'Admin', icon: Settings, show: user.role === 'admin' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-24 sm:pb-10">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/icon-192.png" alt={clinic.name} className="h-9 w-9 rounded-xl shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-slate-900">{clinic.name}</p>
              <p className="truncate text-[11px] text-emerald-700 font-semibold">
                {user.role === 'client' ? `Espaço de ${user.name.split(' ')[0]}` : `${user.name} (${user.role})`}
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 rounded-2xl bg-slate-100 p-1">
            {navItems
              .filter((item) => item.show)
              .map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                      active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <InstallPrompt variant="header" />
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 pl-1 pr-2.5 py-1">
              <img src={user.avatar_url || ''} alt={user.name} className="h-6 w-6 rounded-full bg-slate-200" />
              <span className="hidden sm:inline text-xs font-bold text-slate-700">
                {user.name.split(' ')[0]}
              </span>
              {user.role === 'admin' && <Shield className="h-3.5 w-3.5 text-slate-700" />}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              title="Sair da conta"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 sm:py-7">
        {user.role === 'client' && !user.phone && (
          <form
            onSubmit={handleSavePhone}
            className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
          >
            <div>
              <p className="text-xs font-extrabold text-amber-950">
                Informe seu WhatsApp para receber confirmações e lembretes (2h antes)
              </p>
              <p className="text-[11px] text-amber-800">
                Sua conta Google ainda não tem um número de WhatsApp cadastrado neste espaço.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                required
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+55 11 99999-9999"
                className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={savingPhone}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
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
          <WhatsAppSimulator
            user={user}
            appointments={appointments}
            onRefreshAppointments={() => loadAppointments(user)}
          />
        )}

        {activeTab === 'admin' && user.role === 'admin' && (
          <AdminPanel
            user={user}
            clinic={clinic}
            categories={categories}
            services={services}
            staff={staff}
            onRefreshAll={loadCatalog}
            onOpenWhatsApp={() => setActiveTab('whatsapp')}
          />
        )}
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md safe-bottom">
        <div className="grid grid-flow-col auto-cols-fr px-2 pt-1.5">
          {navItems
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold transition ${
                    active ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </div>
      </nav>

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
    </div>
  );
}
