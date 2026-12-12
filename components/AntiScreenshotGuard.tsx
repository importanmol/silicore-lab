'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';

/**
 * Browser-level Anti-Screenshot & Screen-Capture Protection Guard:
 * - Instantly blacks out the viewport on PrintScreen, Snipping Tool / macOS capture hotkeys,
 *   Print/Save shortcuts, tab switching, app-switcher snapshots, and window focus loss.
 * - Blocks right-click context menu, copy/save gestures, and image dragging (while keeping
 *   typing intact inside <input> and <textarea>).
 * - Overlays an unobtrusive repeating forensic watermark so unauthorized captures are traceable.
 */
export default function AntiScreenshotGuard() {
  const [shielded, setShielded] = useState(false);
  const [reason, setReason] = useState('Screen capture protection active');
  const timerRef = useRef<number | null>(null);

  const triggerTemporaryShield = useCallback((msg: string, durationMs = 2600) => {
    setReason(msg);
    setShielded(true);
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      if (!document.hidden && document.hasFocus()) {
        setShielded(false);
      }
      timerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      // PrintScreen key (Windows/Linux)
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        e.preventDefault();
        navigator.clipboard?.writeText('Protected — Screenshots are disabled in Silicore Lab.').catch(() => {});
        triggerTemporaryShield('Screenshot blocked (PrintScreen)', 2800);
        return;
      }

      // macOS Cmd+Shift+3 / 4 / 5 / 6 or Windows/Chrome Ctrl/Meta+Shift+S
      if (ctrlOrMeta && e.shiftKey && ['3', '4', '5', '6', 's'].includes(key)) {
        e.preventDefault();
        triggerTemporaryShield('Screen capture shortcut blocked', 2800);
        return;
      }

      // Print (Ctrl/Cmd+P) or Save Page (Ctrl/Cmd+S)
      if (ctrlOrMeta && (key === 'p' || key === 's')) {
        e.preventDefault();
        triggerTemporaryShield('Printing & saving are disabled', 2400);
        return;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        navigator.clipboard?.writeText('Protected — Screenshots are disabled in Silicore Lab.').catch(() => {});
        triggerTemporaryShield('Screenshot blocked (PrintScreen)', 2800);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        setReason('Protected view hidden while app is inactive');
        setShielded(true);
      } else if (!timerRef.current) {
        setShielded(false);
      }
    };

    const onWindowBlur = () => {
      // Do not falsely shield when user opens a native <select> dropdown
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'SELECT') return;
      setReason('Protected view paused while window is unfocused');
      setShielded(true);
    };

    const onWindowFocus = () => {
      if (!timerRef.current) {
        setShielded(false);
      }
    };

    const onBeforePrint = () => {
      setReason('Printing is disabled');
      setShielded(true);
    };

    const onContextMenu = (e: MouseEvent) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    const onCopy = (e: ClipboardEvent) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    const onDragStart = (e: DragEvent) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('beforeprint', onBeforePrint);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', onCopy);
    document.addEventListener('dragstart', onDragStart);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('beforeprint', onBeforePrint);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('dragstart', onDragStart);
    };
  }, [triggerTemporaryShield]);

  return (
    <>
      {/* Subtle Forensic Micro-Watermark Overlay (pointer-events-none, ultra-low opacity) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none opacity-[0.045]"
      >
        <div className="grid h-[140%] w-[140%] -translate-x-[15%] -translate-y-[15%] -rotate-24 grid-cols-3 place-items-center gap-16 font-mono text-xs font-semibold tracking-widest text-white">
          {Array.from({ length: 18 }).map((_, idx) => (
            <span key={idx} className="whitespace-nowrap">
              SILICORE LAB · PROTECTED · IMPORTANMOL
            </span>
          ))}
        </div>
      </div>

      {/* Instant Blackout Anti-Screenshot Privacy Curtain */}
      {shielded && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Screen capture protection"
          onClick={() => {
            if (timerRef.current) {
              window.clearTimeout(timerRef.current);
              timerRef.current = null;
            }
            setShielded(false);
          }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#06080c] px-6 text-center text-white select-none"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#2c3442] bg-[#12161f] text-[#f97316]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold tracking-wide text-white">
            Screen Capture Protected
          </h2>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
            {reason}. Tap anywhere to return to Silicore Lab.
          </p>
          <button
            type="button"
            className="mt-5 rounded-lg bg-[#f97316] px-4 py-2 text-xs font-semibold text-[#140a04] transition-colors hover:bg-[#fb923c]"
          >
            Resume Lab
          </button>
        </div>
      )}
    </>
  );
}
