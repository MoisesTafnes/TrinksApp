import { useEffect, useState } from 'react';
import { CalendarCheck2, Lock, ShieldCheck, Sparkles, UserPlus, X } from 'lucide-react';
import { backend } from '../lib/backend';
import type { User } from '../types';
import { InstallPrompt } from './InstallPrompt';

interface LoginScreenProps {
  clinicName: string;
  onAuthenticated: (user: User) => void;
}

export function LoginScreen({ clinicName, onAuthenticated }: LoginScreenProps) {
  const [accounts, setAccounts] = useState<User[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!backend.isSupabaseReady) {
      backend.listDemoAccounts().then(setAccounts).catch(() => undefined);
    }
  }, []);

  const handleGoogleButtonClick = async () => {
    setError('');
    if (backend.isSupabaseReady) {
      setLoading(true);
      try {
        await backend.signInWithGoogle();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao iniciar login com Google.');
        setLoading(false);
      }
      return;
    }
    setShowPicker(true);
  };

  const loginWithDemoGoogle = async (payload: { email: string; name?: string; phone?: string }) => {
    setLoading(true);
    setError('');
    try {
      const user = await backend.signInDemoGoogle(payload);
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar com o Google.');
    } finally {
      setLoading(false);
    }
  };

  const roleBadge = (role: User['role']) => {
    if (role === 'admin') return { label: 'Admin', cls: 'bg-slate-900 text-white' };
    if (role === 'staff') return { label: 'Colaborador', cls: 'bg-indigo-100 text-indigo-800' };
    return { label: 'Espaço do Cliente', cls: 'bg-emerald-100 text-emerald-800' };
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white flex flex-col justify-between p-5 sm:p-8">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src="/icon-192.png"
            alt="Studio Essence"
            className="h-10 w-10 rounded-2xl shadow-lg shadow-emerald-500/20"
          />
          <div>
            <p className="text-sm font-bold tracking-tight text-white">{clinicName}</p>
            <p className="text-[11px] text-emerald-300/90">Web App Instalável (PWA)</p>
          </div>
        </div>
        <InstallPrompt variant="hero" />
      </header>

      <main className="mx-auto my-8 grid w-full max-w-4xl gap-8 md:grid-cols-2 md:items-center">
        <div className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Cada cliente possui seu próprio espaço
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Sua agenda inteligente com <span className="text-emerald-400">login Google</span> e WhatsApp IA.
          </h1>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Entre com sua conta Google, acesse seu espaço exclusivo para acompanhar suas agendas, escolha entre
            agendamento com pagamento prévio ou avaliação presencial gratuita com localização no Google Maps.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <CalendarCheck2 className="h-5 w-5 text-emerald-400 mb-1.5" />
              <p className="text-xs font-bold text-white">Confirmação via WhatsApp</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Lembrete 2h antes e acompanhamento automático por 3 dias.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <Lock className="h-5 w-5 text-sky-400 mb-1.5" />
              <p className="text-xs font-bold text-white">Espaço Privado</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Cada cliente visualiza apenas suas próprias agendas e conversas.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-6 sm:p-8 text-slate-900 shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Entrar no seu espaço</h2>
              <p className="text-xs text-slate-500 mt-1">
                {backend.isSupabaseReady
                  ? 'Autenticação Google oficial via Supabase Auth'
                  : 'Acesso rápido com sua conta Google'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleButtonClick}
            className="flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 hover:border-slate-300 active:scale-[0.99] disabled:opacity-50"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {loading ? 'Conectando ao Google...' : 'Continuar com o Google'}
          </button>

          {!backend.isSupabaseReady && accounts.length > 0 && (
            <div className="mt-5 rounded-2xl bg-slate-50 p-4 border border-slate-100">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                Modo Preview Local (Aguardando chaves Supabase)
              </p>
              <div className="space-y-2">
                {accounts.map((acc) => {
                  const badge = roleBadge(acc.role);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={loading}
                      onClick={() => loginWithDemoGoogle({ email: acc.email })}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={acc.avatar_url || ''}
                          alt={acc.name}
                          className="h-8 w-8 rounded-full bg-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">{acc.name}</p>
                          <p className="truncate text-[11px] text-slate-500">{acc.email}</p>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-4xl text-center text-[11px] text-slate-400">
        Instale este aplicativo via web no Android, iOS ou computador para acesso em tela cheia.
      </footer>

      {showPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-700">
                  G
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Escolha uma conta Google</h3>
                  <p className="text-[11px] text-slate-500">Para entrar em {clinicName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!showNewForm ? (
              <div className="mt-4 space-y-2">
                {accounts.map((acc) => {
                  const badge = roleBadge(acc.role);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={loading}
                      onClick={() => loginWithDemoGoogle({ email: acc.email })}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-left transition hover:border-emerald-500 hover:bg-emerald-50/40"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={acc.avatar_url || ''}
                          alt={acc.name}
                          className="h-10 w-10 rounded-full bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">{acc.name}</p>
                          <p className="truncate text-xs text-slate-500">{acc.email}</p>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowNewForm(true)}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 py-3 text-xs font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
                >
                  <UserPlus className="h-4 w-4" />
                  Usar outra conta Google (Criar novo espaço de cliente)
                </button>
              </div>
            ) : (
              <form
                className="mt-4 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  loginWithDemoGoogle({ email, name, phone });
                }}
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nome completo</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Juliana Martins"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail Google</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="juliana@gmail.com"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp para avisos</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+55 11 99999-8888"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNewForm(false)}
                    className="w-1/3 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700"
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-2/3 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {loading ? 'Entrando...' : 'Criar meu Espaço e Entrar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
