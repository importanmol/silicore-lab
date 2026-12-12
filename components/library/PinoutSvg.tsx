'use client';

import React from 'react';
import type { ComponentEntry, PinType } from '@/lib/components/schema';

export type LivePinLevel = 'HIGH' | 'LOW' | 'FLOAT';

export interface PinoutSvgProps {
  component: ComponentEntry;
  hoveredPinNumber?: number | null;
  livePinLevels?: Record<number, LivePinLevel>;
  onHoverPin?: (pinNumber: number | null) => void;
  interactive?: boolean;
}

const PIN_COLOR: Record<PinType, { fill: string; stroke: string; label: string }> = {
  vcc: { fill: '#ef4444', stroke: '#b91c1c', label: 'VCC' },
  gnd: { fill: '#18181b', stroke: '#64748b', label: 'GND' },
  input: { fill: '#3b82f6', stroke: '#1d4ed8', label: 'IN' },
  output: { fill: '#f97316', stroke: '#c2410c', label: 'OUT' },
  clock: { fill: '#d97706', stroke: '#92400e', label: 'CLK' },
  reset: { fill: '#e11d48', stroke: '#9f1239', label: 'RST' },
  enable: { fill: '#0891b2', stroke: '#155e75', label: 'EN' },
  nc: { fill: '#94a3b8', stroke: '#64748b', label: 'NC' },
};

export function getPinColorStyle(type: PinType) {
  return PIN_COLOR[type] ?? PIN_COLOR.nc;
}

