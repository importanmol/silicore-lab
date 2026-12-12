'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Languages,
  Loader2,
  Pin,
  PinOff,
  Trash2,
  X,
} from 'lucide-react';
import type { ComponentEntry } from '@/lib/components/schema';
import PinoutSvg, { type LivePinLevel } from './PinoutSvg';
import { explainComponentClient } from '@/lib/ai-lab';
import { GeminiClientError } from '@/lib/gemini-client';
import { getKey } from '@/lib/key-store';
import { loadLabSettings } from '@/lib/lab-settings';

export interface PlacedICLiveStatus {
  icInstanceId: string;
  boardLabel: string;
  powered: boolean;
  vccPinNumber: number | null;
  gndPinNumber: number | null;
  vccOk: boolean;
  gndOk: boolean;
  pinLevels: Record<number, LivePinLevel>;
  floatingInputPins: number[];
}

export interface HoverCardProps {
  component: ComponentEntry | null;
  anchor: { x: number; y: number } | null;
  pinned: boolean;
  liveStatus?: PlacedICLiveStatus | null;
  hoveredPinNumber?: number | null;
  onHoverPin?: (pinNumber: number | null) => void;
  onUnpin: () => void;
  onTogglePin: () => void;
  onRemovePlacedIC?: (icInstanceId: string) => void;
  onPointerEnterCard?: () => void;
  onPointerLeaveCard?: () => void;
  onRequireKey?: () => void;
}

interface ExplainQuizItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface ExplainResponse {
  summary: string;
  workingPrinciple: string;
  labTip: string;
  vivaQuiz: ExplainQuizItem[];
}

const CARD_WIDTH = 376;

