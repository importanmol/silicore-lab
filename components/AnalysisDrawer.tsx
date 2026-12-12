'use client';
// Copyright (c) 2026 Anmol (https://github.com/importanmol) — All Rights Reserved. See LICENSE.

import React, { memo, useDeferredValue, useMemo, useRef, useState } from 'react';
import { X, CheckCircle2, AlertTriangle, Table2, Delete, Crosshair } from 'lucide-react';
import type { CircuitState, KitInputs, SimulationResult } from '@/lib/circuit-types';
import {
  BOOLEAN_KEYPAD_BUTTONS,
  type BoolAstNode,
  parseBooleanEquation,
} from '@/lib/boolean-parser';
import { buildTruthTableModel, hashTruthTableInputs } from '@/lib/truth-table';

interface AnalysisDrawerProps {
  open: boolean;
  equation: string;
  inputMap: Record<string, number>;
  outputLed: number;
  circuit: CircuitState;
  inputs: KitInputs;
  simulation: SimulationResult;
  /** True while a guide animation is mid-step so truth table waits for committed state */
  isGuideAnimating?: boolean;
  onClose: () => void;
  onEquationChange: (eq: string) => void;
  onChangeInputMap: (variable: string, switchIdx: number) => void;
  onChangeOutputLed: (ledIdx: number) => void;
  onApplySwitchState: (updates: { index: number; value: 0 | 1 }[]) => void;
  onHighlightNode?: (nodeId: string) => void;
}

/** Renders a Boolean AST node with real mathematical overbars (e.g. overline(A + B)) */
function BoolMathExpr({ node, parentPrec = 0 }: { node: BoolAstNode; parentPrec?: number }) {
  if (node.kind === 'var') return <span className="font-semibold italic">{node.name}</span>;
  if (node.kind === 'lit') return <span>{node.value}</span>;
  if (node.kind === 'not') {
    return (
      <span className="bool-overline mx-0.5">
        <BoolMathExpr node={node.child} parentPrec={0} />
      </span>
    );
  }
  const precMap = { OR: 1, NOR: 1, XOR: 2, XNOR: 2, AND: 3, NAND: 3 };
  const symMap = {
    AND: ' · ',
    NAND: ' ↑ ',
    OR: ' + ',
    NOR: ' ↓ ',
    XOR: ' ⊕ ',
    XNOR: ' ⊙ ',
  };
  const prec = precMap[node.op];
  const inner = (
    <>
      <BoolMathExpr node={node.left} parentPrec={prec} />
      <span className="opacity-85">{symMap[node.op]}</span>
      <BoolMathExpr node={node.right} parentPrec={prec + 1} />
    </>
  );
  return prec < parentPrec ? <>({inner})</> : inner;
}