export default function PinoutSvg({
  component,
  hoveredPinNumber = null,
  livePinLevels,
  onHoverPin,
  interactive = true,
}: PinoutSvgProps) {
  const pins = component.pins;
  const isDualRow =
    component.package.startsWith('DIP-') ||
    component.package === '7seg' ||
    component.package === 'bar10' ||
    component.package === 'dip-sw';

  if (!isDualRow || pins.length < 4) {
    // Clean horizontal package schematic for 1-to-5 pin passive / transistor / switch components
    const count = Math.max(1, pins.length);
    const width = 264;
    const height = 84;
    const spacing = Math.min(54, 188 / Math.max(1, count - 1));
    const startX = width / 2 - ((count - 1) * spacing) / 2;

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full max-w-[280px] select-none"
        role="img"
        aria-label={`${component.partNumber} pinout diagram`}
      >
        <rect
          x="36"
          y="10"
          width={width - 72}
          height="32"
          rx="5"
          className="fill-slate-800 stroke-slate-600 dark:fill-[#1d2330] dark:stroke-slate-600"
          strokeWidth="1.2"
        />
        <text
          x={width / 2}
          y="30"
          textAnchor="middle"
          className="fill-slate-100 font-mono text-[11px] font-semibold"
        >
          {component.partNumber}
        </text>
        {pins.map((pin, idx) => {
          const cx = count === 1 ? width / 2 : startX + idx * spacing;
          const style = getPinColorStyle(pin.type);
          const isHot = hoveredPinNumber === pin.number;
          return (
            <g
              key={pin.number}
              className={interactive ? 'cursor-pointer' : undefined}
              onMouseEnter={interactive ? () => onHoverPin?.(pin.number) : undefined}
              onMouseLeave={interactive ? () => onHoverPin?.(null) : undefined}
            >
              <line
                x1={cx}
                y1="42"
                x2={cx}
                y2="58"
                stroke={isHot ? '#f59e0b' : style.fill}
                strokeWidth={isHot ? 3 : 2}
              />
              <circle
                cx={cx}
                cy="60"
                r={isHot ? 6 : 4.5}
                fill={style.fill}
                stroke={isHot ? '#fbbf24' : style.stroke}
                strokeWidth="1.2"
              />
              <text
                x={cx}
                y="77"
                textAnchor="middle"
                className="fill-slate-700 font-mono text-[9.5px] font-semibold dark:fill-slate-300"
              >
                {pin.number}:{pin.name}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // Dual-in-line package diagram with orientation notch at top-left and counter-clockwise 1..N numbering
  const perSide = Math.ceil(pins.length / 2);
  const rowPitch = perSide > 10 ? 15 : 18;
  const topPad = 14;
  const bodyH = perSide * rowPitch + 14;
  const svgH = bodyH + topPad * 2;
  const svgW = 286;
  const bodyX = 96;
  const bodyW = 94;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full max-w-[292px] select-none"
        role="img"
        aria-label={`${component.partNumber} ${component.package} pinout diagram`}
      >
        {/* IC Package Body */}
        <rect
          x={bodyX}
          y={topPad}
          width={bodyW}
          height={bodyH}
          rx="4"
          className="fill-[#1c212b] stroke-slate-500/70"
          strokeWidth="1.25"
        />

        {/* Top-left orientation notch & Pin 1 index dot */}
        <path
          d={`M ${bodyX + 12} ${topPad} A 10 10 0 0 0 ${bodyX + 32} ${topPad}`}
          className="fill-slate-100 stroke-slate-500/80 dark:fill-[#0d1117]"
          strokeWidth="1.2"
        />
        <circle cx={bodyX + 11} cy={topPad + 12} r="3.2" fill="#f97316" />

        {/* Vertical laser-etched part number inside package */}
        <text
          x={bodyX + bodyW / 2 + 4}
          y={topPad + bodyH / 2}
          textAnchor="middle"
          dominantBaseline="middle"
          transform={`rotate(-90 ${bodyX + bodyW / 2 + 4} ${topPad + bodyH / 2})`}
          className="fill-slate-200 font-mono text-[12px] font-bold tracking-wider"
        >
          {component.partNumber}
        </text>

        {/* Left side pins: 1 .. perSide (top to bottom) */}
        {pins.slice(0, perSide).map((pin, idx) => {
          const cy = topPad + 14 + idx * rowPitch;
          const style = getPinColorStyle(pin.type);
          const isHot = hoveredPinNumber === pin.number;
          const live = livePinLevels?.[pin.number];
          return (
            <g
              key={pin.number}
              className={interactive ? 'cursor-pointer' : undefined}
              onMouseEnter={interactive ? () => onHoverPin?.(pin.number) : undefined}
              onMouseLeave={interactive ? () => onHoverPin?.(null) : undefined}
            >
              <rect
                x={bodyX - 18}
                y={cy - 4.5}
                width="18"
                height="9"
                rx="1.5"
                fill={style.fill}
                stroke={isHot ? '#fbbf24' : style.stroke}
                strokeWidth={isHot ? 2 : 0.9}
              />
              <text
                x={bodyX + 8}
                y={cy + 3}
                textAnchor="start"
                className="fill-slate-400 font-mono text-[8.5px]"
              >
                {pin.number}
              </text>
              <text
                x={bodyX - 23}
                y={cy + 3.2}
                textAnchor="end"
                className={`font-mono text-[9.5px] font-semibold ${
                  isHot
                    ? 'fill-amber-500 dark:fill-amber-300'
                    : 'fill-slate-700 dark:fill-slate-200'
                }`}
              >
                {pin.name}
              </text>
              {live && (
                <circle
                  cx={10}
                  cy={cy}
                  r="3.2"
                  fill={live === 'HIGH' ? '#ef4444' : live === 'LOW' ? '#22c55e' : '#64748b'}
                />
              )}
            </g>
          );
        })}

        {/* Right side pins: N .. perSide+1 (top to bottom, counter-clockwise numbering) */}
        {pins.slice(perSide).map((pin, idxFromBottom) => {
          const rowFromTop = perSide - 1 - idxFromBottom;
          const cy = topPad + 14 + rowFromTop * rowPitch;
          const style = getPinColorStyle(pin.type);
          const isHot = hoveredPinNumber === pin.number;
          const live = livePinLevels?.[pin.number];
          return (
            <g
              key={pin.number}
              className={interactive ? 'cursor-pointer' : undefined}
              onMouseEnter={interactive ? () => onHoverPin?.(pin.number) : undefined}
              onMouseLeave={interactive ? () => onHoverPin?.(null) : undefined}
            >
              <rect
                x={bodyX + bodyW}
                y={cy - 4.5}
                width="18"
                height="9"
                rx="1.5"
                fill={style.fill}
                stroke={isHot ? '#fbbf24' : style.stroke}
                strokeWidth={isHot ? 2 : 0.9}
              />
              <text
                x={bodyX + bodyW - 7}
                y={cy + 3}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[8.5px]"
              >
                {pin.number}
              </text>
              <text
                x={bodyX + bodyW + 23}
                y={cy + 3.2}
                textAnchor="start"
                className={`font-mono text-[9.5px] font-semibold ${
                  isHot
                    ? 'fill-amber-500 dark:fill-amber-300'
                    : 'fill-slate-700 dark:fill-slate-200'
                }`}
              >
                {pin.name}
              </text>
              {live && (
                <circle
                  cx={svgW - 10}
                  cy={cy}
                  r="3.2"
                  fill={live === 'HIGH' ? '#ef4444' : live === 'LOW' ? '#22c55e' : '#64748b'}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Compact color legend (unboxed clean metadata) */}
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-xs bg-[#ef4444]" /> VCC
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-xs border border-slate-500 bg-[#18181b]" /> GND
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-xs bg-[#3b82f6]" /> IN
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-xs bg-[#f97316]" /> OUT
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-xs bg-[#94a3b8]" /> NC
        </span>
      </div>
    </div>
  );
}
