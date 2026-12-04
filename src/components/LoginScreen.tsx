import { useEffect, useState } from 'react';
import { Download, UserPlus, X } from 'lucide-react';
import { backend } from '../lib/backend';
import type { User } from '../types';
import { usePwaInstall } from './InstallPrompt';

interface LoginScreenProps {
  clinicName: string;
  onAuthenticated: (user: User) => void;
  onOpenInstallModal: () => void;
}

export function LoginScreen({ clinicName, onAuthenticated, onOpenInstallModal }: LoginScreenProps) {
  const { isInstalled, canNativePrompt, promptNativeInstall } = usePwaInstall();
  const [accounts, setAccounts] = useState<User[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'apple' | 'demo' | null>(null);
  const [error, setError] = useState('');
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  useEffect(() => {
    if (!backend.isSupabaseReady) {
      backend.listDemoAccounts().then(setAccounts).catch(() => undefined);
    }
  }, []);

  const triggerOAuthLogin = async (provider: 'google' | 'apple') => {
    setError('');
    if (backend.isSupabaseReady) {
      setLoadingProvider(provider);
      try {
        if (provider === 'google') {
          await backend.signInWithGoogle();
        } else {
          await backend.signInWithApple();
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : `Erro ao iniciar login com ${provider === 'google' ? 'Google' : 'Apple'}.`
        );
        setLoadingProvider(null);
      }
      return;
    }
    setShowPicker(true);
  };

  const loginWithDemoGoogle = async (payload: { email: string; name?: string; phone?: string }) => {
    setLoadingProvider('demo');
    setError('');
    try {
      const user = await backend.signInDemoGoogle(payload);
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar.');
    } finally {
      setLoadingProvider(null);
    }
  };

  const roleBadge = (role: User['role']) => {
    if (role === 'super_admin') return { label: 'Super Admin', cls: 'bg-amber-950 text-amber-100' };
    if (role === 'admin') return { label: 'Fornecedor de Serviço', cls: 'bg-slate-900 text-white' };
    if (role === 'staff') return { label: 'Colaborador', cls: 'bg-indigo-100 text-indigo-800' };
    return { label: 'Cliente', cls: 'bg-emerald-100 text-emerald-800' };
  };

  const handleInstallAction = async () => {
    if (canNativePrompt) {
      await promptNativeInstall();
    } else {
      onOpenInstallModal();
    }
  };

  const brandEyebrow = clinicName.startsWith('WB —')
    ? 'STUDIO BELEZA · WALKIANE BUÀRQUE'
    : clinicName.toUpperCase();

  return (
    <div className="login-wrap px-6 py-6">
      {/* Linhas orgânicas curvas sutis no topo e base (como na referência) */}
      <svg
        viewBox="0 0 440 220"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-full opacity-75"
      >
        <path
          d="M-30 28 C 110 86, 290 66, 470 8"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.2"
        />
        <path
          d="M-20 112 C 130 165, 295 142, 465 76"
          stroke="rgba(255,255,255,0.38)"
          strokeWidth="1.2"
        />
      </svg>

      <svg
        viewBox="0 0 440 160"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-full opacity-65"
      >
        <path
          d="M-30 112 C 145 78, 305 94, 470 132"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.2"
        />
      </svg>

      {/* Barra superior discreta para Instalar App (mantendo simetria) */}
      <div className="relative z-10 flex items-center justify-end min-h-[28px]">
        {!isInstalled && (
          <button
            type="button"
            onClick={handleInstallAction}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/45 backdrop-blur-sm border border-white/65 px-3 py-1 text-[11px] font-semibold text-[#3D2F23] shadow-sm hover:bg-white/65 transition"
          >
            <Download className="h-3 w-3" />
            Instalar
          </button>
        )}
      </div>

      {/* Centro Editorial + Card Flutuante */}
      <div className="relative z-10 flex flex-col items-center text-center my-auto py-4">
        {/* Ícone exato do aplicativo sem cortes */}
        <div className="relative inline-flex items-center justify-center">
          <img
            src="/logo-app-v7.png"
            alt={clinicName}
            className="h-[108px] w-[108px] object-contain drop-shadow-[0_12px_26px_rgba(20,17,15,0.22)]"
          />
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 h-3.5 w-3.5 text-white drop-shadow"
          >
            <path
              fill="currentColor"
              d="M8 0L9.6 6.4L16 8L9.6 9.6L8 16L6.4 9.6L0 8L6.4 6.4L8 0Z"
            />
          </svg>
        </div>

        {/* Eyebrow */}
        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.2em] text-white drop-shadow-[0_1px_2px_rgba(60,40,20,0.18)]">
          {brandEyebrow}
        </p>

        {/* Título editorial em serifa itálica */}
        <h1 className="mt-2.5 font-editorial-serif italic text-[36px] leading-[1.12] font-medium text-center">
          <span className="block text-[#1B1510]">Bem-vinda ao seu</span>
          <span className="block" style={{ color: 'var(--brand-accent)' }}>
            momento
          </span>
        </h1>

        <p className="mt-3.5 text-[13.5px] leading-relaxed max-w-[275px] text-center text-[#5B4D40]">
          Agende tratamentos, acompanhe suas sessões e receba lembretes direto no seu WhatsApp.
        </p>

        {/* Card flutuante branco com botões Google e Apple */}
        <div className="mt-8 w-full max-w-[356px] rounded-[28px] bg-white/95 backdrop-blur-md p-4 shadow-[0_18px_44px_rgba(20,17,15,0.08)] border border-white space-y-3">
          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => triggerOAuthLogin('google')}
            className="w-full h-[52px] rounded-2xl bg-white border border-[#EAE2D6] shadow-[0_2px_8px_rgba(20,17,15,0.04)] flex items-center justify-center gap-3 text-[14px] font-semibold text-[#1C1814] hover:bg-[#FAF7F2] transition active:scale-[0.99] disabled:opacity-60"
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
            <span>{loadingProvider === 'google' ? 'Conectando ao Google...' : 'Continuar com Google'}</span>
          </button>

          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => triggerOAuthLogin('apple')}
            className="w-full h-[52px] rounded-2xl bg-[#050505] text-white shadow-[0_4px_14px_rgba(0,0,0,0.16)] flex items-center justify-center gap-2.5 text-[14px] font-semibold hover:bg-[#1A1A1A] transition active:scale-[0.99] disabled:opacity-60"
          >
            <svg className="h-[18px] w-[18px] shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
            </svg>
            <span>{loadingProvider === 'apple' ? 'Conectando à Apple...' : 'Continuar com Apple'}</span>
          </button>
        </div>

        {/* Termos de uso e Privacidade */}
        <p className="mt-4 max-w-[295px] text-center text-[11px] leading-relaxed text-[#7E6E5E]">
          Ao continuar, você concorda com os{' '}
          <button
            type="button"
            onClick={() => setLegalModal('terms')}
            className="underline font-semibold text-[#5E4E3E] hover:text-[#1C1814]"
          >
            Termos de uso
          </button>{' '}
          e a{' '}
          <button
            type="button"
            onClick={() => setLegalModal('privacy')}
            className="underline font-semibold text-[#5E4E3E] hover:text-[#1C1814]"
          >
            Política de privacidade
          </button>
          .
        </p>
      </div>

      <div className="h-3" />

      {/* Modal de Termos / Privacidade */}
      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[390px] rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-extrabold">
                {legalModal === 'terms' ? 'Termos de Uso' : 'Política de Privacidade'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {legalModal === 'terms'
                ? `Ao utilizar o aplicativo ${clinicName}, você concorda que seus agendamentos, avaliações presenciais e registros fotográficos antes/depois são gerenciados em ambiente seguro para acompanhamento exclusivo do seu atendimento.`
                : `Seus dados de contato (e-mail Google/Apple e WhatsApp) são utilizados exclusivamente para autenticação em espaço privado, envio de confirmações e lembretes automáticos do ${clinicName}, em conformidade com a LGPD.`}
            </p>
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              className="brand-btn w-full rounded-2xl py-2.5 text-xs font-bold"
            >
              Entendi
            </button>
          </div>
        </div>
      )}

      {/* Picker Local (Preview sem Supabase) */}
      {showPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[390px] rounded-[22px] bg-white p-5 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-700">
                  G
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Escolha uma conta</h3>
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
              <div className="mt-3.5 space-y-2 max-h-[60dvh] overflow-y-auto">
                {accounts.map((acc) => {
                  const badge = roleBadge(acc.role);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={loadingProvider === 'demo'}
                      onClick={() => loginWithDemoGoogle({ email: acc.email })}
                      className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-slate-200 p-2.5 text-left transition hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={acc.avatar_url || ''}
                          alt={acc.name}
                          className="h-9 w-9 rounded-full bg-slate-100 shrink-0"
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

                <button
                  type="button"
                  onClick={() => setShowNewForm(true)}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <UserPlus className="h-4 w-4" />
                  Usar outra conta (Criar novo espaço)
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
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="juliana@gmail.com"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+55 11 99999-8888"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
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
                    disabled={loadingProvider === 'demo'}
                    className="brand-btn w-2/3 rounded-xl py-2.5 text-xs font-bold"
                  >
                    {loadingProvider === 'demo' ? 'Entrando...' : 'Criar Espaço e Entrar'}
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