export default function HoverCard({
  component,
  anchor,
  pinned,
  liveStatus = null,
  hoveredPinNumber = null,
  onHoverPin,
  onUnpin,
  onTogglePin,
  onRemovePlacedIC,
  onPointerEnterCard,
  onPointerLeaveCard,
  onRequireKey,
}: HoverCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pinLang, setPinLang] = useState<'en' | 'hi'>('en');
  const [showPinTable, setShowPinTable] = useState<boolean>(false);

  // Hindi AI Explanation + 3-Question Viva Quiz state keyed by component ID
  const [explainState, setExplainState] = useState<{
    compId: string | null;
    loading: boolean;
    data: ExplainResponse | null;
    error: string | null;
    quizAnswers: Record<number, number>;
  }>({
    compId: null,
    loading: false,
    data: null,
    error: null,
    quizAnswers: {},
  });

  const activeCompId = component?.id ?? null;
  const isCurrentExplain = explainState.compId === activeCompId;
  const explaining = isCurrentExplain && explainState.loading;
  const explainData = isCurrentExplain ? explainState.data : null;
  const explainError = isCurrentExplain ? explainState.error : null;
  const quizAnswers = isCurrentExplain ? explainState.quizAnswers : {};

  // Escape unpins card when pinned
  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onUnpin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pinned, onUnpin]);

  // Smart viewport clamping & horizontal/vertical flip directly on card DOM transform
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el || !component || !anchor) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(CARD_WIDTH, vw - 24);
    const cardH = el.offsetHeight || 480;
    const margin = 14;
    const offset = 18;

    let left = anchor.x + offset;
    if (left + cardW > vw - margin) {
      left = anchor.x - cardW - offset;
    }
    left = Math.max(margin, Math.min(vw - cardW - margin, left));

    let top = anchor.y - 24;
    if (top + cardH > vh - margin) {
      top = Math.max(56, vh - cardH - margin);
    }
    top = Math.max(56, top);

    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }, [anchor, component, showPinTable, explainData, explaining]);

  if (!component || !anchor) return null;

  const datasheetUrl = `https://www.alldatasheet.com/view.jsp?Searchword=${encodeURIComponent(
    component.partNumber
  )}`;

  const handleExplainHindi = async () => {
    if (!getKey()) {
      onRequireKey?.();
      return;
    }
    const targetId = component.id;
    if (!pinned) onTogglePin();
    setExplainState({
      compId: targetId,
      loading: true,
      data: null,
      error: null,
      quizAnswers: {},
    });
    try {
      const ctx = liveStatus
        ? `Placed on ${liveStatus.boardLabel}, powered=${liveStatus.powered}, floating inputs=${liveStatus.floatingInputPins.join(',') || 'none'}`
        : `Selected in component library (${component.package})`;
      const settings = loadLabSettings();
      const json = await explainComponentClient({
        componentId: targetId,
        language: 'hi',
        context: ctx,
        modelPreference: settings.modelPreference,
        customModelId: settings.customModelId,
      });
      setExplainState((prev) =>
        prev.compId === targetId
          ? { ...prev, loading: false, data: json.explanation as ExplainResponse, error: null }
          : prev
      );
    } catch (err) {
      if (err instanceof GeminiClientError && err.code === 'no_key') {
        onRequireKey?.();
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to fetch explanation.';
      setExplainState((prev) =>
        prev.compId === targetId ? { ...prev, loading: false, error: msg } : prev
      );
    }
  };

  return (
    <div
      ref={cardRef}
      role={pinned ? 'dialog' : 'tooltip'}
      aria-label={`${component.partNumber} ${component.name} details`}
      aria-modal={pinned ? false : undefined}
      onMouseEnter={pinned ? onPointerEnterCard : undefined}
      onMouseLeave={pinned ? onPointerLeaveCard : undefined}
      style={{
        transform: 'translate3d(16px, 64px, 0)',
        width: `min(${CARD_WIDTH}px, calc(100vw - 24px))`,
      }}
      className={`fixed left-0 top-0 z-50 max-h-[calc(100vh-76px)] overflow-y-auto lab-scroll rounded-xl border bg-[#f8fafc] text-slate-900 shadow-[0_22px_50px_rgba(0,0,0,0.42)] transition-opacity duration-150 dark:bg-[#11151d] dark:text-[#e8edf5] ${
        pinned
          ? 'pointer-events-auto border-[#f97316] ring-1 ring-[#f97316]/30'
          : 'pointer-events-none border-slate-300 dark:border-[#2a3342]'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-[#232b38]">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              {component.partNumber}
            </span>
            <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
              {component.package}
              {component.electrical.family !== '-' ? ` · ${component.electrical.family}` : ''}
            </span>
          </div>
          <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {component.name}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {pinned ? (
            <button
              type="button"
              onClick={onUnpin}
              title="Unpin card (Esc)"
              aria-label="Unpin info card"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1e2633] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              Press I to pin
            </span>
          )}
        </div>
      </div>

      {/* Live On-Board Power & Pin Status */}
      {liveStatus && (
        <div className="border-b border-slate-200 bg-slate-100/80 px-4 py-2.5 text-xs dark:border-[#232b38] dark:bg-[#161c26]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-medium">
              {liveStatus.powered ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-700 dark:text-emerald-300">
                    Powered ({liveStatus.boardLabel})
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span className="text-amber-700 dark:text-amber-300">
                    Not powered (pin {liveStatus.vccPinNumber ?? 14} needs +5V, pin{' '}
                    {liveStatus.gndPinNumber ?? 7} needs GND)
                  </span>
                </>
              )}
            </div>
          </div>

          {liveStatus.floatingInputPins.length > 0 && (
            <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>
                Floating inputs on pin{liveStatus.floatingInputPins.length > 1 ? 's' : ''}{' '}
                <strong className="font-mono">{liveStatus.floatingInputPins.join(', ')}</strong> — tie
                unused inputs to HIGH or LOW.
              </span>
            </div>
          )}

          {/* Compact live per-pin state readout */}
          <div className="mt-2 grid grid-cols-7 gap-1 font-mono text-[10px] tabular-nums">
            {component.pins.map((p) => {
              const lvl = liveStatus.pinLevels[p.number] ?? 'FLOAT';
              return (
                <div
                  key={p.number}
                  className={`flex flex-col items-center rounded border px-1 py-0.5 ${
                    lvl === 'HIGH'
                      ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                      : lvl === 'LOW'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-300 bg-white text-slate-500 dark:border-[#2a3342] dark:bg-[#0f131a] dark:text-slate-400'
                  }`}
                >
                  <span className="text-[9px] opacity-75">P{p.number}</span>
                  <span className="font-semibold">
                    {lvl === 'HIGH' ? 'H' : lvl === 'LOW' ? 'L' : 'F'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Body */}
      <div className="space-y-3.5 px-4 py-3 text-xs">
        <p className="leading-relaxed text-slate-700 dark:text-slate-300">
          {pinLang === 'hi' ? (
            <span className="font-hindi">{component.descriptionHi}</span>
          ) : (
            component.description
          )}
        </p>

        {/* SVG Pinout Diagram */}
        <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[#232b38] dark:bg-[#0d1117]">
          <PinoutSvg
            component={component}
            hoveredPinNumber={hoveredPinNumber}
            livePinLevels={liveStatus?.pinLevels}
            onHoverPin={onHoverPin}
            interactive={pinned}
          />
          {pinned && (
            <p className="mt-1 text-center text-[10px] text-slate-500 dark:text-slate-400">
              Hover any pin above to highlight the physical pin on the 3D component
            </p>
          )}
        </div>

        {/* Truth Table or Function Table */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {component.behavior.kind === 'truthTable' ? 'Truth Table' : 'Function Table'}
            </span>
            {component.behavior.kind === 'truthTable' && (
              <span className="font-mono text-[11px] font-medium text-[#ea580c] dark:text-[#fb923c]">
                {component.behavior.expression}
              </span>
            )}
          </div>

          {component.behavior.kind === 'truthTable' ? (
            <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 dark:border-[#232b38]">
              <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
                <thead className="bg-slate-100 text-slate-600 dark:bg-[#161c26] dark:text-slate-300">
                  <tr>
                    {component.behavior.inputs.map((inp) => (
                      <th key={inp} className="border-b border-slate-200 px-2 py-1 text-center dark:border-[#232b38]">
                        {inp}
                      </th>
                    ))}
                    {component.behavior.outputs.map((out) => (
                      <th
                        key={out}
                        className="border-b border-l border-slate-200 px-2 py-1 text-center text-[#ea580c] dark:border-[#232b38] dark:text-[#fb923c]"
                      >
                        {out}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {component.behavior.rows.slice(0, 8).map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="border-b border-slate-100 last:border-0 dark:border-[#1c2330]"
                    >
                      {row.in.map((v, i) => (
                        <td key={i} className="px-2 py-1 text-center text-slate-700 dark:text-slate-300">
                          {v}
                        </td>
                      ))}
                      {row.out.map((v, i) => (
                        <td
                          key={i}
                          className={`border-l border-slate-200 px-2 py-1 text-center font-semibold dark:border-[#232b38] ${
                            v === '1'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {component.behavior.rows.length > 8 && (
                <div className="bg-slate-50 px-2 py-1 text-center text-[10px] text-slate-500 dark:bg-[#141923] dark:text-slate-400">
                  Showing first 8 of {component.behavior.rows.length} rows
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#232b38]">
              <table className="w-full border-collapse font-mono text-[10.5px] tabular-nums">
                <thead className="bg-slate-100 text-slate-600 dark:bg-[#161c26] dark:text-slate-300">
                  <tr>
                    {component.behavior.headers.map((h) => (
                      <th key={h} className="border-b border-slate-200 px-2 py-1 text-left dark:border-[#232b38]">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {component.behavior.rows.map((r, ri) => (
                    <tr key={ri} className="border-b border-slate-100 last:border-0 dark:border-[#1c2330]">
                      {r.map((cell, ci) => (
                        <td key={ci} className="px-2 py-1 text-slate-700 dark:text-slate-300">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Electrical Facts */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-200 pt-2.5 text-[11px] dark:border-[#232b38]">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Supply: </span>
            <span className="font-mono font-medium tabular-nums">
              {component.electrical.vccMin !== null
                ? `${component.electrical.vccMin}–${component.electrical.vccMax} V`
                : 'Passive'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Logic H / L: </span>
            <span className="font-mono font-medium tabular-nums">
              {component.electrical.logicHighMin !== null
                ? `≥${component.electrical.logicHighMin}V / ≤${component.electrical.logicLowMax}V`
                : '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Delay: </span>
            <span className="font-mono font-medium tabular-nums">
              {component.electrical.propagationDelayNs !== null
                ? `${component.electrical.propagationDelayNs} ns`
                : '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Fan-out: </span>
            <span className="font-mono font-medium tabular-nums">
              {component.electrical.maxFanout !== null
                ? `${component.electrical.maxFanout} loads`
                : '—'}
            </span>
          </div>
          <div className="col-span-2 text-[11px] text-slate-600 dark:text-slate-400">
            {component.electrical.powerNote}
          </div>
        </div>

        {/* Pin Table with EN / Hindi toggle */}
        <div className="border-t border-slate-200 pt-2.5 dark:border-[#232b38]">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowPinTable((v) => !v)}
              className="text-xs font-semibold text-slate-800 hover:text-[#ea580c] dark:text-slate-200 dark:hover:text-[#fb923c]"
            >
              {showPinTable ? 'Hide Pin Table' : `Pin Table (${component.pins.length} pins)`}
            </button>
            <div className="flex items-center gap-1 rounded-md bg-slate-200/80 p-0.5 dark:bg-[#1a202c]">
              <button
                type="button"
                onClick={() => setPinLang('en')}
                className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  pinLang === 'en'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#2a3446] dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setPinLang('hi')}
                className={`rounded px-2 py-0.5 font-hindi text-[10px] font-medium transition-colors ${
                  pinLang === 'hi'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#2a3446] dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                हिंदी
              </button>
            </div>
          </div>

          {(showPinTable || pinned) && (
            <div className="mt-2 max-h-40 overflow-y-auto lab-scroll rounded-lg border border-slate-200 dark:border-[#232b38]">
              <table className="w-full border-collapse text-[11px]">
                <thead className="sticky top-0 bg-slate-100 text-slate-600 dark:bg-[#161c26] dark:text-slate-300">
                  <tr>
                    <th className="px-2 py-1 text-left font-mono">#</th>
                    <th className="px-2 py-1 text-left font-mono">Pin</th>
                    <th className="px-2 py-1 text-left">Function</th>
                  </tr>
                </thead>
                <tbody>
                  {component.pins.map((pin) => {
                    const live = liveStatus?.pinLevels[pin.number];
                    return (
                      <tr
                        key={pin.number}
                        onMouseEnter={pinned ? () => onHoverPin?.(pin.number) : undefined}
                        onMouseLeave={pinned ? () => onHoverPin?.(null) : undefined}
                        className={`border-t border-slate-100 dark:border-[#1c2330] ${
                          hoveredPinNumber === pin.number
                            ? 'bg-amber-500/15'
                            : 'hover:bg-slate-50 dark:hover:bg-[#171d27]'
                        }`}
                      >
                        <td className="px-2 py-1 font-mono tabular-nums text-slate-500">
                          {pin.number}
                        </td>
                        <td className="px-2 py-1 font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {pin.name}
                          {live && (
                            <span className="ml-1 text-[9px] text-slate-500">({live})</span>
                          )}
                        </td>
                        <td
                          className={`px-2 py-1 text-slate-700 dark:text-slate-300 ${
                            pinLang === 'hi' ? 'font-hindi' : ''
                          }`}
                        >
                          {pinLang === 'hi' ? pin.descriptionHi : pin.description}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Inline Gemini Hindi Explanation + 3-Question Viva Quiz */}
        {(explaining || explainData || explainError) && (
          <div className="space-y-2.5 rounded-lg border border-orange-500/30 bg-orange-50/70 p-3 dark:bg-[#1a1612]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#c2410c] dark:text-[#fb923c]">
              <BookOpen className="h-3.5 w-3.5" />
              <span>AI Hindi Lab Tutor & Viva Quiz</span>
            </div>

            {explaining && (
              <div className="flex items-center gap-2 py-2 text-xs text-slate-600 dark:text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#f97316]" />
                <span className="font-hindi">हिंदी में व्याख्या और वाइवा प्रश्न तैयार हो रहे हैं…</span>
              </div>
            )}

            {explainError && (
              <p className="text-xs text-red-600 dark:text-red-400">{explainError}</p>
            )}

            {explainData && (
              <div className="space-y-2.5 font-hindi text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                <p>{explainData.summary}</p>
                <p className="text-slate-700 dark:text-slate-300">{explainData.workingPrinciple}</p>
                <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                  लैब टिप: {explainData.labTip}
                </p>

                <div className="space-y-2 border-t border-orange-500/20 pt-2">
                  <div className="font-sans text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Viva Quiz (3 Questions)
                  </div>
                  {explainData.vivaQuiz.map((q, qi) => {
                    const picked = quizAnswers[qi];
                    return (
                      <div key={qi} className="space-y-1">
                        <div className="font-medium">
                          {qi + 1}. {q.question}
                        </div>
                        <div className="grid grid-cols-1 gap-1">
                          {q.options.map((opt, oi) => {
                            const isPicked = picked === oi;
                            const isCorrect = oi === q.correctIndex;
                            let cls =
                              'border-slate-200 bg-white text-slate-800 hover:border-orange-400 dark:border-[#2c3442] dark:bg-[#131720] dark:text-slate-200';
                            if (picked !== undefined) {
                              if (isCorrect) {
                                cls =
                                  'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200';
                              } else if (isPicked) {
                                cls = 'border-red-500 bg-red-500/15 text-red-800 dark:text-red-200';
                              }
                            }
                            return (
                              <button
                                key={oi}
                                type="button"
                                onClick={() =>
                                  setExplainState((prev) => ({
                                    ...prev,
                                    quizAnswers: { ...prev.quizAnswers, [qi]: oi },
                                  }))
                                }
                                className={`rounded-md border px-2 py-1 text-left text-[11px] transition-colors ${cls}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {picked !== undefined && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">
                            {q.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-[#232b38] dark:bg-[#0e1219]">
        <div className="flex items-center gap-1.5">
          <a
            href={datasheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:border-[#f97316] dark:border-[#2c3442] dark:bg-[#161c26] dark:text-slate-200 dark:hover:border-[#f97316]"
          >
            <ExternalLink className="h-3 w-3" />
            <span>Open datasheet</span>
          </a>

          <button
            type="button"
            onClick={handleExplainHindi}
            disabled={explaining}
            className="inline-flex items-center gap-1 rounded-md bg-[#ea580c] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#c2410c] disabled:opacity-60"
          >
            <Languages className="h-3 w-3" />
            <span>Explain in Hindi</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePin}
            title={pinned ? 'Unpin card (Esc)' : 'Pin card (I)'}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-700 hover:border-[#f97316] dark:border-[#2c3442] dark:bg-[#161c26] dark:text-slate-300"
          >
            {pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
          </button>

          {liveStatus && onRemovePlacedIC && (
            <button
              type="button"
              onClick={() => {
                onRemovePlacedIC(liveStatus.icInstanceId);
                onUnpin();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-500/20 dark:text-red-300"
            >
              <Trash2 className="h-3 w-3" />
              <span>Remove IC</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
