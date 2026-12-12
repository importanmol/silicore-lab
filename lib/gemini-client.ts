import { getKey, redactSecrets } from './key-store';
import { GEMINI_TTS_MODELS, type GeminiVoiceName } from './lab-settings';

export type GeminiErrorCode =
  | 'no_key'
  | 'invalid_key'
  | 'quota'
  | 'rate_limited'
  | 'blocked'
  | 'model_unavailable'
  | 'network'
  | 'timeout';

const FRIENDLY_ERROR_MESSAGES: Record<GeminiErrorCode, string> = {
  no_key: 'No Gemini API key is set. Add your own key in Settings to use AI features.',
  invalid_key: 'Your Gemini API key was rejected by Google. Check or replace it in Settings.',
  quota: 'Your Gemini API key has exceeded its quota or billing limit.',
  rate_limited: 'Gemini rate limit reached (too many requests). Please wait a moment and try again.',
  blocked: 'The request was blocked by safety filters or API restrictions.',
  model_unavailable: 'The selected Gemini model is unavailable for this key or region.',
  network: 'Could not reach Google Gemini API. Check your internet connection or browser blockers.',
  timeout: 'Gemini took longer than 30 seconds to respond. Please try again.',
};

export class GeminiClientError extends Error {
  readonly code: GeminiErrorCode;
  readonly status?: number;

  constructor(code: GeminiErrorCode, detail?: string, status?: number) {
    const base = FRIENDLY_ERROR_MESSAGES[code];
    const safeDetail = detail ? redactSecrets(detail) : '';
    super(safeDetail ? `${base} (${safeDetail})` : base);
    this.name = 'GeminiClientError';
    this.code = code;
    this.status = status;
  }
}

export interface GeminiContentPart {
  text?: string;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
}

export interface GeminiContentTurn {
  role?: 'user' | 'model';
  parts: GeminiContentPart[];
}

export interface AskGeminiOptions {
  model: string;
  contents: string | GeminiContentTurn[];
  systemInstruction?: string;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown>;
  thinkingBudget?: number;
  apiKeyOverride?: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}

export interface AskGeminiResult {
  text: string;
  model: string;
}

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_TIMEOUT_MS = 30_000;

export function mapHttpErrorToGeminiError(
  status: number,
  rawBody: string
): GeminiClientError {
  const lower = rawBody.toLowerCase();

  let apiMsg = '';
  try {
    const parsed = JSON.parse(rawBody) as { error?: { message?: string; status?: string } };
    if (parsed?.error?.message) {
      apiMsg = redactSecrets(parsed.error.message);
    }
  } catch {
    // ignore non-json
  }

  if (
    status === 401 ||
    (status === 400 && (lower.includes('api key not valid') || lower.includes('api_key_invalid'))) ||
    (status === 403 && lower.includes('api key'))
  ) {
    return new GeminiClientError('invalid_key', apiMsg, status);
  }

  if (status === 403) {
    return new GeminiClientError('blocked', apiMsg, status);
  }

  if (status === 404 || (status === 400 && lower.includes('model'))) {
    return new GeminiClientError('model_unavailable', apiMsg, status);
  }

  if (status === 429) {
    if (lower.includes('quota') || lower.includes('billing') || lower.includes('resource_exhausted')) {
      return new GeminiClientError('quota', apiMsg, status);
    }
    return new GeminiClientError('rate_limited', apiMsg, status);
  }

  if (status >= 500) {
    return new GeminiClientError('model_unavailable', apiMsg || `HTTP ${status}`, status);
  }

  return new GeminiClientError('blocked', apiMsg || `HTTP ${status}`, status);
}

