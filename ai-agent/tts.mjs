import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

/**
 * Limpa markdown e URLs para leitura natural na voz feminina PT-BR do GestVez.
 */
export function cleanTextForSpeech(rawText) {
  return String(rawText || '')
    .replace(/https?:\/\/\S+/gi, 'no link enviado na mensagem')
    .replace(/[*_`~#]/g, '')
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

async function googleTranslatePtBrFallback(text) {
  const clean = cleanTextForSpeech(text);
  if (!clean) return null;

  // Quebra em blocos de até 180 caracteres respeitando pontuação/espaços
  const words = clean.split(' ');
  const chunks = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > 180) {
      if (current) chunks.push(current.trim());
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) chunks.push(current.trim());

  const buffers = [];
  for (const part of chunks.slice(0, 6)) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=pt-BR&client=tw-ob&q=${encodeURIComponent(part)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (res.ok) {
      buffers.push(Buffer.from(await res.arrayBuffer()));
    }
  }
  if (buffers.length === 0) return null;
  const buffer = Buffer.concat(buffers);
  return {
    buffer,
    mimeType: 'audio/mpeg',
    base64DataUrl: `data:audio/mpeg;base64,${buffer.toString('base64')}`,
  };
}

/**
 * Síntese oficial de voz em Português do Brasil idêntica à voz feminina do GestVez
 * (Francisca / Maria PT-BR, velocidade ~1.2x, pitch levemente elevado).
 */
export async function synthesizeGestVezVoice(rawText, voiceName = 'pt-BR-FranciscaNeural') {
  const spoken = cleanTextForSpeech(rawText);
  if (!spoken) return null;

  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(spoken, {
      rate: '+16%',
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
  } catch (err) {
    console.warn('[AI-TTS] Edge TTS falhou, usando fallback PT-BR:', err?.message || err);
  }

  try {
    return await googleTranslatePtBrFallback(spoken);
  } catch {
    return null;
  }
}
