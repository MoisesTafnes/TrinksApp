/**
 * Voz feminina PT-BR idêntica à do projeto GestVez (TvMonitor.tsx):
 * 1) Primeiro usa o endpoint /ai-api/tts do container `wb-ai-agent` (pt-BR-FranciscaNeural),
 *    garantindo Português do Brasil perfeito em qualquer navegador ou sistema operacional.
 * 2) Só usa window.speechSynthesis como fallback se houver voz PT-BR instalada no navegador.
 */

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;

export function cleanTextForVoice(rawText: string): string {
  return String(rawText || '')
    .replace(/https?:\/\/\S+/gi, 'no link enviado')
    .replace(/[*_`~#]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopGestVezVoice(): void {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithBrowserPtBr(
  spoken: string,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onError?.();
    return false;
  }

  const run = () => {
    const voices = window.speechSynthesis.getVoices();
    const ptVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));
    if (ptVoices.length === 0) {
      callbacks?.onError?.();
      return;
    }
    const female =
      ptVoices.find((v) =>
        /Maria|Francisca|Luciana|Vitoria|Vitória|Fernanda|Google português do Brasil/i.test(v.name)
      ) || ptVoices[0];

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.2;
    utterance.pitch = 1.1;
    utterance.voice = female;
    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onend = () => callbacks?.onEnd?.();
    utterance.onerror = () => callbacks?.onError?.();
    window.speechSynthesis.speak(utterance);
  };

  if (window.speechSynthesis.getVoices().length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.onvoiceschanged = null;
      run();
    };
  } else {
    run();
  }
  return true;
}

export async function speakGestVez(
  text: string,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): Promise<boolean> {
  const spoken = cleanTextForVoice(text);
  if (!spoken) return false;

  stopGestVezVoice();
  callbacks?.onStart?.();

  try {
    const res = await fetch('/ai-api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: spoken }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('audio')) {
      const blob = await res.blob();
      if (blob.size > 200) {
        const url = URL.createObjectURL(blob);
        activeAudioUrl = url;
        const audio = new Audio(url);
        activeAudio = audio;
        audio.onended = () => {
          stopGestVezVoice();
          callbacks?.onEnd?.();
        };
        audio.onerror = () => {
          stopGestVezVoice();
          speakWithBrowserPtBr(spoken, callbacks);
        };
        await audio.play();
        return true;
      }
    }
  } catch {
    // Fallback para voz PT-BR nativa do navegador
  }

  return speakWithBrowserPtBr(spoken, callbacks);
}
