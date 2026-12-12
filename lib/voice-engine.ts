export function splitIntoSentences(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  // Split on Hindi danda (।), period, exclamation, question mark, or newline
  const parts = cleaned
    .split(/(?<=[।.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [cleaned];
}

export function getAvailableSpeechVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

export function isHindiVoice(voice: SpeechSynthesisVoice): boolean {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  return lang.startsWith('hi') || lang.includes('-in') || name.includes('hindi');
}

export function hasHindiSpeechVoice(voices?: SpeechSynthesisVoice[]): boolean {
  const list = voices ?? getAvailableSpeechVoices();
  return list.some((v) => v.lang.toLowerCase().startsWith('hi') || v.name.toLowerCase().includes('hindi'));
}

export function pickHindiVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI?: string
): SpeechSynthesisVoice | null {
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  return (
    voices.find((v) => v.lang.toLowerCase() === 'hi-in') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
    voices.find((v) => v.lang.toLowerCase().includes('in')) ||
    null
  );
}

function wrapPcm16AsWav(pcmBytes: Uint8Array, sampleRate = 24000, channels = 1): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + pcmBytes.byteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.byteLength, true);

  new Uint8Array(buffer, 44).set(pcmBytes);
  return buffer;
}

export async function decodeBase64Audio(
  ctx: AudioContext,
  base64: string,
  mimeType: string
): Promise<AudioBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const lowerMime = (mimeType || '').toLowerCase();
  if (lowerMime.includes('l16') || lowerMime.includes('pcm')) {
    const rateMatch = /rate=(\d+)/i.exec(mimeType);
    const sampleRate = rateMatch ? Number.parseInt(rateMatch[1], 10) || 24000 : 24000;
    const wavBuf = wrapPcm16AsWav(bytes, sampleRate, 1);
    return ctx.decodeAudioData(wavBuf);
  }

  try {
    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    return await ctx.decodeAudioData(copy);
  } catch {
    // Fallback: treat as 24kHz 16-bit PCM if container header was omitted
    const wavBuf = wrapPcm16AsWav(bytes, 24000, 1);
    return ctx.decodeAudioData(wavBuf);
  }
}
