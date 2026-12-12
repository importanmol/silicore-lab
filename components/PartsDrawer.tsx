'use client';

import React from 'react';
import { X, RotateCcw, Clock, Cpu, Cable, BookOpen } from 'lucide-react';
import type { ICType, WireColorName } from '@/lib/circuit-types';
import { IC_DEFS, IC_TYPES, LAB_PRESETS, pinoutLabels } from '@/lib/circuit-engine';
import { WIRE_COLOR_CSS } from '@/lib/kit-geometry';

interface PartsDrawerProps {
  open: boolean;
  selectedIC: ICType;
  wireColor: WireColorName;
  clockRunning: boolean;
  onClose: () => void;
  onSelectIC: (ic: ICType) => void;
  onSelectWireColor: (color: WireColorName) => void;
  onLoadPreset: (presetId: string) => void;
  onResetSwitches: () => void;
  onToggleClock: (run: boolean) => void;
}

const WIRE_COLORS = Object.keys(WIRE_COLOR_CSS) as WireColorName[];

export default function PartsDrawer({
  open,
  selectedIC,
  wireColor,
  clockRunning,
  onClose,
  onSelectIC,
  onSelectWireColor,
  onLoadPreset,
  onResetSwitches,
  onToggleClock,
}: PartsDrawerProps) {
  if (!open) return null;

  const labels = pinoutLabels(selectedIC);
  const activeDef = IC_DEFS[selectedIC];

  return (
    <aside
      aria-label="Parts and Presets"
      className="fixed left-3 top-14 bottom-20 z-30 flex w-[310px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-[#2a313c] bg-[#13171e] text-[#e8edf5] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[#232a35] px-4 py-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#f97316]" />
          <h2 className="font-display text-base font-semibold tracking-wide text-white">
            Lab Components & ICs
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close parts drawer"
          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#1f2631] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="lab-scroll flex-1 space-y-5 overflow-y-auto p-4">
        {/* Unlimited DIP-14 ICs */}
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-xs font-semibold text-slate-300">74LS Series ICs (DIP-14)</h3>
            <span className="text-[11px] text-slate-400">Unlimited stock</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {IC_TYPES.map((icType) => {
              const def = IC_DEFS[icType];
              const active = icType === selectedIC;
              return (
                <button
                  key={icType}
                  type="button"
                  onClick={() => onSelectIC(icType)}
                  className={`flex flex-col rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'border-[#f97316] bg-[#241b16] text-white'
                      : 'border-[#252c37] bg-[#181d26] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="font-mono text-sm font-semibold">{icType}</span>
                    <span className="font-mono text-[10px] text-[#fb923c]">{def.shortName}</span>
                  </div>
                  <span className="truncate text-[11px] text-slate-400">{def.eq}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Live DIP-14 Pinout Reference */}
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-xs font-semibold text-slate-300">
              Pinout — {activeDef.partCode}
            </h3>
            <span className="text-[11px] text-slate-400">{activeDef.title}</span>
          </div>
          <div className="rounded-lg border border-[#232a35] bg-[#0f1319] p-2">
            <svg
              viewBox="0 0 220 174"
              className="mx-auto w-full max-w-[215px]"
              role="img"
              aria-label={`Pinout diagram for ${selectedIC}`}
            >
              <path
                d="M72 10h26a12 12 0 0 0 24 0h26v150H72z"
                fill="#1d232d"
                stroke="#475569"
                strokeWidth="1.2"
              />
              {[1, 2, 3, 4, 5, 6, 7].map((p) => {
                const y = 28 + (p - 1) * 20;
                const q = 15 - p;
                const leftPower = p === 7;
                const rightPower = q === 14;
                return (
                  <g key={p}>
                    <rect x="60" y={y - 3} width="12" height="6" fill="#94a3b8" rx="1" />
                    <text
                      x="78"
                      y={y + 3}
                      fontSize="9"
                      fontFamily="monospace"
                      fontWeight="600"
                      fill="#e2e8f0"
                    >
                      {p}
                    </text>
                    <text
                      x="55"
                      y={y + 3.5}
                      fontSize="9.5"
                      fontFamily="monospace"
                      textAnchor="end"
                      fontWeight={leftPower ? '700' : '500'}
                      fill={leftPower ? '#60a5fa' : '#94a3b8'}
                    >
                      {labels[p]}
                    </text>

                    <rect x="148" y={y - 3} width="12" height="6" fill="#94a3b8" rx="1" />
                    <text
                      x="142"
                      y={y + 3}
                      fontSize="9"
                      fontFamily="monospace"
                      textAnchor="end"
                      fontWeight="600"
                      fill="#e2e8f0"
                    >
                      {q}
                    </text>
                    <text
                      x="165"
                      y={y + 3.5}
                      fontSize="9.5"
                      fontFamily="monospace"
                      fontWeight={rightPower ? '700' : '500'}
                      fill={rightPower ? '#f87171' : '#94a3b8'}
                    >
                      {labels[q]}
                    </text>
                  </g>
                );
              })}
              <circle cx="84" cy="24" r="3" fill="#f97316" />
            </svg>
          </div>
        </section>

        {/* Jumper Wire Insulation Colors */}
        <section>
          <div className="mb-2 flex items-center gap-1.5">
            <Cable className="h-3.5 w-3.5 text-slate-400" />
            <h3 className="text-xs font-semibold text-slate-300">Jumper Wire Color</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {WIRE_COLORS.map((c) => {
              const active = c === wireColor;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => onSelectWireColor(c)}
                  title={`${c} wire`}
                  aria-label={`${c} jumper wire`}
                  className={`h-7 w-7 rounded-full border-2 transition-transform ${
                    active
                      ? 'scale-110 border-white ring-2 ring-[#f97316]'
                      : 'border-[#333c4a] hover:scale-105'
                  }`}
                  style={{ backgroundColor: WIRE_COLOR_CSS[c] }}
                />
              );
            })}
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
            Drag any wire&apos;s middle curve to reshape it in real time, or drag either end plug to
            move it to another hole without erasing.
          </p>
        </section>

        {/* Ready-Made Lab Circuits */}
        <section>
          <div className="mb-2 flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-slate-400" />
            <h3 className="text-xs font-semibold text-slate-300">Ready Lab Circuits</h3>
          </div>
          <div className="space-y-1.5">
            {LAB_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onLoadPreset(preset.id)}
                className="w-full rounded-lg border border-[#252c37] bg-[#181d26] px-3 py-2 text-left transition-colors hover:border-[#f97316]"
              >
                <div className="text-xs font-semibold text-slate-100">{preset.name}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">{preset.subtitle}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Trainer Controls */}
        <section className="border-t border-[#232a35] pt-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onResetSwitches}
              className="flex items-center gap-1.5 rounded-lg border border-[#2c3442] bg-[#181d26] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              All I0–I15 to 0
            </button>
            <button
              type="button"
              onClick={() => onToggleClock(!clockRunning)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                clockRunning
                  ? 'border-emerald-600/60 bg-emerald-950/50 text-emerald-300'
                  : 'border-[#2c3442] bg-[#181d26] text-slate-400'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Clock {clockRunning ? 'ON' : 'OFF'}
            </button>
          </div>
        </section>
      </div>
    </aside>
  );
}
