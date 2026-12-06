import { useEffect, useRef, useState } from 'react';
import { Download, ShieldCheck, X } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import type { User } from '../../domain/types';
import { usePwaInstall } from '../../shared/components/InstallPrompt';
import { FULL_TERMS_SECTIONS, SHORT_TERMS_TEXT, TERMS_VERSION } from './legalTerms';

interface LoginScreenProps {
  clinicName: string;
  boundProviderName?: string | null;
  onAuthenticated: (user: User) => void;
  onOpenInstallModal: () => void;
}

export function LoginScreen({ clinicName: _clinicName, boundProviderName, onAuthenticated: _onAuthenticated, onOpenInstallModal }: LoginScreenProps) {
  const { isInstalled, canNativePrompt, promptNativeInstall } = usePwaInstall();
  const [loadingProvider, setLoadingProvider] = useState<'google' | null>(null);
  const [error, setError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio('/gendlez-login-sound.mp3');
    audio.volume = 0.7;
    audioRef.current = audio;

    let unlocked = false;
    const tryPlay = () => {
      if (unlocked) return;
      audio
        .play()
        .then(() => {
          unlocked = true;
          window.removeEventListener('pointerdown', tryPlay);
          window.removeEventListener('keydown', tryPlay);
        })
        .catch(() => {
          // Navegador bloqueou autoplay sem interação; toca no primeiro toque/clique
        });
    };

    tryPlay();
    window.addEventListener('pointerdown', tryPlay, { passive: true });
    window.addEventListener('keydown', tryPlay, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', tryPlay);
      window.removeEventListener('keydown', tryPlay);
      audio.pause();
      audioRef.current = null;
    };
  }, []);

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

  const handleInstallAction = async () => {
    if (canNativePrompt) {
      await promptNativeInstall();
    } else {
      onOpenInstallModal();
    }
  };

  return (
    <div className="login-wrap !p-0 overflow-hidden flex flex-col relative">
      {/* Fundo texturizado silk champagne com linhas orgânicas sutis */}
      <svg
        viewBox="0 0 440 220"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-full opacity-75"
      >
        <path
          d="M-30 28 C 110 86, 290 66, 470 8"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="1.2"
        />
        <path
          d="M-20 112 C 130 165, 295 142, 465 76"
          stroke="rgba(255,255,255,0.45)"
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
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="1.2"
        />
      </svg>

      {/* Barra superior discreta */}
      <div className="relative z-10 w-full pt-5 px-6 flex items-center justify-end min-h-[44px]">
        {!isInstalled && (
          <button
            type="button"
            onClick={handleInstallAction}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/65 backdrop-blur-md border border-white/80 px-3 py-1 text-[11px] font-semibold text-[#1E1712] hover:bg-white transition shadow-2xs"
          >
            <Download className="h-3 w-3" />
            Instalar
          </button>
        )}
      </div>

      {/* Bloco centralizado vertical e horizontalmente */}
      <div className="relative z-10 flex-1 flex flex-col justify-between px-7 pb-7">
        <div className="my-auto w-full space-y-5">
          {boundProviderName && (
            <div className="flex justify-center">
              <span className="rounded-full bg-white/80 border border-[#E5D5C7] px-3.5 py-1 text-[11px] font-bold text-[#2E1428] shadow-2xs">
                Acesso exclusivo · {boundProviderName}
              </span>
            </div>
          )}
          {/* Logo Gendlez: G gira o relógio, estrela percorre o círculo do G até parar, e "endlez" sai de dentro do G para a direita (1x ao carregar) */}
          <div className="flex justify-center">
            <div className="relative inline-flex items-center justify-center">
              {/* Emblema G com ponteiro girando */}
              <div className="relative z-10 shrink-0 gendlez-emblem-once">
                <img
                  src="/logo-gendlez-v1.png"
                  alt="G"
                  className="h-20 sm:h-24 w-20 sm:w-24 object-contain drop-shadow-[0_10px_22px_rgba(30,23,18,0.16)]"
                />
                {/* Ponteiro sutil girando no centro do G */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[46%] left-[47%] h-4 w-0.5 origin-bottom -translate-x-1/2 -translate-y-full rounded-full bg-[#7A4329]/70 gendlez-clock-once"
                />
                {/* Estrelinha percorrendo o círculo do G até sua posição final */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[4%] right-[4%] h-7 w-7 flex items-center justify-center gendlez-star-once"
                >
                  <span className="absolute inset-0 rounded-full bg-amber-300/60 blur-md" />
                  <svg
                    viewBox="0 0 24 24"
                    className="relative h-5 w-5 text-amber-200 drop-shadow-[0_0_10px_rgba(251,191,36,0.98)]"
                    fill="currentColor"
                  >
                    <path d="M12 1L14.6 9.4L23 12L14.6 14.6L12 23L9.4 14.6L1 12L9.4 9.4L12 1Z" />
                  </svg>
                </span>
              </div>

              {/* Texto "endlez" saindo de dentro do G para a direita */}
              <span className="gendlez-wordmark-once -ml-2 text-[38px] sm:text-[44px] font-extrabold tracking-[-0.03em] text-[#2A1822] select-none leading-none">
                endlez
              </span>
            </div>
          </div>

          <div className="space-y-2 text-center">
            <h1 className="text-[30px] leading-[1.12] font-extrabold tracking-[-0.025em] text-[#1E1712]">
              Bem-vinda ao seu{' '}
              <span style={{ color: '#A87651' }}>momento</span>
            </h1>
            <p className="text-[13.5px] leading-relaxed text-[#5B4D40] max-w-[295px] mx-auto font-medium">
              Agende serviços, acompanhe suas sessões e receba lembretes no WhatsApp.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loadingProvider !== null}
              onClick={() => triggerOAuthLogin('google')}
              className="w-full h-[54px] rounded-full bg-[#A87651] hover:bg-[#956643] text-white shadow-[0_12px_26px_rgba(168,118,81,0.34)] flex items-center justify-center gap-3 text-[14.5px] font-bold transition-all active:scale-[0.985] disabled:opacity-60"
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
          </div>
        </div>

        {/* Termos de uso e Privacidade */}
        <p className="pt-6 text-center text-[11px] leading-relaxed text-[#6E5C50]">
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