const AnalysisDrawer = memo(function AnalysisDrawer({
  open,
  equation,
  inputMap,
  outputLed,
  circuit,
  inputs,
  simulation,
  isGuideAnimating = false,
  onClose,
  onEquationChange,
  onChangeInputMap,
  onChangeOutputLed,
  onApplySwitchState,
  onHighlightNode,
}: AnalysisDrawerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const deferredEquation = useDeferredValue(equation);
  const [sampleLargeTable, setSampleLargeTable] = useState(false);
  const [rowAnnouncement, setRowAnnouncement] = useState('');

  const parsed = useMemo(() => parseBooleanEquation(deferredEquation), [deferredEquation]);

  const modelHash = useMemo(
    () => hashTruthTableInputs(circuit, deferredEquation, inputMap, outputLed),
    [circuit, deferredEquation, inputMap, outputLed]
  );

  // Recompute only when circuit/equation hash changes (never during mid-step animation)
  const lastModelRef = useRef<{ hash: string; model: ReturnType<typeof buildTruthTableModel> } | null>(
    null
  );
  const model = useMemo(() => {
    if (isGuideAnimating && lastModelRef.current) {
      return lastModelRef.current.model;
    }
    const next = buildTruthTableModel({
      circuit,
      inputs,
      equation: deferredEquation,
      inputMap,
      outputLed,
      sampleLimit: sampleLargeTable,
    });
    lastModelRef.current = { hash: modelHash, model: next };
    return next;
  }, [modelHash, isGuideAnimating, circuit, inputs, deferredEquation, inputMap, outputLed, sampleLargeTable]);

  const activeVars = model.activeVars;
  const effectiveLed = model.outputLed ?? outputLed;

  // Auto-match each equation step to an actual IC pin on the breadboard
  const stepPinAnnotations = useMemo(() => {
    if (!parsed.ok || model.rows.length === 0) return new Map<string, string>();
    const map = new Map<string, string>();

    for (const step of parsed.steps) {
      const sIdx = parsed.steps.indexOf(step);
      let matchedTrace = model.gateTraces.find((gt) => {
        if (!gt.powered) return false;
        return model.rows.every((r) => r.liveGateValues[gt.key] === r.expectedSteps[sIdx]);
      });

      if (step.isFinal) {
        const ledMatch = model.gateTraces.find(
          (gt) =>
            gt.powered &&
            gt.connectedLeds.includes(effectiveLed) &&
            model.rows.every((r) => r.liveGateValues[gt.key] === r.expectedSteps[sIdx])
        );
        if (ledMatch) matchedTrace = ledMatch;
      }

      if (matchedTrace) {
        const ledSuffix =
          step.isFinal && matchedTrace.connectedLeds.includes(effectiveLed)
            ? ` / LED O${effectiveLed}`
            : matchedTrace.connectedLeds.length > 0
              ? ` / LED O${matchedTrace.connectedLeds[0]}`
              : '';
        map.set(step.id, `@ Pin ${matchedTrace.outputPin} of ${matchedTrace.icType}${ledSuffix}`);
      } else if (step.isFinal && model.detectedOuts.includes(effectiveLed)) {
        map.set(step.id, `@ LED O${effectiveLed}`);
      }
    }
    return map;
  }, [parsed, model.rows, model.gateTraces, model.detectedOuts, effectiveLed]);

  const currentMask = useMemo(() => {
    let m = 0;
    for (const v of activeVars) {
      m = (m << 1) | (inputs.sw[v.swIdx] ? 1 : 0);
    }
    return m;
  }, [activeVars, inputs.sw]);

  const mismatchRows = model.mismatchRows;

  const applyRow = (row: (typeof model.rows)[number]) => {
    const updates = activeVars.map((v, idx) => ({
      index: v.swIdx,
      value: row.bits[idx],
    }));
    onApplySwitchState(updates);
    const desc = activeVars.map((v, idx) => `${v.name}=${row.bits[idx]}`).join(', ');
    setRowAnnouncement(`Applied row ${row.mask} (${desc}) to board switches.`);
  };

  const handleKeypadInsert = (insert: string, wrap?: boolean) => {
    const el = inputRef.current;
    if (!el) {
      onEquationChange(wrap ? `NOT(${equation || 'A + B'})` : equation + insert);
      return;
    }
    const start = el.selectionStart ?? equation.length;
    const end = el.selectionEnd ?? equation.length;
    if (wrap) {
      const selected = equation.slice(start, end) || 'A + B';
      const next = equation.slice(0, start) + `NOT(${selected})` + equation.slice(end);
      onEquationChange(next);
      requestAnimationFrame(() => {
        el.focus();
        const cursor = start + 4 + selected.length;
        el.setSelectionRange(cursor, cursor);
      });
      return;
    }
    const next = equation.slice(0, start) + insert + equation.slice(end);
    onEquationChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + insert.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  if (!open) return null;

  return (
    <aside
      aria-label="Boolean Equation and Truth Table"
      className="fixed right-3 top-14 bottom-20 z-30 flex w-[470px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-[#2a313c] bg-[#13171e] text-[#e8edf5] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[#232a35] px-4 py-3">
        <div className="flex items-center gap-2">
          <Table2 className="h-4 w-4 text-[#f97316]" />
          <h2 className="font-display text-base font-semibold tracking-wide text-white">
            Boolean Equation & Step-by-Step Truth Table
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close analysis drawer"
          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#1f2631] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="lab-scroll flex-1 space-y-4 overflow-y-auto p-4">
        {/* Boolean Equation Box + Symbol Keypad */}
        <section>
          <div className="mb-1.5 flex items-baseline justify-between">
            <label htmlFor="bool-eq-input" className="text-xs font-semibold text-slate-300">
              Boolean Algebra Equation
            </label>
            <button
              type="button"
              onClick={() => onEquationChange('')}
              className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
            >
              <Delete className="h-3 w-3" /> Clear
            </button>
          </div>
          <input
            ref={inputRef}
            id="bool-eq-input"
            type="text"
            value={equation}
            onChange={(e) => onEquationChange(e.target.value)}
            placeholder="e.g. NOT(A + B) or A · B + C′"
            spellCheck={false}
            autoComplete="off"
            className="w-full rounded-lg border border-[#2d3543] bg-[#0d1016] px-3 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:border-[#f97316] focus:outline-none"
          />

          {/* Boolean Symbol Keypad */}
          <div className="mt-2 grid grid-cols-7 gap-1">
            {BOOLEAN_KEYPAD_BUTTONS.map((btn) => (
              <button
                key={btn.label}
                type="button"
                title={btn.title}
                onClick={() => handleKeypadInsert(btn.insert, btn.wrap)}
                className="rounded-md border border-[#28303d] bg-[#1a202a] px-1.5 py-1.5 font-mono text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316] hover:bg-[#252c38] hover:text-white"
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Rendered Textbook Overline Equation Preview */}
          {parsed.ok ? (
            <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#242b36] bg-[#0e1218] px-3 py-2">
              <div className="font-mono text-sm text-slate-100">
                <span className="text-slate-400">{parsed.outputName} = </span>
                <BoolMathExpr node={parsed.ast} />
              </div>
              <span className="text-[11px] text-slate-400">
                {parsed.steps.length} step{parsed.steps.length > 1 ? 's' : ''}
              </span>
            </div>
          ) : (
            <p className="mt-2 text-xs text-rose-400" role="alert">
              {parsed.error}
            </p>
          )}
        </section>

        {/* Input Switch & Output LED Binding */}
        {activeVars.length > 0 && (
          <section className="flex flex-wrap items-center gap-2 border-y border-[#232a35] py-2.5 text-xs">
            {activeVars.map((v) => (
              <label key={v.name} className="flex items-center gap-1.5 text-slate-300">
                <span className="font-mono font-semibold text-white">{v.name}</span>
                <span className="text-slate-500">→</span>
                <select
                  value={v.swIdx}
                  onChange={(e) => onChangeInputMap(v.name, Number(e.target.value))}
                  className="rounded border border-[#2c3442] bg-[#181d26] px-1.5 py-0.5 font-mono text-xs text-slate-200 focus:border-[#f97316] focus:outline-none"
                >
                  {Array.from({ length: 16 }, (_, idx) => 15 - idx).map((sw) => (
                    <option key={sw} value={sw}>
                      I{sw}
                    </option>
                  ))}
                </select>
              </label>
            ))}

            <div className="ml-auto flex items-center gap-1.5 text-slate-300">
              <span>LED</span>
              <select
                value={effectiveLed}
                onChange={(e) => onChangeOutputLed(Number(e.target.value))}
                className="rounded border border-[#2c3442] bg-[#181d26] px-1.5 py-0.5 font-mono text-xs text-[#fb923c] focus:border-[#f97316] focus:outline-none"
              >
                {Array.from({ length: 16 }, (_, idx) => 15 - idx).map((led) => (
                  <option key={led} value={led}>
                    O{led}
                  </option>
                ))}
              </select>
            </div>
          </section>
        )}

        {/* Step-by-Step Truth Table */}
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-slate-300">
                Live Dry-Run Truth Table
              </h3>
              {parsed.ok && mismatchRows.length > 0 && (
                <span className="rounded bg-rose-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300 border border-rose-700/60">
                  Circuit mismatch
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400">Click or press Enter on any row</span>
          </div>

          <div className="sr-only" aria-live="polite">
            {rowAnnouncement}
          </div>

          {!parsed.ok && model.derivedExpression && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[#262d38] bg-[#0e1218] px-3 py-2 text-xs">
              <div className="truncate text-slate-300">
                <span className="text-slate-400">Detected circuit: </span>
                <code className="font-mono text-[#fb923c]">{model.derivedExpression}</code>
              </div>
              <button
                type="button"
                onClick={() => {
                  onEquationChange(model.derivedExpression ?? '');
                  inputRef.current?.focus();
                }}
                className="shrink-0 rounded border border-[#2d3543] bg-[#1a202a] px-2 py-1 text-[11px] text-slate-200 hover:border-[#f97316] hover:text-white"
              >
                Compare with equation
              </button>
            </div>
          )}

          {activeVars.length === 0 ? (
            <div className="rounded-lg border border-[#242b36] bg-[#0e1218] p-5 text-center text-xs text-slate-400">
              Type a Boolean equation above or wire switches I0–I15 to an IC or LED to generate the
              truth table.
            </div>
          ) : activeVars.length > 10 ? (
            <div className="rounded-lg border border-[#242b36] bg-[#0e1218] p-4 text-center text-xs text-amber-300">
              {activeVars.length} inputs detected ({model.totalCombinations} rows). Interactive
              truth-table sweep is capped at 10 inputs (1,024 rows).
            </div>
          ) : model.exceedsLimit ? (
            <div className="rounded-lg border border-[#242b36] bg-[#0e1218] p-4 text-center text-xs text-amber-300">
              <p>
                {activeVars.length} inputs detected ({model.totalCombinations} combinations).
              </p>
              <button
                type="button"
                onClick={() => setSampleLargeTable(true)}
                className="mt-2 rounded border border-amber-600/60 bg-amber-950/40 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-900/50"
              >
                Show first 32 sample rows
              </button>
            </div>
          ) : (
            <div className="lab-scroll max-h-[300px] overflow-auto rounded-lg border border-[#262d38] bg-[#0e1218]">
              <table className="w-full border-collapse font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#262d38] bg-[#161c25] text-slate-200">
                    <th className="px-2 py-2 text-center text-[10px] font-medium text-slate-400">
                      #
                    </th>
                    {activeVars.map((v) => (
                      <th key={v.name} className="px-2.5 py-2 text-center font-semibold">
                        <div>{v.name}</div>
                        <div className="text-[10px] font-normal text-sky-400">
                          (I{v.swIdx}
                          {activeVars.length > 1 && v.isMsb ? ' · MSB' : v.isLsb && activeVars.length > 1 ? ' · LSB' : ''}
                          )
                        </div>
                      </th>
                    ))}
                    {parsed.ok &&
                      parsed.steps.map((step) => {
                        const pinNote = stepPinAnnotations.get(step.id);
                        return (
                          <th
                            key={step.id}
                            className={`border-l border-[#262d38] px-2.5 py-2 text-center font-semibold ${
                              step.isFinal ? 'text-[#fb923c]' : 'text-slate-200'
                            }`}
                          >
                            <div className="text-[11px]">
                              {step.isFinal ? 'Output (Expected)' : `Step ${step.stepIndex}: ${step.opLabel}`}
                            </div>
                            <div className="mt-0.5 text-[10px] font-normal text-slate-300">
                              (<BoolMathExpr node={step.ast} />
                              {pinNote ? (
                                <span className="text-emerald-400"> {pinNote}</span>
                              ) : null}
                              )
                            </div>
                          </th>
                        );
                      })}
                    <th className="border-l border-[#262d38] px-2.5 py-2 text-center font-semibold text-slate-200">
                      <div>Output (Live circuit)</div>
                      <div className="text-[10px] font-normal text-[#fb923c]">LED O{effectiveLed}</div>
                    </th>
                    {parsed.ok && (
                      <th className="border-l border-[#262d38] px-2 py-2 text-center text-[11px] font-semibold text-slate-200">
                        Match
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {model.rows.map((row) => {
                    const isActive = row.mask === currentMask;
                    return (
                      <tr
                        key={row.mask}
                        tabIndex={0}
                        aria-label={`Apply row ${row.mask}`}
                        onClick={() => applyRow(row)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            applyRow(row);
                          }
                        }}
                        className={`cursor-pointer border-b border-[#1d232d] transition-colors last:border-b-0 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#f97316] ${
                          isActive
                            ? 'bg-[#f97316]/20 text-white'
                            : 'hover:bg-[#1a212c] text-slate-300'
                        }`}
                      >
                        <td className="px-2 py-2 text-center text-[10px] text-slate-500">
                          {row.mask}
                        </td>
                        {row.bits.map((b, idx) => (
                          <td
                            key={idx}
                            className={`px-2.5 py-2 text-center ${
                              b ? 'font-bold text-white' : 'text-slate-500'
                            }`}
                          >
                            {b}
                          </td>
                        ))}
                        {parsed.ok &&
                          row.expectedSteps.map((val, sIdx) => (
                            <td
                              key={sIdx}
                              className={`border-l border-[#1d232d] px-2.5 py-2 text-center ${
                                val ? 'font-bold text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {val}
                            </td>
                          ))}
                        <td
                          className="border-l border-[#1d232d] px-2.5 py-2 text-center"
                          title={row.liveReason}
                        >
                          {row.liveFinal === undefined ? (
                            <span
                              className="cursor-help font-semibold text-amber-300"
                              title={row.liveReason ?? 'Undefined circuit state'}
                            >
                              —
                            </span>
                          ) : (
                            <span
                              className={`font-semibold ${
                                row.liveFinal === 1 ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            >
                              {row.liveFinal === 1 ? '1 (ON)' : '0 (OFF)'}
                            </span>
                          )}
                        </td>
                        {parsed.ok && (
                          <td className="border-l border-[#1d232d] px-2 py-2 text-center">
                            {row.status === 'ok' ? (
                              <span className="text-emerald-400" title="Matches expected">
                                OK
                              </span>
                            ) : (
                              <span
                                className="rounded bg-rose-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300"
                                title={row.liveReason ?? 'Circuit output differs from equation'}
                              >
                                Mismatch
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Match Verification Summary */}
          {parsed.ok && model.rows.length > 0 && (
            <div
              className={`mt-2.5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                mismatchRows.length === 0
                  ? 'border-emerald-800/70 bg-emerald-950/35 text-emerald-300'
                  : 'border-rose-800/70 bg-rose-950/35 text-rose-300'
              }`}
            >
              {mismatchRows.length === 0 ? (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Circuit LED O{effectiveLed} matches the equation across all {model.rows.length}{' '}
                    input combinations.
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Circuit mismatch on row
                    {mismatchRows.length > 1 ? 's' : ''} {mismatchRows.slice(0, 6).join(', ')}.
                    {model.hasUndefined
                      ? ' Hover — cells for details (unpowered IC, floating input, or disconnected LED).'
                      : ' Check IC power (Pin 14/7) and wiring.'}
                  </span>
                </>
              )}
            </div>
          )}
        </section>

        {/* Circuit Electrical Diagnostics */}
        <section className="border-t border-[#232a35] pt-3">
          <h3 className="mb-2 text-xs font-semibold text-slate-300">Circuit Checks</h3>
          {circuit.ics.length === 0 && circuit.wires.length === 0 ? (
            <p className="text-xs text-slate-400">
              Breadboard is empty. Place an IC, wire +5V (Pin 14) & GND (Pin 7), or launch the AI
              Hindi Lab Guide.
            </p>
          ) : simulation.warnings.length === 0 &&
            model.deadEndIns.length === 0 &&
            model.unloadedGateOutputs.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#232a35] bg-[#161c24] px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>All IC power rails and logic connections look healthy.</span>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {simulation.warnings.map((w) => (
                <li
                  key={w.key}
                  className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    w.level === 'bad'
                      ? 'border-rose-800/70 bg-rose-950/40 text-rose-200'
                      : 'border-amber-800/60 bg-amber-950/30 text-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{w.msg}</span>
                  </div>
                  {w.focusNodeId && onHighlightNode && (
                    <button
                      type="button"
                      onClick={() => onHighlightNode(w.focusNodeId!)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-current/30 px-1.5 py-0.5 text-[10px] font-medium hover:bg-white/10"
                    >
                      <Crosshair className="h-3 w-3" /> Highlight
                    </button>
                  )}
                </li>
              ))}
              {model.deadEndIns.map((sw) => (
                <li
                  key={`dead-sw-${sw}`}
                  className="flex items-start justify-between gap-2 rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>Switch I{sw} is wired but reaches no IC input or output.</span>
                  </div>
                  {onHighlightNode && (
                    <button
                      type="button"
                      onClick={() => onHighlightNode(`t:s${sw}`)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-current/30 px-1.5 py-0.5 text-[10px] font-medium hover:bg-white/10"
                    >
                      <Crosshair className="h-3 w-3" /> Highlight
                    </button>
                  )}
                </li>
              ))}
              {model.unloadedGateOutputs.map((g) => (
                <li
                  key={`unloaded-${g.icId}-${g.pin}`}
                  className="flex items-start justify-between gap-2 rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      {g.icType} output Pin {g.pin} has no connected LED or downstream gate.
                    </span>
                  </div>
                  {onHighlightNode && (
                    <button
                      type="button"
                      onClick={() => onHighlightNode(g.nodeId)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-current/30 px-1.5 py-0.5 text-[10px] font-medium hover:bg-white/10"
                    >
                      <Crosshair className="h-3 w-3" /> Highlight
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
});

export default AnalysisDrawer;
