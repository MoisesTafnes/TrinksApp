import { useEffect, useRef, useState } from 'react';

const SPLASH_SESSION_KEY = 'gendlez_intro_played_v2';

interface SplashVideoProps {
  onFinished?: () => void;
}

/**
 * Abertura animada nativa da Gendlez renderizada em tela cheia sem controles de player.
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
      video.defaultMuted = true;
      video.muted = true;
      video.play().catch(() => {
        setTimeout(dismiss, 1400);
      });
    }
    const safetyTimer = setTimeout(dismiss, 8000);
    return () => clearTimeout(safetyTimer);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#FAF4EC] overflow-hidden select-none pointer-events-none transition-opacity duration-350 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        src="/gendlez-intro.mp4"
        autoPlay
        muted
        playsInline
        controls={false}
        disablePictureInPicture
        disableRemotePlayback
        preload="auto"
        onEnded={dismiss}
        onError={dismiss}
        className="splash-native-video h-full w-full max-w-[440px] object-cover pointer-events-none select-none"
      />
    </div>
  );
}
