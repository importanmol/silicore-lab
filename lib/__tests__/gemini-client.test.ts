import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askGemini, GeminiClientError } from '../gemini-client';
import { resetKeyStoreForTests } from '../key-store';

describe('gemini-client askGemini', () => {
  beforeEach(() => {
    resetKeyStoreForTests();
    vi.stubGlobal('window', undefined);
  });

  it('throws no_key when no API key is present', async () => {
    await expect(
      askGemini({
        model: 'gemini-2.5-flash',
        contents: 'Hello',
      })
    ).rejects.toMatchObject({
      name: 'GeminiClientError',
      code: 'no_key',
    });
  });

  it('sends key in x-goog-api-key header and never in the URL', async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(url).toBe(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
      );
      expect(url).not.toContain('AIza');
      const headers = init?.headers as Record<string, string>;
      expect(headers['x-goog-api-key']).toBe('AIzaSyTestHeaderKey123456');
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'OK' }] } }],
        }),
        { status: 200 }
      );
    });

    const res = await askGemini({
      model: 'gemini-2.5-flash',
      contents: 'Reply OK',
      apiKeyOverride: 'AIzaSyTestHeaderKey123456',
      fetcher,
    });
    expect(res.text).toBe('OK');
  });

  it('maps 401 / invalid key and redacts any leaked key in error body', async () => {
    const fetcher = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          error: {
            message: 'API key not valid: AIzaSyLeakedSecretKey9999999',
          },
        }),
        { status: 400 }
      );
    });

    try {
      await askGemini({
        model: 'gemini-2.5-flash',
        contents: 'Hi',
        apiKeyOverride: 'AIzaSyLeakedSecretKey9999999',
        fetcher,
      });
      expect.fail('Expected error');
    } catch (err) {
      expect(err).toBeInstanceOf(GeminiClientError);
      const ge = err as GeminiClientError;
      expect(ge.code).toBe('invalid_key');
      expect(ge.message).not.toContain('AIzaSyLeakedSecretKey9999999');
    }
  });

  it('maps 429 to rate_limited or quota', async () => {
    const rateFetcher = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { message: 'Too many requests' } }), {
        status: 429,
      });
    });
    await expect(
      askGemini({
        model: 'gemini-2.5-flash',
        contents: 'Hi',
        apiKeyOverride: 'AIzaSyDummy1234567890',
        fetcher: rateFetcher,
      })
    ).rejects.toMatchObject({ code: 'rate_limited' });

    const quotaFetcher = vi.fn(async () => {
      return new Response(
        JSON.stringify({ error: { message: 'RESOURCE_EXHAUSTED: Quota exceeded' } }),
        { status: 429 }
      );
    });
    await expect(
      askGemini({
        model: 'gemini-2.5-flash',
        contents: 'Hi',
        apiKeyOverride: 'AIzaSyDummy1234567890',
        fetcher: quotaFetcher,
      })
    ).rejects.toMatchObject({ code: 'quota' });
  });

  it('maps safety block to blocked', async () => {
    const fetcher = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          promptFeedback: { blockReason: 'SAFETY' },
        }),
        { status: 200 }
      );
    });
    await expect(
      askGemini({
        model: 'gemini-2.5-flash',
        contents: 'Hi',
        apiKeyOverride: 'AIzaSyDummy1234567890',
        fetcher,
      })
    ).rejects.toMatchObject({ code: 'blocked' });
  });

  it('maps AbortError to timeout', async () => {
    const fetcher = vi.fn(async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    });
    await expect(
      askGemini({
        model: 'gemini-2.5-flash',
        contents: 'Hi',
        apiKeyOverride: 'AIzaSyDummy1234567890',
        fetcher,
      })
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it('maps network failure to network and redacts any key in exception message', async () => {
    const fetcher = vi.fn(async () => {
      throw new Error('Failed to fetch with AIzaSySecretNetworkKey12345');
    });
    try {
      await askGemini({
        model: 'gemini-2.5-flash',
        contents: 'Hi',
        apiKeyOverride: 'AIzaSySecretNetworkKey12345',
        fetcher,
      });
      expect.fail('Expected network error');
    } catch (err) {
      const ge = err as GeminiClientError;
      expect(ge.code).toBe('network');
      expect(ge.message).not.toContain('AIzaSySecretNetworkKey12345');
    }
  });
});
