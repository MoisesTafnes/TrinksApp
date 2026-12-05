import { useEffect, useRef, useState } from 'react';

const SPLASH_SESSION_KEY = 'gendlez_intro_played_v3';

interface SplashVideoProps {
  onFinished?: () => void;
}

/**
 * Abertura animada nativa da Gendlez em tela cheia sem controles de player,
 * tentando reproduzir com áudio e respeitando políticas de autoplay do navegador.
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
    let removeUnlockListener: (() => void) | undefined;

    if (video) {
      const tryPlayWithSound = async () => {
        try {
          video.defaultMuted = false;
          video.muted = false;
          video.volume = 1;
          await video.play();
        } catch {
          // Navegador bloqueou autoplay com som: inicia no mudo e libera áudio no 1º toque
          try {
            video.defaultMuted = true;
            video.muted = true;
            await video.play();
            const unlockAudio = () => {
              if (videoRef.current) {
                videoRef.current.muted = false;
                videoRef.current.volume = 1;
              }
            };
            window.addEventListener('pointerdown', unlockAudio, { once: true });
            removeUnlockListener = () => window.removeEventListener('pointerdown', unlockAudio);
          } catch {
            setTimeout(dismiss, 1400);
          }
        }
      };

      tryPlayWithSound();
    }

    const safetyTimer = setTimeout(dismiss, 9000);
    return () => {
      clearTimeout(safetyTimer);
      removeUnlockListener?.();
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#FAF4EC] overflow-hidden select-none transition-opacity duration-350 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        src="/gendlez-intro.mp4"
        autoPlay
        playsInline
        controls={false}
        disablePictureInPicture
        disableRemotePlayback
        preload="auto"
        onEnded={dismiss}
        onError={dismiss}
        className="splash-native-video w-full max-w-[440px] max-h-[100dvh] h-auto object-contain pointer-events-none select-none"
      />
    </div>
  );
}
