'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Cpu, Download, RefreshCw, Settings, WifiOff, Play, Zap } from 'lucide-react';
import { detectSlowConnection, loadLabSettings } from '@/lib/lab-settings';
import {
  applyWaitingServiceWorkerUpdate,
  triggerPwaInstall,
  usePwaState,
} from '@/lib/pwa-install';

const DigitalLabApp = dynamic(() => import('./DigitalLabApp'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[100dvh] w-screen flex-col items-center justify-center gap-3 bg-[#0a0d12] text-slate-200">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#f97316] border-t-transparent" />
      <p className="text-xs font-medium text-slate-300">Loading 3D Digital Electronics Lab…</p>
    </div>
  ),
});

export default function LabShellGate() {
  const [labStarted, setLabStarted] = useState(false);
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const pwa = usePwaState();

  useEffect(() => {
    const settings = loadLabSettings();
    const slow = detectSlowConnection();
    setLowBandwidth(settings.lowBandwidthMode || slow);
    setIsOffline(!navigator.onLine);

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (labStarted) {
    return <DigitalLabApp />;
  }

  return (
    <div className="flex h-[100dvh] w-screen flex-col items-center justify-center bg-[#0a0d12] px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-[#eceff4]">
      <div className="w-full max-w-md rounded-2xl border border-[#232a35] bg-[#12161d] p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f97316] text-[#140a04]">
              <Cpu className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-wider text-white">
                Silicore Lab
              </h1>
              <p className="text-xs text-slate-400">
                3D Vinytics DL-ADTKP Digital Electronics Trainer
              </p>
            </div>
          </div>
          {pwa.offlineReady && (
            <span className="rounded-full border border-emerald-700/50 bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              Available offline
            </span>
          )}
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          Interactive 3D breadboard, TTL 74xx ICs, live Boolean truth table, local IndexedDB saves,
          and Bring-Your-Own-Key Gemini AI tutor.
        </p>

        {isOffline && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-700/50 bg-amber-950/35 px-3 py-2 text-xs text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>You are offline. Manual lab, truth table, and saved circuits still work.</span>
          </div>
        )}

        {lowBandwidth && (
          <div className="flex items-start gap-2 rounded-lg border border-sky-700/50 bg-sky-950/35 px-3 py-2 text-xs text-sky-200">
            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            <span>
              Low-bandwidth mode active. Clicking Start Lab downloads the 3D workbench (~450 KB
              brotli / ~1.0 MB gzip).
            </span>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setLabStarted(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f97316] px-4 py-3 text-sm font-semibold text-[#140a04] transition-colors hover:bg-[#fb923c]"
          >
            <Play className="h-4 w-4 fill-current" />
            Start Lab
          </button>

          <div className="flex items-center gap-2">
            <Link
              href="/settings"
              prefetch={false}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2a323f] bg-[#161b24] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316] hover:text-white"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings &amp; API Key
            </Link>

            {pwa.canInstall && !pwa.isStandalone && (
              <button
                type="button"
                onClick={() => void triggerPwaInstall()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2a323f] bg-[#161b24] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316] hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Install app
              </button>
            )}
          </div>
        </div>

        {pwa.updateWaiting && (
          <div className="flex items-center justify-between rounded-lg border border-[#f97316]/50 bg-[#1c1714] px-3 py-2 text-xs text-amber-200">
            <span>New version ready</span>
            <button
              type="button"
              onClick={applyWaitingServiceWorkerUpdate}
              className="inline-flex items-center gap-1 font-semibold text-[#fb923c] hover:underline"
            >
              <RefreshCw className="h-3 w-3" /> Update
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
