import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Download, Sparkles, UserPlus, X } from 'lucide-react';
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Slide-to-login state (NTWM style)
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);
  const maxTravelRef = useRef(250);

  useEffect(() => {
    if (!backend.isSupabaseReady) {
      backend.listDemoAccounts().then(setAccounts).catch(() => undefined);
    }
  }, []);

  const triggerGoogleLogin = async () => {
    setError('');
    if (backend.isSupabaseReady) {
      setLoading(true);
      try {
        await backend.signInWithGoogle();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao iniciar login com Google.');
        setLoading(false);
        setDragX(0);
      }
      return;
    }
    setDragX(0);
    setShowPicker(true);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (loading) return;
    const trackWidth = trackRef.current?.clientWidth || 318;
    maxTravelRef.current = Math.max(120, trackWidth - 62);
    startXRef.current = e.clientX - dragX;
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const next = Math.max(0, Math.min(maxTravelRef.current, e.clientX - startXRef.current));
    setDragX(next);
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (dragX >= maxTravelRef.current * 0.62) {
      setDragX(maxTravelRef.current);
      triggerGoogleLogin();
    } else {
      setDragX(0);
    }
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

  const handleInstallAction = async () => {
    if (canNativePrompt) {
      await promptNativeInstall();
    } else {
      onOpenInstallModal();
    }
  };

  return (
    <div className="login-wrap px-6 py-8">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-medium text-white/90">
          <Sparkles className="h-3 w-3" />
          Espaço Privado por Cliente
        </span>
        {!isInstalled && (
          <button
            type="button"
            onClick={handleInstallAction}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
          >
            <Download className="h-3 w-3" />
            Instalar
          </button>
        )}
      </div>

      {/* Hero central idêntico ao NTWM */}
      <div className="flex flex-col items-center text-center my-auto py-8">
        <div
          className="flex items-center justify-center shadow-2xl"
          style={{
            width: 80,
            height: 80,
            borderRadius: 24,
            background: 'rgba(255,255,255,0.1)',
            border: '1px solid rgba(255,255,255,0.22)',
          }}
        >
          <img src="/icon-192.png" alt={clinicName} className="h-14 w-14 rounded-2xl object-contain" />
        </div>

        <p className="mt-5 text-[13px] text-white/80 font-normal">Bem-vindo ao</p>
        <h1 className="mt-1 text-[27px] font-bold tracking-tight leading-tight text-white">
          {clinicName.split('—')[0].trim()}
        </h1>
        {clinicName.includes('—') && (
          <p className="mt-0.5 text-sm font-medium text-white/85">{clinicName.split('—')[1].trim()}</p>
        )}
        <p className="mt-3 text-[13px] font-light text-white/75 max-w-[285px] leading-relaxed">
          Agende com pagamento prévio ou avaliação presencial, acompanhe suas agendas e receba avisos no WhatsApp.
        </p>

        {/* Mini prévia das 3 imagens POC */}
        <div className="mt-5 flex items-center justify-center gap-2">
          {['/poc/fiber-brow.jpg', '/poc/skincare-wb.jpg', '/poc/restauracao-fios.jpg'].map((src) => (
            <img
              key={src}
              src={src}
              alt="Studio Beleza"
              className="h-12 w-12 rounded-xl object-cover border border-white/25 shadow-md"
            />
          ))}
        </div>
      </div>

      {/* Slide-to-login Google Pill idêntico ao NTWM */}
      <div className="flex flex-col items-center gap-3.5 pb-4">
        {error && (
          <div className="w-full max-w-[318px] rounded-2xl bg-rose-500/20 border border-rose-300/40 px-3.5 py-2 text-center text-xs text-white">
            {error}
          </div>
        )}

        <div
          ref={trackRef}
          className="slide-track"
          onClick={() => {
            if (!dragging && dragX === 0) triggerGoogleLogin();
          }}
        >
          <span className="slide-label flex items-center gap-1">
            {loading ? 'Conectando ao Google...' : 'Deslize ou toque para entrar'}
            {!loading && <ChevronRight className="h-3.5 w-3.5 opacity-75" />}
          </span>
          <div
            className={`slide-thumb ${dragging ? 'dragging' : ''}`}
            style={{ transform: `translateX(${dragX}px)` }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" aria-hidden="true">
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
          </div>
        </div>

        <p className="text-[11px] text-white/65 text-center">
          {backend.isSupabaseReady
            ? 'Login oficial com Google via Supabase Auth'
            : 'Modo Preview Local — conecte as chaves do Supabase na Vercel'}
        </p>
      </div>

      {showPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[390px] rounded-[22px] bg-white p-5 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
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
              <div className="mt-3.5 space-y-2 max-h-[60dvh] overflow-y-auto">
                {accounts.map((acc) => {
                  const badge = roleBadge(acc.role);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={loading}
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
                  Usar outra conta Google (Criar novo espaço)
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail Google</label>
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
                    disabled={loading}
                    className="brand-btn w-2/3 rounded-xl py-2.5 text-xs font-bold"
                  >
                    {loading ? 'Entrando...' : 'Criar Espaço e Entrar'}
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
