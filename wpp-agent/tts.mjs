import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

/**
 * Normaliza textos de WhatsApp (remove URLs longas, asteriscos e emojis)
 * para que a síntese de voz soe natural como no GestVez.
 */
export function cleanTextForSpeech(rawText) {
  return String(rawText || '')
    .replace(/https?:\/\/\S+/gi, 'no link enviado na mensagem')
    .replace(/[*_`~]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function streamToBuffer(readable) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    readable.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    readable.on('end', () => resolve(Buffer.concat(chunks)));
    readable.on('error', reject);
  });
}

async function googleTtsFallback(text) {
  const clean = cleanTextForSpeech(text).slice(0, 190);
  if (!clean) return null;
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=pt-BR&client=tw-ob&q=${encodeURIComponent(clean)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) return null;
  const arr = await res.arrayBuffer();
  const buffer = Buffer.from(arr);
  return {
    buffer,
    mimeType: 'audio/mpeg',
    base64DataUrl: `data:audio/mpeg;base64,${buffer.toString('base64')}`,
  };
}

/**
 * Gera áudio MP3 com a mesma assinatura de voz feminina PT-BR do GestVez
 * (TvMonitor.tsx: Maria / Francisca, pt-BR, rate ~1.2x, pitch ~1.1).
 */
export async function synthesizeGestVezVoice(rawText, voiceName = 'pt-BR-FranciscaNeural') {
  const spoken = cleanTextForSpeech(rawText);
  if (!spoken) return null;

  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(spoken, {
      rate: '+18%',
      pitch: '+5Hz',
    });
    const buffer = await streamToBuffer(audioStream);
    if (buffer.length > 0) {
      return {
        buffer,
        mimeType: 'audio/mpeg',
        base64DataUrl: `data:audio/mpeg;base64,${buffer.toString('base64')}`,
      };
    }
  } catch {
    // Fallback automático caso Edge TTS esteja temporariamente indisponível
  }

  try {
    return await googleTtsFallback(spoken);
  } catch {
    return null;
  }
}
