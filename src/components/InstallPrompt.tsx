import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Download, Share, Smartphone } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'wb_install_prompt_dismissed_session';

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isSamsungInternet(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /SamsungBrowser/i.test(navigator.userAgent);
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isStandalonePwa());

  useEffect(() => {
    if (isStandalonePwa()) setIsInstalled(true);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptNativeInstall = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstalled,
    canNativePrompt: Boolean(deferredPrompt),
    isIos: isIosDevice(),
    isSamsung: isSamsungInternet(),
    promptNativeInstall,
  };
}

interface AutoInstallModalProps {
  clinicName: string;
  forceOpen?: boolean;
  onCloseForce?: () => void;
}

export function AutoInstallModal({ clinicName, forceOpen = false, onCloseForce }: AutoInstallModalProps) {
  const { isInstalled, canNativePrompt, isIos, isSamsung, promptNativeInstall } = usePwaInstall();
  const [open, setOpen] = useState<boolean>(() => {
    if (isStandalonePwa()) return false;
    try {
      return sessionStorage.getItem(DISMISS_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'
  );

  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  useEffect(() => {
    if (isInstalled) setOpen(false);
  }, [isInstalled]);

  if (!open || (isInstalled && !forceOpen)) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
    setOpen(false);
    onCloseForce?.();
  };

  const handleInstall = async () => {
    if (canNativePrompt) {
      const ok = await promptNativeInstall();
      if (ok) dismiss();
    }
  };

  const handleRequestNotif = async () => {
    if (!('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
      if (res === 'granted') {
        new Notification(clinicName, { body: 'Notificações ativadas!', icon: '/icon-192.png' });
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="ntwm-modal-dark flex flex-col gap-3.5">
        <div className="flex flex-col items-center text-center gap-3 pt-1">
          <div
            className="flex items-center justify-center shadow-2xl"
            style={{
              width: 72,
              height: 72,
              borderRadius: 20,
              background: 'rgba(255,255,255,0.09)',
              border: '1px solid rgba(255,255,255,0.2)',
            }}
          >
            <img src="/icon-192.png" alt={clinicName} className="h-12 w-12 rounded-xl object-contain" />
          </div>
          <h3 className="text-lg font-bold text-white leading-tight">Instale o {clinicName.split('—')[0].trim()}</h3>
          <p className="text-[13px] text-white/80 leading-relaxed max-w-[295px]">
            Instale o app na tela inicial para login automático com o Google, confirmações e lembretes de agenda.
          </p>
        </div>

        {canNativePrompt ? (
          <button
            type="button"
            onClick={handleInstall}
            className="brand-btn w-full rounded-2xl py-3 text-sm font-bold flex items-center justify-center gap-2 shadow-lg"
          >
            <Download className="h-4 w-4" />
            Instalar aplicativo
          </button>
        ) : isIos ? (
          <div className="rounded-2xl border border-white/20 bg-white/10 p-3.5 text-xs text-white/90 leading-relaxed">
            <div className="font-bold text-white mb-1.5 flex items-center gap-1.5">
              <Share className="h-3.5 w-3.5" />
              Instalar no iPhone / iPad (Safari)
            </div>
            1. Toque no ícone <strong>Compartilhar (↑)</strong> na barra do Safari.
            <br />
            2. Selecione <strong>Adicionar à Tela de Início</strong>.
            <br />
            3. Toque em <strong>Adicionar</strong>.
          </div>
        ) : isSamsung ? (
          <div className="rounded-2xl border border-white/20 bg-white/10 p-3.5 text-xs text-white/90 leading-relaxed">
            <div className="font-bold text-white mb-1.5 flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" />
              Instalar no Samsung Internet
            </div>
            1. Toque no ícone de download <strong>(↓)</strong> na barra ou no menu <strong>(≡)</strong>.
            <br />
            2. Escolha <strong>Adicionar página a</strong> → <strong>Tela inicial</strong>.
          </div>
        ) : (
          <div className="rounded-2xl border border-white/20 bg-white/10 p-3.5 text-xs text-white/90 leading-relaxed">
            <div className="font-bold text-white mb-1.5 flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" />
              Instalar no Chrome / Navegador
            </div>
            1. Toque nos <strong>3 pontinhos (⋮)</strong> ou no ícone de instalação na barra de endereço.
            <br />
            2. Selecione <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
          </div>
        )}

        {notifPerm === 'default' && (
          <button
            type="button"
            onClick={handleRequestNotif}
            className="w-full rounded-2xl border border-white/25 bg-white/10 py-2.5 text-xs font-semibold text-white flex items-center justify-center gap-2 hover:bg-white/15"
          >
            <Bell className="h-3.5 w-3.5" />
            Permitir notificações
          </button>
        )}

        <button
          type="button"
          onClick={dismiss}
          className="w-full rounded-2xl border border-white/20 py-2.5 text-xs font-semibold text-white/85 hover:bg-white/10"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}

export function InstallBanner({
  clinicName,
  onOpenModal,
}: {
  clinicName: string;
  onOpenModal: () => void;
}) {
  const { isInstalled, canNativePrompt, isIos, isSamsung, promptNativeInstall } = usePwaInstall();

  if (isInstalled) return null;

  const shortName = clinicName.split('—')[0].trim();

  if (canNativePrompt) {
    return (
      <div className="install-banner">
        <span>
          📲 Instale o <strong>{shortName}</strong> no seu celular
        </span>
        <button
          type="button"
          onClick={() => promptNativeInstall()}
          className="brand-btn shrink-0 rounded-full px-3 py-1 text-[11px] font-bold"
        >
          Instalar
        </button>
      </div>
    );
  }

  return (
    <div className="install-banner">
      <span className="leading-snug">
        {isIos
          ? '🍏 No Safari (iPhone): toque em Compartilhar (↑) e Adicionar à Tela de Início.'
          : isSamsung
            ? '📲 No Samsung Browser: toque em (↓) ou Menu ≡ → Tela inicial.'
            : `📲 Instale o ${shortName} direto pela barra do navegador.`}
      </span>
      <button
        type="button"
        onClick={onOpenModal}
        className="brand-btn shrink-0 rounded-full px-3 py-1 text-[11px] font-bold"
      >
        Como instalar
      </button>
    </div>
  );
}

export function InstallHeaderButton({ onClick }: { onClick: () => void }) {
  const { isInstalled } = usePwaInstall();

  if (isInstalled) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold text-white">
        <CheckCircle2 className="h-3 w-3" />
        App
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/30"
      title="Instalar App"
    >
      <Download className="h-3 w-3" />
      Instalar
    </button>
  );
}
