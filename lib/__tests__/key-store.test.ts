import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getKey,
  getKeyInfo,
  maskKey,
  redactSecrets,
  removeKey,
  resetKeyStoreForTests,
  saveKey,
} from '../key-store';
import { resetDbForTests } from '../lab-db';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('key-store', () => {
  beforeEach(() => {
    resetKeyStoreForTests();
    resetDbForTests();
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage, sessionStorage });
  });

  it('masks keys leaving only last 4 characters', () => {
    expect(maskKey('AIzaSyTestKey9876')).toBe('••••9876');
    expect(maskKey('1234')).toBe('••••');
    expect(maskKey('')).toBeNull();
    expect(maskKey(null)).toBeNull();
  });

  it('stores remembered keys in localStorage and clears sessionStorage', async () => {
    const info = await saveKey('AIzaSyRemembered1234', true);
    expect(info.key).toBe('AIzaSyRemembered1234');
    expect(info.masked).toBe('••••1234');
    expect(info.mode).toBe('remembered');
    expect(getKey()).toBe('AIzaSyRemembered1234');
    expect(window.localStorage.getItem('silicore-gemini-key-v1')).toBe('AIzaSyRemembered1234');
    expect(window.sessionStorage.getItem('silicore-gemini-key-v1')).toBeNull();
  });

  it('stores tab-only keys in sessionStorage and clears localStorage', async () => {
    await saveKey('AIzaSyRemembered1234', true);
    const info = await saveKey('AIzaSyTabOnly5678', false);
    expect(info.key).toBe('AIzaSyTabOnly5678');
    expect(info.masked).toBe('••••5678');
    expect(info.mode).toBe('tab');
    expect(window.sessionStorage.getItem('silicore-gemini-key-v1')).toBe('AIzaSyTabOnly5678');
    expect(window.localStorage.getItem('silicore-gemini-key-v1')).toBeNull();
  });

  it('removes keys from all stores', async () => {
    await saveKey('AIzaSyRemoveMe9999', true);
    await removeKey();
    expect(getKey()).toBeNull();
    expect(getKeyInfo()).toEqual({ key: null, masked: null, mode: 'none' });
    expect(window.localStorage.getItem('silicore-gemini-key-v1')).toBeNull();
    expect(window.sessionStorage.getItem('silicore-gemini-key-v1')).toBeNull();
  });

  it('falls back to memory when browser storage throws SecurityError', async () => {
    const blockedStorage: Storage = {
      get length() {
        return 0;
      },
      clear: () => {
        throw new Error('SecurityError');
      },
      getItem: () => {
        throw new Error('SecurityError');
      },
      key: () => null,
      removeItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    vi.stubGlobal('window', {
      localStorage: blockedStorage,
      sessionStorage: blockedStorage,
    });

    const info = await saveKey('AIzaSyBlockedStorage4321', false);
    expect(info.key).toBe('AIzaSyBlockedStorage4321');
    expect(info.masked).toBe('••••4321');
    expect(getKey()).toBe('AIzaSyBlockedStorage4321');
    await removeKey();
    expect(getKey()).toBeNull();
  });

  it('redacts AIza keys and stored key from error strings', async () => {
    await saveKey('custom-secret-token-xyz', false);
    const redacted = redactSecrets(
      'Failed with AIzaSyAbcDef1234567890 and custom-secret-token-xyz'
    );
    expect(redacted).not.toContain('AIzaSyAbcDef1234567890');
    expect(redacted).not.toContain('custom-secret-token-xyz');
    expect(redacted).toContain('[REDACTED_KEY]');
  });
});
