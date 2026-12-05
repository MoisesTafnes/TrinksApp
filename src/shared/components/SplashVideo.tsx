import { useEffect, useRef, useState } from 'react';

const SPLASH_SESSION_KEY = 'gendlez_intro_played_v1';

interface SplashVideoProps {
  onFinished?: () => void;
}

/**
 * Exibe o vídeo institucional de abertura da Gendlez uma vez por sessão,
 * com botão "Pular" e timeout de segurança caso o navegador bloqueie autoplay.
 */
export function SplashVideo({ onFinished }: SplashVideoProps) {
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [fading, setFading] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const dismiss = () => {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setFading(true);
    setTimeout(() => {
      setVisible(false);
      onFinished?.();
    }, 350);
  };

  useEffect(() => {
    if (!visible) return;
    const video = videoRef.current;
    if (video) {
      video.play().catch(() => {
        // Fallback se autoplay for bloqueado no dispositivo
        setTimeout(dismiss, 1400);
      });
    }
    const safetyTimer = setTimeout(dismiss, 7500);
    return () => clearTimeout(safetyTimer);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#FAF4EC] transition-opacity duration-350 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        src="/gendlez-intro.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={dismiss}
        onError={dismiss}
        className="h-full w-full max-w-[440px] object-contain"
      />

      <button
        type="button"
        onClick={dismiss}
        className="absolute bottom-8 right-6 rounded-full bg-[#2E1428]/75 backdrop-blur-md border border-white/25 px-4 py-2 text-xs font-bold text-white shadow-lg hover:bg-[#2E1428] transition"
      >
        Pular
      </button>
    </div>
  );
}
