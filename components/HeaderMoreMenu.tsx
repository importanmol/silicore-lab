'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Download,
  Home,
  Mail,
  Maximize2,
  Minimize2,
  MoreVertical,
  Palette,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface HeaderMoreMenuProps {
  currentThemeShortLabel: string;
  onCycleTheme: () => void;
  sfxEnabled: boolean;
  onToggleSound: () => void;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  canInstallApp: boolean;
  onInstallApp: () => void;
}

export default function HeaderMoreMenu({
  currentThemeShortLabel,
  onCycleTheme,
  sfxEnabled,
  onToggleSound,
  fullscreenSupported,
  isFullscreen,
  onToggleFullscreen,
  canInstallApp,
  onInstallApp,
}: HeaderMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  // Focus first item when menu opens
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
      first?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  // Escape & Arrow-key navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = Array.from(
          menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
        );
        if (items.length === 0) return;
        e.preventDefault();
        const activeIdx = items.indexOf(document.activeElement as HTMLElement);
        const nextIdx =
          e.key === 'ArrowDown'
            ? (activeIdx + 1) % items.length
            : (activeIdx - 1 + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <div className="relative sm:hidden">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
          open
            ? 'border-[#f97316] bg-[#241b16] text-[#fb923c]'
            : 'border-[#28303d] bg-[#161b24] text-slate-200 hover:border-[#f97316] hover:text-white'
        }`}
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && (
        <>
          {/* Transparent backdrop catches taps so 3D canvas never receives them */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => closeMenu(true)}
            aria-hidden="true"
          />
          <div
            ref={menuRef}
            role="menu"
            aria-label="Lab options"
            className="absolute right-0 top-11 z-50 w-60 max-w-[calc(100vw-16px)] origin-top-right rounded-xl border border-[#2c3442] bg-[#12161d] p-1.5 text-[#e8edf5] shadow-2xl transition-all duration-150 ease-out motion-reduce:transition-none"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCycleTheme();
                closeMenu(true);
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1c222d] hover:text-white focus:bg-[#1c222d] focus:outline-none"
            >
              <span className="flex items-center gap-2.5">
                <Palette className="h-4 w-4 shrink-0 text-indigo-300" />
                <span>Theme</span>
              </span>
              <span className="rounded bg-[#1b222d] px-2 py-0.5 text-[11px] text-slate-300">
                {currentThemeShortLabel}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleSound();
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1c222d] hover:text-white focus:bg-[#1c222d] focus:outline-none"
            >
              <span className="flex items-center gap-2.5">
                {sfxEnabled ? (
                  <Volume2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <VolumeX className="h-4 w-4 shrink-0 text-slate-500" />
                )}
                <span>Sound</span>
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                  sfxEnabled
                    ? 'bg-emerald-950/60 text-emerald-300'
                    : 'bg-[#1b222d] text-slate-400'
                }`}
              >
                {sfxEnabled ? 'On' : 'Off'}
              </span>
            </button>

            {fullscreenSupported && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleFullscreen();
                  closeMenu(true);
                }}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1c222d] hover:text-white focus:bg-[#1c222d] focus:outline-none"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4 shrink-0 text-slate-300" />
                ) : (
                  <Maximize2 className="h-4 w-4 shrink-0 text-slate-300" />
                )}
                <span>{isFullscreen ? 'Exit Full screen' : 'Full screen'}</span>
              </button>
            )}

            <Link
              href="/settings"
              prefetch={false}
              role="menuitem"
              onClick={() => closeMenu(false)}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1c222d] hover:text-white focus:bg-[#1c222d] focus:outline-none"
            >
              <Settings className="h-4 w-4 shrink-0 text-slate-300" />
              <span>Settings</span>
            </Link>

            {canInstallApp && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onInstallApp();
                  closeMenu(true);
                }}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#fb923c] transition-colors hover:bg-[#1c222d] focus:bg-[#1c222d] focus:outline-none"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>Install app</span>
              </button>
            )}

            <div className="my-1 border-t border-[#232a35]" />

            <Link
              href="/"
              prefetch={false}
              role="menuitem"
              onClick={() => closeMenu(false)}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1c222d] hover:text-white focus:bg-[#1c222d] focus:outline-none"
            >
              <Home className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Home</span>
            </Link>

            <a
              href="mailto:importanmol@gmail.com"
              role="menuitem"
              onClick={() => closeMenu(false)}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1c222d] hover:text-white focus:bg-[#1c222d] focus:outline-none"
            >
              <Mail className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Feedback</span>
            </a>
          </div>
        </>
      )}
    </div>
  );
}
