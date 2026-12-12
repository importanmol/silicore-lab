'use client';

import { useSyncExternalStore } from 'react';
import { loadSettingValue, removeSettingValue, saveSettingValue } from './lab-db';

export type KeyStorageMode = 'remembered' | 'tab' | 'none';

export interface StoredKeyInfo {
  key: string | null;
  masked: string | null;
  mode: KeyStorageMode;
}

const KEY_STORAGE_ID = 'silicore-gemini-key-v1';
const IDB_KEY_ID = 'gemini-api-key';

let memoryKey: string | null = null;
let memoryMode: KeyStorageMode = 'none';
let hydratedFromIdb = false;

const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function maskKey(key: string | null | undefined): string | null {
  if (!key) return null;
  const trimmed = key.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

export function redactSecrets(input: string): string {
  if (!input) return input;
  let output = input.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]');
  const current = getKey();
  if (current && current.length >= 6) {
    output = output.split(current).join('[REDACTED_KEY]');
  }
  return output;
}

function readFromSession(): string | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const val = window.sessionStorage.getItem(KEY_STORAGE_ID);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function readFromLocal(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const val = window.localStorage.getItem(KEY_STORAGE_ID);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function resolveCurrentSync(): { key: string | null; mode: KeyStorageMode } {
  const sessionVal = readFromSession();
  if (sessionVal) {
    return { key: sessionVal, mode: 'tab' };
  }
  const localVal = readFromLocal();
  if (localVal) {
    return { key: localVal, mode: 'remembered' };
  }
  if (memoryKey) {
    return { key: memoryKey, mode: memoryMode };
  }
  return { key: null, mode: 'none' };
}

let cachedSnapshot: StoredKeyInfo = { key: null, masked: null, mode: 'none' };

function getSnapshot(): StoredKeyInfo {
  const resolved = resolveCurrentSync();
  if (
    cachedSnapshot.key !== resolved.key ||
    cachedSnapshot.mode !== resolved.mode
  ) {
    cachedSnapshot = {
      key: resolved.key,
      masked: maskKey(resolved.key),
      mode: resolved.mode,
    };
  }
  return cachedSnapshot;
}

const SERVER_SNAPSHOT: StoredKeyInfo = { key: null, masked: null, mode: 'none' };

function getServerSnapshot(): StoredKeyInfo {
  return SERVER_SNAPSHOT;
}

export function getKey(): string | null {
  return getSnapshot().key;
}

export function getKeyInfo(): StoredKeyInfo {
  return getSnapshot();
}

export async function hydrateKeyFromIdb(): Promise<void> {
  if (hydratedFromIdb) return;
  hydratedFromIdb = true;
  try {
    const existing = resolveCurrentSync();
    if (existing.key) return;
    const idbVal = await loadSettingValue<string>(IDB_KEY_ID);
    if (typeof idbVal === 'string' && idbVal.trim()) {
      const clean = idbVal.trim();
      memoryKey = clean;
      memoryMode = 'remembered';
      try {
        window.localStorage?.setItem(KEY_STORAGE_ID, clean);
      } catch {
        // ignore
      }
      notifyListeners();
    }
  } catch {
    // ignore storage errors
  }
}

export async function saveKey(rawKey: string, rememberOnDevice: boolean): Promise<StoredKeyInfo> {
  const clean = rawKey.trim();
  if (!clean) {
    await removeKey();
    return getSnapshot();
  }

  memoryKey = clean;
  memoryMode = rememberOnDevice ? 'remembered' : 'tab';

  if (rememberOnDevice) {
    try {
      window.sessionStorage?.removeItem(KEY_STORAGE_ID);
    } catch {
      // ignore
    }
    try {
      window.localStorage?.setItem(KEY_STORAGE_ID, clean);
    } catch {
      // ignore blocked localStorage; IDB or memory will hold it
    }
    try {
      await saveSettingValue(IDB_KEY_ID, clean);
    } catch {
      // ignore blocked IDB
    }
  } else {
    try {
      window.localStorage?.removeItem(KEY_STORAGE_ID);
    } catch {
      // ignore
    }
    try {
      await removeSettingValue(IDB_KEY_ID);
    } catch {
      // ignore
    }
    try {
      window.sessionStorage?.setItem(KEY_STORAGE_ID, clean);
    } catch {
      // ignore blocked sessionStorage; memory fallback holds it
    }
  }

  notifyListeners();
  return getSnapshot();
}

export async function removeKey(): Promise<void> {
  memoryKey = null;
  memoryMode = 'none';

  try {
    window.sessionStorage?.removeItem(KEY_STORAGE_ID);
  } catch {
    // ignore
  }
  try {
    window.localStorage?.removeItem(KEY_STORAGE_ID);
  } catch {
    // ignore
  }
  try {
    await removeSettingValue(IDB_KEY_ID);
  } catch {
    // ignore
  }

  notifyListeners();
}

export function subscribeKeyStore(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== 'undefined' && !hydratedFromIdb) {
    void hydrateKeyFromIdb();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function useStoredKey(): StoredKeyInfo {
  return useSyncExternalStore(subscribeKeyStore, getSnapshot, getServerSnapshot);
}

export function resetKeyStoreForTests(): void {
  memoryKey = null;
  memoryMode = 'none';
  hydratedFromIdb = false;
  cachedSnapshot = { key: null, masked: null, mode: 'none' };
  listeners.clear();
}
