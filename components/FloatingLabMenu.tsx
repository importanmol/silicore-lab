'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Cable,
  Cpu,
  Eraser,
  GripHorizontal,
  MessageCircleQuestion,
  Package,
  Settings,
  SlidersHorizontal,
  Table2,
  Wand2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ToolMode } from '@/lib/circuit-types';

export type WorkspaceDrawer = 'none' | 'parts' | 'analysis' | 'guide' | 'doubt';

interface FloatingLabMenuProps {
  tool: ToolMode;
  activeDrawer: WorkspaceDrawer;
  onSelectTool: (t: ToolMode) => void;
  onSelectDrawer: (d: WorkspaceDrawer) => void;
  onOpenDoubtChat: () => void;
}

const FAB_SIZE = 48;
const EDGE_MARGIN = 12;
const TOP_SAFE = 58;
const BOTTOM_SAFE = 132;

function clampPos(x: number, y: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - FAB_SIZE - EDGE_MARGIN);
  const maxY = Math.max(TOP_SAFE, window.innerHeight - FAB_SIZE - BOTTOM_SAFE);
  return {
    x: Math.max(EDGE_MARGIN, Math.min(maxX, x)),
    y: Math.max(TOP_SAFE, Math.min(maxY, y)),
  };
}

export default function FloatingLabMenu({
  tool,
  activeDrawer,
  onSelectTool,
  onSelectDrawer,
  onOpenDoubtChat,
}: FloatingLabMenuProps) {
  const [open, setOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 16, y: 64 });

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const livePosRef = useRef<{ x: number; y: number }>({ x: 16, y: 64 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    lastX: number;
    lastY: number;
    lastT: number;
    vx: number;
    vy: number;
    moved: boolean;
  } | null>(null);

  // Keep inside viewport on orientation change or resize
  useEffect(() => {
    const onResize = () => {
      const clamped = clampPos(livePosRef.current.x, livePosRef.current.y);
      livePosRef.current = clamped;
      if (wrapRef.current) {
        wrapRef.current.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
      }
      setPos(clamped);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onFabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: livePosRef.current.x,
      origY: livePosRef.current.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: now,
      vx: 0,
      vy: 0,
      moved: false,
    };
    if (wrapRef.current) {
      wrapRef.current.style.transition = 'none';
    }
  };

  const onFabPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 5) {
      d.moved = true;
      setIsDragging(true);
      setOpen(false);
    }

    if (d.moved) {
      const now = performance.now();
      const dt = Math.max(8, now - d.lastT);
      d.vx = ((e.clientX - d.lastX) / dt) * 16;
      d.vy = ((e.clientY - d.lastY) / dt) * 16;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.lastT = now;

      const next = clampPos(d.origX + dx, d.origY + dy);
      livePosRef.current = next;
      if (wrapRef.current) {
        wrapRef.current.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
      }
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragRef.current = null;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    if (!d.moved) {
      setIsDragging(false);
      setOpen((prev) => !prev);
      return;
    }

    // Apply silky inertia glide + soft margin settle
    const projectedX = livePosRef.current.x + d.vx * 6.5;
    const projectedY = livePosRef.current.y + d.vy * 6.5;
    const settled = clampPos(projectedX, projectedY);
    livePosRef.current = settled;

    if (wrapRef.current) {
      wrapRef.current.style.transition = 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)';
      wrapRef.current.style.transform = `translate3d(${settled.x}px, ${settled.y}px, 0)`;
    }
    setPos(settled);
    setIsDragging(false);
  };

  const ActiveToolIcon = tool === 'wire' ? Cable : tool === 'ic' ? Cpu : Eraser;

  // Smart menu placement so popup never goes offscreen on mobile or desktop
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const openLeft = pos.x > vw - 255;
  const openUp = pos.y > vh - 360;

  return (
    <div
      ref={wrapRef}
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
      className="fixed left-0 top-0 z-30 select-none will-change-transform"
    >
      {/* Draggable Floating Workspace Menu Icon (touch-none for 60fps mobile glide) */}
      <button
        type="button"
        onPointerDown={onFabPointerDown}
        onPointerMove={onFabPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        title="Lab Tools & Menus (drag anywhere smoothly)"
        aria-label={open ? 'Close lab menu' : 'Open lab menu'}
        aria-expanded={open}
        className={`touch-none flex h-12 w-12 items-center justify-center rounded-2xl border shadow-2xl transition-transform duration-150 ${
          isDragging ? 'scale-110 cursor-grabbing ring-2 ring-[#f97316]/60' : 'cursor-grab'
        } ${
          open
            ? 'border-[#f97316] bg-[#f97316] text-[#140a04]'
            : 'border-[#333c4b] bg-[#141922] text-white hover:border-[#f97316]'
        }`}
      >
        {open ? (
          <X className="h-5 w-5" />
        ) : (
          <div className="relative flex items-center justify-center">
            <SlidersHorizontal className="h-5 w-5" />
            <span className="absolute -bottom-2 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-[#f97316] text-[#140a04]">
              <ActiveToolIcon className="h-2.5 w-2.5" />
            </span>
          </div>
        )}
      </button>

      {/* Expandable Floating Workspace Menu */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: openUp ? 8 : -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: openUp ? 8 : -8 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`absolute w-[236px] rounded-xl border border-[#2c3442] bg-[#13171e] p-2.5 text-[#e8edf5] shadow-2xl ${
              openLeft ? 'right-0' : 'left-0'
            } ${openUp ? 'bottom-14' : 'top-14'}`}
          >
            <div className="mb-2 flex items-center justify-between px-1.5 text-[11px] font-semibold text-slate-400">
              <span>Workbench Tools</span>
              <GripHorizontal className="h-3.5 w-3.5 text-slate-500" />
            </div>

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => {
                  onSelectTool('wire');
                  setOpen(false);
                }}
                className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-medium transition-colors ${
                  tool === 'wire'
                    ? 'border-[#f97316] bg-[#f97316] text-[#140a04]'
                    : 'border-[#262e3b] bg-[#181d26] text-slate-200 hover:border-slate-500'
                }`}
              >
                <Cable className="h-4 w-4" />
                <span>Wire</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectTool('ic');
                  setOpen(false);
                }}
                className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-medium transition-colors ${
                  tool === 'ic'
                    ? 'border-[#f97316] bg-[#f97316] text-[#140a04]'
                    : 'border-[#262e3b] bg-[#181d26] text-slate-200 hover:border-slate-500'
                }`}
              >
                <Cpu className="h-4 w-4" />
                <span>Place IC</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectTool('erase');
                  setOpen(false);
                }}
                className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-medium transition-colors ${
                  tool === 'erase'
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : 'border-[#262e3b] bg-[#181d26] text-slate-200 hover:border-slate-500'
                }`}
              >
                <Eraser className="h-4 w-4" />
                <span>Erase</span>
              </button>
            </div>

            <div className="my-2.5 border-t border-[#232a35]" />

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onSelectDrawer(activeDrawer === 'parts' ? 'none' : 'parts');
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  activeDrawer === 'parts'
                    ? 'bg-[#261c16] text-[#fb923c]'
                    : 'text-slate-200 hover:bg-[#1c222d] hover:text-white'
                }`}
              >
                <Package className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-left">Parts, ICs & Presets</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectDrawer(activeDrawer === 'analysis' ? 'none' : 'analysis');
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  activeDrawer === 'analysis'
                    ? 'bg-[#261c16] text-[#fb923c]'
                    : 'text-slate-200 hover:bg-[#1c222d] hover:text-white'
                }`}
              >
                <Table2 className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-left">Equation & Truth Table</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectDrawer(activeDrawer === 'guide' ? 'none' : 'guide');
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  activeDrawer === 'guide'
                    ? 'bg-[#261c16] text-[#fb923c]'
                    : 'text-slate-200 hover:bg-[#1c222d] hover:text-white'
                }`}
              >
                <Wand2 className="h-4 w-4 shrink-0 text-[#fb923c]" />
                <span className="flex-1 text-left">AI Live Assembly Guide</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenDoubtChat();
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  activeDrawer === 'doubt'
                    ? 'bg-[#261c16] text-[#fb923c]'
                    : 'text-slate-200 hover:bg-[#1c222d] hover:text-white'
                }`}
              >
                <MessageCircleQuestion className="h-4 w-4 shrink-0 text-sky-400" />
                <span className="flex-1 text-left">Ask Doubt (AI Tutor)</span>
              </button>

              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-[#1c222d] hover:text-white"
              >
                <Settings className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="flex-1 text-left">Settings & Model</span>
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
