'use client';

import React from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import {
  applyWaitingServiceWorkerUpdate,
  dismissPwaPromptFor14Days,
  triggerPwaInstall,
  usePwaState,
} from '@/lib/pwa-install';

interface PwaManagerProps {
  hasBuiltSomething?: boolean;
}

export default function PwaManager({ hasBuiltSomething = false }: PwaManagerProps) {
  const pwa = usePwaState();

  const showInstallBanner =
    hasBuiltSomething &&
    !pwa.isStandalone &&
    !pwa.dismissedRecently &&
    (pwa.canInstall || pwa.isIosSafari);

  return (
    <>
      {pwa.updateWaiting && (
        <div
          role="status"
          className="fixed bottom-20 right-3 z-50 flex items-center gap-3 rounded-xl border border-[#f97316]/60 bg-[#12161d] px-3.5 py-2.5 text-xs text-white shadow-2xl"
        >
          <span>New version ready</span>
          <button
            type="button"
            onClick={applyWaitingServiceWorkerUpdate}
            className="inline-flex items-center gap-1 rounded-lg bg-[#f97316] px-2.5 py-1 font-semibold text-[#140a04] hover:bg-[#fb923c]"
          >
            <RefreshCw className="h-3 w-3" /> Update
          </button>
        </div>
      )}

      {showInstallBanner && (
        <div
          role="region"
          aria-label="Install Silicore Lab"
          className="fixed left-3 bottom-20 z-40 flex max-w-[320px] items-start gap-2.5 rounded-xl border border-[#2c3442] bg-[#12161d] p-3 text-xs text-slate-200 shadow-2xl"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="font-semibold text-white">Install Silicore Lab</div>
            {pwa.isIosSafari ? (
              <p className="text-[11px] leading-relaxed text-slate-300">
                Tap{' '}
                <span className="inline-flex items-center gap-0.5 rounded bg-[#1b222d] px-1.5 py-0.5 font-medium text-white">
                  <svg
                    className="h-3 w-3"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M12 3v12M8 7l4-4 4 4M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" />
                  </svg>
                  Share
                </span>{' '}
                then <strong>Add to Home Screen</strong> to use offline.
              </p>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">
                  Save to home screen for instant offline access.
                </span>
                <button
                  type="button"
                  onClick={() => void triggerPwaInstall()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#f97316] px-2.5 py-1 text-[11px] font-semibold text-[#140a04] hover:bg-[#fb923c]"
                >
                  <Download className="h-3 w-3" /> Install app
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={dismissPwaPromptFor14Days}
            aria-label="Dismiss install prompt"
            className="rounded p-1 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