export async function askGemini(options: AskGeminiOptions): Promise<AskGeminiResult> {
  const apiKey = (options.apiKeyOverride ?? getKey() ?? '').trim();
  if (!apiKey) {
    throw new GeminiClientError('no_key');
  }

  const fetcher = options.fetcher ?? globalThis.fetch;
  if (!fetcher) {
    throw new GeminiClientError('network', 'Fetch API is unavailable');
  }

  const contentsPayload: GeminiContentTurn[] =
    typeof options.contents === 'string'
      ? [{ role: 'user', parts: [{ text: options.contents }] }]
      : options.contents;

  const body: Record<string, unknown> = {
    contents: contentsPayload,
  };

  if (options.systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: options.systemInstruction }],
    };
  }

  const generationConfig: Record<string, unknown> = {};
  if (options.jsonMode) {
    generationConfig.responseMimeType = 'application/json';
  }
  if (options.responseSchema) {
    generationConfig.responseSchema = options.responseSchema;
  }
  if (typeof options.thinkingBudget === 'number') {
    generationConfig.thinkingConfig = { thinkingBudget: options.thinkingBudget };
  }
  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(options.model)}:generateContent`;

  try {
    const res = await fetcher(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawText = await res.text();
    if (!res.ok) {
      throw mapHttpErrorToGeminiError(res.status, rawText);
    }

    let data: {
      candidates?: Array<{
        finishReason?: string;
        content?: { parts?: Array<{ text?: string }> };
      }>;
      promptFeedback?: { blockReason?: string };
    };
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new GeminiClientError('model_unavailable', 'Invalid JSON from Gemini');
    }

    if (data?.promptFeedback?.blockReason) {
      throw new GeminiClientError('blocked', data.promptFeedback.blockReason);
    }

    const candidate = data?.candidates?.[0];
    if (candidate?.finishReason === 'SAFETY' || candidate?.finishReason === 'RECITATION') {
      throw new GeminiClientError('blocked', `Stopped: ${candidate.finishReason}`);
    }

    const text = (candidate?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!text) {
      throw new GeminiClientError('model_unavailable', 'Empty response from model');
    }

    return { text, model: options.model };
  } catch (err) {
    if (err instanceof GeminiClientError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new GeminiClientError('timeout');
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new GeminiClientError('timeout');
    }
    const msg = err instanceof Error ? redactSecrets(err.message) : '';
    throw new GeminiClientError('network', msg);
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export interface AskGeminiTTSResult {
  audioBase64: string;
  mimeType: string;
  model: string;
}

export async function askGeminiTTS(options: {
  text: string;
  voiceName?: GeminiVoiceName;
  apiKeyOverride?: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}): Promise<AskGeminiTTSResult> {
  const apiKey = (options.apiKeyOverride ?? getKey() ?? '').trim();
  if (!apiKey) {
    throw new GeminiClientError('no_key');
  }

  const fetcher = options.fetcher ?? globalThis.fetch;
  if (!fetcher) {
    throw new GeminiClientError('network', 'Fetch API is unavailable');
  }

  const voiceName = options.voiceName ?? 'Kore';
  let lastError: GeminiClientError | null = null;

  for (const model of GEMINI_TTS_MODELS) {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`;

    try {
      const res = await fetcher(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: options.text,
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        signal: controller.signal,
      });

      const rawText = await res.text();
      if (!res.ok) {
        lastError = mapHttpErrorToGeminiError(res.status, rawText);
        if (lastError.code === 'invalid_key') throw lastError;
        continue;
      }

      const data = JSON.parse(rawText) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { data?: string; mimeType?: string };
            }>;
          };
        }>;
      };

      const part = data?.candidates?.[0]?.content?.parts?.[0];
      const audioBase64 = part?.inlineData?.data;
      const mimeType = part?.inlineData?.mimeType || 'audio/wav';
      if (audioBase64) {
        return { audioBase64, mimeType, model };
      }
      lastError = new GeminiClientError('model_unavailable', 'No audio returned');
    } catch (err) {
      if (err instanceof GeminiClientError) {
        lastError = err;
        if (err.code === 'invalid_key') throw err;
      } else if (err instanceof Error && err.name === 'AbortError') {
        lastError = new GeminiClientError('timeout');
      } else {
        lastError = new GeminiClientError(
          'network',
          err instanceof Error ? redactSecrets(err.message) : ''
        );
      }
    } finally {
      globalThis.clearTimeout(timer);
    }
  }

  throw lastError ?? new GeminiClientError('model_unavailable', 'Gemini TTS unavailable');
}
