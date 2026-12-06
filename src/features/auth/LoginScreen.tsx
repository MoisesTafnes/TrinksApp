import { useEffect, useState } from 'react';
import { ArrowLeft, Download, MessageCircle, ShieldCheck, X } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import type { User } from '../../domain/types';
import { usePwaInstall } from '../../shared/components/InstallPrompt';
import { FULL_TERMS_SECTIONS, SHORT_TERMS_TEXT, TERMS_VERSION } from './legalTerms';

interface LoginScreenProps {
  clinicName: string;
  onAuthenticated: (user: User) => void;
  onOpenInstallModal: () => void;
}

export function LoginScreen({ clinicName: _clinicName, onAuthenticated, onOpenInstallModal }: LoginScreenProps) {
  const { isInstalled, canNativePrompt, promptNativeInstall } = usePwaInstall();
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'whatsapp' | null>(null);
  const [wppMode, setWppMode] = useState(false);
  const [wppName, setWppName] = useState('');
  const [wppPhone, setWppPhone] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const oauthError =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error');
      if (oauthError) {
        setError(decodeURIComponent(oauthError.replace(/\+/g, ' ')));
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch {
      // ignore
    }
  }, []);
  const [legalModal, setLegalModal] = useState<'short' | 'full' | null>(null);
  const [consentSaved, setConsentSaved] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem('gendlez_terms_consent_v1'));
    } catch {
      return false;
    }
  });

  const recordConsent = () => {
    try {
      localStorage.setItem(
        'gendlez_terms_consent_v1',
        JSON.stringify({
          terms_version: TERMS_VERSION,
          accepted_at: new Date().toISOString(),
          user_agent: navigator.userAgent,
        })
      );
      setConsentSaved(true);
    } catch {
      // ignore
    }
    setLegalModal(null);
  };

  const triggerOAuthLogin = async (provider: 'google') => {
    setError('');
    setLoadingProvider(provider);
    try {
      await backend.signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao iniciar login com Google.');
      setLoadingProvider(null);
    }
  };

  const handleWhatsAppSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoadingProvider('whatsapp');
    try {
      const loggedUser = await backend.signInWithWhatsApp({ name: wppName, phone: wppPhone });
      onAuthenticated(loggedUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar com WhatsApp.');
      setLoadingProvider(null);
    }
  };

  const handleInstallAction = async () => {
    if (canNativePrompt) {
      await promptNativeInstall();
    } else {
      onOpenInstallModal();
    }
  };

  return (
    <div className="login-wrap !p-0 overflow-hidden flex flex-col bg-[#F5EFE6]">
      {/* Topo escuro curvo com brilho quente */}
      <div
        className="relative w-full h-[185px] pt-5 pb-12 px-6 flex flex-col items-center justify-between overflow-hidden shrink-0"
        style={{
          background:
            'radial-gradient(circle at 78% 12%, rgba(196, 138, 98, 0.36), transparent 55%), radial-gradient(circle at 12% 88%, rgba(184, 122, 86, 0.28), transparent 52%), linear-gradient(165deg, #33172C 0%, #241020 58%, #190B16 100%)',
        }}
      >
        <div className="w-full flex items-center justify-end min-h-[28px] relative z-10">
          {!isInstalled && (
            <button
              type="button"
              onClick={handleInstallAction}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/25 transition"
            >
              <Download className="h-3 w-3" />
              Instalar
            </button>
          )}
        </div>

        {/* Arco suave creme na base do cabeçalho */}
        <svg
          viewBox="0 0 440 52"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 w-full h-10"
        >
          <path d="M0,42 Q220,-12 440,42 L440,52 L0,52 Z" fill="#F5EFE6" />
        </svg>
      </div>

      {/* Área clara inferior com logo transparente grande (sem caixa branca) */}
      <div className="relative z-10 flex-1 flex flex-col justify-between px-7 pb-7 -mt-3">
        <div className="my-auto space-y-5">
          {/* Logo Gendlez transparente em destaque */}
          <div className="flex justify-center pb-1">
            <img
              src="/logo-gendlez-login.png"
              alt="Gendlez"
              className="h-20 sm:h-24 w-auto object-contain drop-shadow-[0_10px_24px_rgba(46,20,40,0.12)]"
            />
          </div>

          <div className="space-y-2 text-center">
            <h1 className="font-editorial-serif text-[34px] leading-[1.08] font-bold tracking-tight text-[#1E1712]">
              Bem-vinda ao seu
              <br />
              <span style={{ color: '#A87651' }}>momento</span>
            </h1>
            <p className="text-[13.5px] leading-relaxed text-[#6E5F52] max-w-[295px] mx-auto">
              Agende tratamentos, acompanhe suas sessões e receba lembretes no WhatsApp.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            {!wppMode ? (
              <>
                <button
                  type="button"
                  disabled={loadingProvider !== null}
                  onClick={() => triggerOAuthLogin('google')}
                  className="w-full h-[54px] rounded-full bg-[#A87651] hover:bg-[#956643] text-white shadow-[0_12px_26px_rgba(168,118,81,0.32)] flex items-center justify-center gap-3 text-[14.5px] font-bold transition-all active:scale-[0.985] disabled:opacity-60"
                >
                  <span className="h-7 w-7 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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
                  </span>
                  <span>{loadingProvider === 'google' ? 'Conectando ao Google...' : 'Continuar com Google'}</span>
                </button>

                <button
                  type="button"
                  disabled={loadingProvider !== null}
                  onClick={() => {
                    setError('');
                    setWppMode(true);
                  }}
                  className="w-full h-[54px] rounded-full bg-white hover:bg-[#FAF4EC] text-[#1E1712] border border-[#E5D5C7] shadow-[0_8px_20px_rgba(46,20,40,0.06)] flex items-center justify-center gap-2.5 text-[14.5px] font-bold transition-all active:scale-[0.985] disabled:opacity-60"
                >
                  <MessageCircle className="h-5 w-5 text-emerald-600" />
                  <span>Continuar com WhatsApp</span>
                </button>
              </>
            ) : (
              <form
                onSubmit={handleWhatsAppSubmit}
                className="rounded-[24px] bg-white border border-[#E5D5C7] p-4 space-y-3 shadow-[0_12px_30px_rgba(46,20,40,0.08)]"
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setWppMode(false);
                      setError('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#6E5F52] hover:text-[#1E1712]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Voltar
                  </button>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                    Acesso via WhatsApp
                  </span>
                </div>

                <input
                  required
                  type="text"
                  value={wppName}
                  onChange={(e) => setWppName(e.target.value)}
                  placeholder="Seu nome completo"
                  className="w-full rounded-xl border border-[#E5D5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-xs font-semibold text-[#1E1712]"
                />
                <input
                  required
                  type="tel"
                  value={wppPhone}
                  onChange={(e) => setWppPhone(e.target.value)}
                  placeholder="Seu WhatsApp com DDD (ex: 81 99999-9999)"
                  className="w-full rounded-xl border border-[#E5D5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-xs font-semibold text-[#1E1712]"
                />

                <button
                  type="submit"
                  disabled={loadingProvider === 'whatsapp'}
                  className="w-full h-[48px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition active:scale-[0.985] disabled:opacity-60"
                >
                  {loadingProvider === 'whatsapp' ? 'Entrando...' : 'Entrar com WhatsApp'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Termos de uso e Privacidade */}
        <p className="pt-4 text-center text-[11px] leading-relaxed text-[#6E5C50]">
          Ao continuar, você concorda com os{' '}
          <button
            type="button"
            onClick={() => setLegalModal('short')}
            className="underline font-bold text-[#1E1712] hover:opacity-80"
          >
            Termos
          </button>{' '}
          e a{' '}
          <button
            type="button"
            onClick={() => setLegalModal('short')}
            className="underline font-bold text-[#1E1712] hover:opacity-80"
          >
            Privacidade
          </button>
          {consentSaved ? ' ✓' : '.'}
        </p>
      </div>

      {/* Modal de Termos / Privacidade Gendlez */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="w-full max-w-[400px] max-h-[86dvh] overflow-y-auto rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#8E5238]" />
                <h3 className="text-sm font-extrabold">
                  {legalModal === 'short'
                    ? 'Termos de Uso e Privacidade'
                    : 'Termos de Uso da Plataforma Gendlez'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {legalModal === 'short' ? (
              <>
                <p className="text-xs text-slate-600 leading-relaxed">{SHORT_TERMS_TEXT}</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  A <strong>Gendlez</strong> atua como plataforma tecnológica; o estabelecimento parceiro é o prestador
                  direto do serviço.
                </p>
                <button
                  type="button"
                  onClick={() => setLegalModal('full')}
                  className="text-[11px] font-bold underline text-[#8E5238]"
                >
                  Ler documento completo (gendlez.com.br/termos)
                </button>
              </>
            ) : (
              <div className="space-y-3 text-left text-[11.5px] text-slate-600 leading-relaxed">
                <p className="text-[10.5px] font-bold text-slate-500">
                  Última atualização: Dezembro de 2026 · Domínio Oficial: gendlez.com.br
                </p>
                {FULL_TERMS_SECTIONS.map((sec) => (
                  <div key={sec.title} className="space-y-1">
                    <h4 className="text-xs font-extrabold text-slate-900">{sec.title}</h4>
                    {sec.paragraphs.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              {legalModal === 'full' && (
                <button
                  type="button"
                  onClick={() => setLegalModal('short')}
                  className="rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700"
                >
                  Voltar
                </button>
              )}
              <button
                type="button"
                onClick={recordConsent}
                className="brand-btn flex-1 rounded-2xl py-2.5 text-xs font-extrabold"
              >
                Entendi e Concordo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
