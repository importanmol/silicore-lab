'use client';

import React, { memo, useDeferredValue, useMemo, useRef } from 'react';
import { X, CheckCircle2, AlertTriangle, Table2, Delete } from 'lucide-react';
import type { CircuitState, KitInputs, SimulationResult } from '@/lib/circuit-types';
import { getWiredIO, sweepCircuitTruthTable } from '@/lib/circuit-engine';
import {
  BOOLEAN_KEYPAD_BUTTONS,
  type BoolAstNode,
  parseBooleanEquation,
} from '@/lib/boolean-parser';

interface AnalysisDrawerProps {
  open: boolean;
  equation: string;
  inputMap: Record<string, number>;
  outputLed: number;
  circuit: CircuitState;
  inputs: KitInputs;
  simulation: SimulationResult;
  onClose: () => void;
  onEquationChange: (eq: string) => void;
  onChangeInputMap: (variable: string, switchIdx: number) => void;
  onChangeOutputLed: (ledIdx: number) => void;
  onApplySwitchState: (updates: { index: number; value: 0 | 1 }[]) => void;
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
  onClose,
  onEquationChange,
  onChangeInputMap,
  onChangeOutputLed,
  onApplySwitchState,
}: AnalysisDrawerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const deferredEquation = useDeferredValue(equation);

  const parsed = useMemo(() => parseBooleanEquation(deferredEquation), [deferredEquation]);
  const wiredIO = useMemo(() => getWiredIO(circuit), [circuit]);

  // Resolve each variable in the equation (or wired switches if equation empty) to a switch index 0..15
  const activeVars = useMemo(() => {
    const vars = parsed.ok ? parsed.variables : [];
    const fallbackSw = wiredIO.ins.length > 0 ? wiredIO.ins : [9, 8, 7, 6, 5, 4, 3, 2];

    if (vars.length > 0) {
      return vars.map((v, idx) => {
        const directMatch = /^I(\d+)$/.exec(v);
        if (directMatch) return { name: v, swIdx: Number(directMatch[1]) };
        const mapped = inputMap[v];
        const swIdx =
          mapped !== undefined ? mapped : (fallbackSw[idx] ?? Math.max(0, 9 - idx));
        return { name: v, swIdx };
      });
    }

    // No equation variables: fall back to wired switches directly
    return wiredIO.ins.map((swIdx, idx) => ({
      name: String.fromCharCode(65 + idx),
      swIdx,
    }));
  }, [parsed, wiredIO.ins, inputMap]);

  const effectiveLed = useMemo(() => {
    if (wiredIO.outs.includes(outputLed)) return outputLed;
    if (wiredIO.outs.length > 0) return wiredIO.outs[0];
    return outputLed;
  }, [wiredIO.outs, outputLed]);

  // Run deterministic full circuit truth-table sweep across activeVars
  const sweepData = useMemo(() => {
    if (activeVars.length === 0 || activeVars.length > 5) return null;
    const swList = activeVars.map((v) => v.swIdx);
    return sweepCircuitTruthTable(circuit, inputs, swList);
  }, [circuit, inputs, activeVars]);

  // Auto-match each equation step to an actual IC pin on the breadboard!
  const stepPinAnnotations = useMemo(() => {
    if (!parsed.ok || !sweepData) return new Map<string, string>();
    const map = new Map<string, string>();
    const { rows, gateTraces } = sweepData;

    for (const step of parsed.steps) {
      // Expected bit vector for this step across all 2^n rows
      const expected = rows.map((row) => {
        const env: Record<string, 0 | 1> = {};
        activeVars.forEach((v, idx) => {
          env[v.name] = row.bits[idx] ? 1 : 0;
        });
        return step.evalNode(env);
      });

      // Find a powered breadboard gate whose truth column matches `expected` across all rows
      let matchedTrace = gateTraces.find((gt) => {
        if (!gt.powered) return false;
        return rows.every((r, rIdx) => r.gateValues[gt.key] === expected[rIdx]);
      });

      // Prefer a gate wired to effectiveLed for the final step
      if (step.isFinal) {
        const ledMatch = gateTraces.find(
          (gt) =>
            gt.powered &&
            gt.connectedLeds.includes(effectiveLed) &&
            rows.every((r, rIdx) => r.gateValues[gt.key] === expected[rIdx])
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
      } else if (step.isFinal && wiredIO.outs.includes(effectiveLed)) {
        map.set(step.id, `@ LED O${effectiveLed}`);
      }
    }
    return map;
  }, [parsed, sweepData, activeVars, effectiveLed, wiredIO.outs]);

  // Compute combined truth table rows + match status
  const tableRows = useMemo(() => {
    if (activeVars.length === 0 || activeVars.length > 5) return [];
    const n = activeVars.length;
    const rows = [];
    for (let mask = 0; mask < 1 << n; mask++) {
      const bits: (0 | 1)[] = [];
      const env: Record<string, 0 | 1> = {};
      for (let j = 0; j < n; j++) {
        const b = ((mask >> (n - 1 - j)) & 1) as 0 | 1;
        bits.push(b);
        env[activeVars[j].name] = b;
      }
      const stepValues = parsed.ok ? parsed.steps.map((s) => s.evalNode(env)) : [];
      const expectedFinal = parsed.ok ? parsed.evalFinal(env) : null;
      const circuitLedVal =
        sweepData && wiredIO.outs.length > 0 ? sweepData.rows[mask]?.leds[effectiveLed] ?? 0 : null;
      const isMatch =
        expectedFinal !== null && circuitLedVal !== null ? circuitLedVal === expectedFinal : null;
      const ledOn = circuitLedVal !== null ? circuitLedVal === 1 : expectedFinal === 1;

      rows.push({
        mask,
        bits,
        stepValues,
        expectedFinal,
        circuitLedVal,
        isMatch,
        ledOn,
      });
    }
    return rows;
  }, [activeVars, parsed, sweepData, wiredIO.outs.length, effectiveLed]);

  const currentMask = useMemo(() => {
    let m = 0;
    for (const v of activeVars) {
      m = (m << 1) | (inputs.sw[v.swIdx] ? 1 : 0);
    }
    return m;
  }, [activeVars, inputs.sw]);

  const mismatchRows = useMemo(
    () => tableRows.filter((r) => r.isMatch === false).map((r) => r.mask),
    [tableRows]
  );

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
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-xs font-semibold text-slate-300">
              Live Dry-Run Truth Table
            </h3>
            <span className="text-[11px] text-slate-400">Click any row to flip switches</span>
          </div>

          {activeVars.length === 0 ? (
            <div className="rounded-lg border border-[#242b36] bg-[#0e1218] p-5 text-center text-xs text-slate-400">
              Type a Boolean equation above or wire switches I0–I15 on the kit to generate the
              step-by-step truth table.
            </div>
          ) : activeVars.length > 5 ? (
            <div className="rounded-lg border border-[#242b36] bg-[#0e1218] p-4 text-center text-xs text-amber-300">
              Up to 5 variables (32 rows) are displayed in the interactive truth table.
            </div>
          ) : (
            <div className="lab-scroll max-h-[300px] overflow-auto rounded-lg border border-[#262d38] bg-[#0e1218]">
              <table className="w-full border-collapse font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#262d38] bg-[#161c25] text-slate-200">
                    {activeVars.map((v) => (
                      <th key={v.name} className="px-2.5 py-2 text-center font-semibold">
                        <div>Input {v.name}</div>
                        <div className="text-[10px] font-normal text-sky-400">(I{v.swIdx})</div>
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
                              Step {step.stepIndex}: {step.opLabel}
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
                    {wiredIO.outs.length > 0 && !parsed.ok && (
                      <th className="border-l border-[#262d38] px-2.5 py-2 text-center text-[#fb923c]">
                        LED O{effectiveLed}
                      </th>
                    )}
                    <th className="border-l border-[#262d38] px-2.5 py-2 text-center font-semibold text-slate-200">
                      Output LED Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((row) => {
                    const isActive = row.mask === currentMask;
                    return (
                      <tr
                        key={row.mask}
                        onClick={() =>
                          onApplySwitchState(
                            activeVars.map((v, idx) => ({
                              index: v.swIdx,
                              value: row.bits[idx],
                            }))
                          )
                        }
                        className={`cursor-pointer border-b border-[#1d232d] transition-colors last:border-b-0 ${
                          isActive
                            ? 'bg-[#f97316]/20 text-white'
                            : 'hover:bg-[#1a212c] text-slate-300'
                        }`}
                      >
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
                          row.stepValues.map((val, sIdx) => (
                            <td
                              key={sIdx}
                              className={`border-l border-[#1d232d] px-2.5 py-2 text-center ${
                                val ? 'font-bold text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {val}
                            </td>
                          ))}
                        {wiredIO.outs.length > 0 && !parsed.ok && (
                          <td className="border-l border-[#1d232d] px-2.5 py-2 text-center font-bold">
                            {row.circuitLedVal}
                          </td>
                        )}
                        <td className="border-l border-[#1d232d] px-2.5 py-2 text-center">
                          <span
                            className={`font-semibold ${
                              row.ledOn ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          >
                            {row.ledOn ? 'ON' : 'OFF'}
                          </span>
                          {row.isMatch === false && (
                            <span className="ml-1.5 text-rose-400" title="Circuit LED disagrees">
                              ✗
                            </span>
                          )}
                          {row.isMatch === true && (
                            <span className="ml-1.5 text-emerald-400" title="Matches circuit LED">
                              ✓
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Match Verification Summary */}
          {parsed.ok && wiredIO.outs.length > 0 && tableRows.length > 0 && (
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
                    Circuit LED O{effectiveLed} matches the equation across all {tableRows.length}{' '}
                    input combinations.
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    LED O{effectiveLed} differs from equation on row
                    {mismatchRows.length > 1 ? 's' : ''} {mismatchRows.slice(0, 6).join(', ')}. Check
                    IC power (Pin 14/7) and wiring.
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
          ) : simulation.warnings.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#232a35] bg-[#161c24] px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>All IC power rails and logic connections look healthy.</span>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {simulation.warnings.map((w) => (
                <li
                  key={w.key}
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    w.level === 'bad'
                      ? 'border-rose-800/70 bg-rose-950/40 text-rose-200'
                      : 'border-amber-800/60 bg-amber-950/30 text-amber-200'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{w.msg}</span>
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
