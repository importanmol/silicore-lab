'use client';

import { useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaState {
  canInstall: boolean;
  isStandalone: boolean;
  isIosSafari: boolean;
  dismissedRecently: boolean;
  updateWaiting: boolean;
  offlineReady: boolean;
}

const DISMISS_KEY = 'silicore-pwa-dismissed-until';
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let offlineReady = false;
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  for (const l of listeners) {
    try {
      l();
    } catch {
      // ignore
    }
  }
}

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    nav.standalone === true
  );
}

function checkIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isSafari;
}

function isDismissedRecently(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

export function dismissPwaPromptFor14Days(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now() + FOURTEEN_DAYS_MS));
  } catch {
    // ignore
  }
  notify();
}

export async function triggerPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const promptEvt = deferredPrompt;
  deferredPrompt = null;
  notify();
  try {
    await promptEvt.prompt();
    const choice = await promptEvt.userChoice;
    dismissPwaPromptFor14Days();
    if (choice.outcome === 'accepted') {
      void navigator.storage?.persist?.().catch(() => {});
    }
    return choice.outcome;
  } catch {
    return 'dismissed';
  }
}

export function applyWaitingServiceWorkerUpdate(): void {
  if (!waitingWorker) {
    window.location.reload();
    return;
  }
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

export function initPwaListeners(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    dismissPwaPromptFor14Days();
    void navigator.storage?.persist?.().catch(() => {});
    notify();
  });

  if ('serviceWorker' in navigator) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.active || navigator.serviceWorker.controller) {
          offlineReady = true;
          notify();
        }
        if (reg.waiting) {
          waitingWorker = reg.waiting;
          notify();
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = nw;
              notify();
            }
          });
        });

        // Check for SW updates every 4 hours while open
        window.setInterval(() => {
          void reg.update().catch(() => {});
        }, 4 * 60 * 60 * 1000);
      })
      .catch(() => {});
  }
}

const SERVER_SNAPSHOT: PwaState = {
  canInstall: false,
  isStandalone: false,
  isIosSafari: false,
  dismissedRecently: false,
  updateWaiting: false,
  offlineReady: false,
};

let cachedClientSnapshot: PwaState = SERVER_SNAPSHOT;

function getSnapshot(): PwaState {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  const next: PwaState = {
    canInstall: Boolean(deferredPrompt),
    isStandalone: checkStandalone(),
    isIosSafari: checkIosSafari(),
    dismissedRecently: isDismissedRecently(),
    updateWaiting: Boolean(waitingWorker),
    offlineReady,
  };
  if (
    cachedClientSnapshot.canInstall === next.canInstall &&
    cachedClientSnapshot.isStandalone === next.isStandalone &&
    cachedClientSnapshot.isIosSafari === next.isIosSafari &&
    cachedClientSnapshot.dismissedRecently === next.dismissedRecently &&
    cachedClientSnapshot.updateWaiting === next.updateWaiting &&
    cachedClientSnapshot.offlineReady === next.offlineReady
  ) {
    return cachedClientSnapshot;
  }
  cachedClientSnapshot = next;
  return next;
}

export function usePwaState(): PwaState {
  return useSyncExternalStore(
    (listener) => {
      initPwaListeners();
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot,
    () => SERVER_SNAPSHOT
  );
}
