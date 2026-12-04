/**
 * Voz idêntica à do projeto GestVez (TvMonitor.tsx):
 * pt-BR feminina (Maria / Francisca / Luciana / Vitória / Fernanda / Google português do Brasil),
 * rate: 1.2, pitch: 1.1.
 */

export function cleanTextForVoice(rawText: string): string {
  return String(rawText || '')
    .replace(/https?:\/\/\S+/gi, 'no link enviado')
    .replace(/[*_`~]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getGestVezVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const ptVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));
  const female =
    ptVoices.find((v) =>
      /Maria|Francisca|Luciana|Vitoria|Vitória|Fernanda|Google português do Brasil/i.test(v.name)
    ) || ptVoices[0];
  return female || null;
}

export function speakGestVez(
  text: string,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onError?.();
    return false;
  }

  const spoken = cleanTextForVoice(text);
  if (!spoken) return false;

  const triggerSpeak = () => {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.2;
    utterance.pitch = 1.1;

    const voice = getGestVezVoice();
    if (voice) utterance.voice = voice;

    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onend = () => callbacks?.onEnd?.();
    utterance.onerror = () => callbacks?.onError?.();

    window.speechSynthesis.speak(utterance);
  };

  if (window.speechSynthesis.getVoices().length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.onvoiceschanged = null;
      triggerSpeak();
    };
  }
  triggerSpeak();
  return true;
}

export function stopGestVezVoice(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
