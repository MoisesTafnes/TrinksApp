import { useEffect, useState } from 'react';
import { Download, ShieldCheck, X } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import type { User } from '../../domain/types';
import { usePwaInstall } from '../../shared/components/InstallPrompt';
import { FULL_TERMS_SECTIONS, SHORT_TERMS_TEXT, TERMS_VERSION } from './legalTerms';

interface LoginScreenProps {
  clinicName: string;
  onAuthenticated: (user: User) => void;
  onOpenInstallModal: () => void;
}

export function LoginScreen({ clinicName: _clinicName, onAuthenticated: _onAuthenticated, onOpenInstallModal }: LoginScreenProps) {
  const { isInstalled, canNativePrompt, promptNativeInstall } = usePwaInstall();
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'apple' | null>(null);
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

  const triggerOAuthLogin = async (provider: 'google' | 'apple') => {
    setError('');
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
  };

  const handleInstallAction = async () => {
    if (canNativePrompt) {
      await promptNativeInstall();
    } else {
      onOpenInstallModal();
    }
  };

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
        {/* Wordmark oficial da Gendlez em destaque (sem ícone quadrado acima e sem eyebrow de studio) */}
        <div className="flex items-center justify-center mb-2">
          <img
            src="/wordmark-gendlez-v1.png"
            alt="Gendlez"
            className="h-20 sm:h-24 w-auto object-contain drop-shadow-[0_10px_24px_rgba(46,20,40,0.12)]"
          />
        </div>

        {/* Título editorial em serifa itálica */}
        <h1 className="mt-2 font-editorial-serif italic text-[36px] leading-[1.12] font-medium text-center">
          <span className="block text-[#1B1510]">Bem-vinda ao seu</span>
          <span className="block" style={{ color: 'var(--brand-accent)' }}>
            momento
          </span>
        </h1>

        <p className="mt-3 text-[13.5px] leading-relaxed max-w-[275px] text-center text-[#5B4D40]">
          Agende tratamentos, acompanhe suas sessões e receba lembretes direto no seu WhatsApp.
        </p>

        {/* Card flutuante refinado com botões Google e Apple */}
        <div className="mt-7 w-full max-w-[360px] rounded-[30px] bg-white/90 backdrop-blur-md p-5 shadow-[0_20px_50px_rgba(46,20,40,0.12)] border border-[#E8D8CA]/90 space-y-3">
          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => triggerOAuthLogin('google')}
            className="w-full h-[54px] rounded-2xl bg-white border border-[#E5D5C7] shadow-[0_4px_14px_rgba(46,20,40,0.06)] flex items-center justify-center gap-3 text-[14px] font-bold text-[#24141D] hover:bg-[#FAF4EC] hover:border-[#B87A56]/60 transition-all active:scale-[0.985] disabled:opacity-60"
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
            className="w-full h-[54px] rounded-2xl bg-gradient-to-r from-[#2E1428] via-[#220F1E] to-[#140A12] text-white shadow-[0_8px_22px_rgba(46,20,40,0.24)] border border-white/10 flex items-center justify-center gap-2.5 text-[14px] font-bold hover:brightness-110 transition-all active:scale-[0.985] disabled:opacity-60"
          >
            <svg className="h-[18px] w-[18px] shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
            </svg>
            <span>{loadingProvider === 'apple' ? 'Conectando à Apple...' : 'Continuar com Apple'}</span>
          </button>
        </div>

        {/* Termos de uso e Privacidade */}
        <p className="mt-4 max-w-[310px] text-center text-[11px] leading-relaxed text-[#6E5C50]">
          Ao continuar, você declara ter lido e concordado com nossos{' '}
          <button
            type="button"
            onClick={() => setLegalModal('short')}
            className="underline font-bold text-[#2E1428] hover:opacity-80"
          >
            Termos de Uso
          </button>{' '}
          e{' '}
          <button
            type="button"
            onClick={() => setLegalModal('short')}
            className="underline font-bold text-[#2E1428] hover:opacity-80"
          >
            Política de Privacidade
          </button>
          {consentSaved ? ' ✓' : '.'}
        </p>
      </div>

      <div className="h-3" />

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
