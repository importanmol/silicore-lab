// Copyright (c) 2026 Anmol (https://github.com/importanmol) — All Rights Reserved. See LICENSE.
import {
  IC_DEFS,
  detectConnectedIO,
  icPinNode,
  netKey,
  sweepCircuitTruthTable,
} from './circuit-engine';
import { formatAstPlain, parseBooleanEquation, type BoolStep } from './boolean-parser';
import type { CircuitState, GateTraceEntry, KitInputs, LogicLevel } from './circuit-types';

export interface OrderedInputVar {
  name: string;
  swIdx: number;
  isMsb: boolean;
  isLsb: boolean;
}

export interface TruthTableRow {
  mask: number;
  bits: (0 | 1)[];
  expectedSteps: (0 | 1)[];
  expectedFinal: 0 | 1 | null;
  liveFinal: 0 | 1 | undefined;
  liveReason?: string;
  liveGateValues: Record<string, 0 | 1 | undefined>;
  status: 'ok' | 'mismatch' | 'live_only' | 'undefined';
}

export interface TruthTableModel {
  mode: 'auto' | 'manual';
  activeVars: OrderedInputVar[];
  outputLed: number | null;
  detectedIns: number[];
  detectedOuts: number[];
  deadEndIns: number[];
  unloadedGateOutputs: { icId: string; icType: string; pin: number; nodeId: string }[];
  steps: BoolStep[];
  rows: TruthTableRow[];
  gateTraces: GateTraceEntry[];
  mismatchRows: number[];
  hasUndefined: boolean;
  exceedsLimit: boolean;
  totalCombinations: number;
  derivedExpression: string | null;
}

/** Natural sort comparator: I2 before I10, A before B, X2 before X10 */
export function naturalCompareName(a: string, b: string): number {
  const re = /(\d+)|(\D+)/g;
  const pa = a.match(re) ?? [a];
  const pb = b.match(re) ?? [b];
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const sa = pa[i];
    const sb = pb[i];
    if (sa === undefined) return -1;
    if (sb === undefined) return 1;
    const na = Number(sa);
    const nb = Number(sb);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) {
      if (na !== nb) return na - nb;
    } else {
      const cmp = sa.localeCompare(sb);
      if (cmp !== 0) return cmp;
    }
  }
  return 0;
}

/**
 * Shared ordered variable list used by the truth table, switches, verifier, and guide narration (P4).
 */
export function buildOrderedInputs(
  varNames: string[],
  inputMap: Record<string, number>
): OrderedInputVar[] {
  const sorted = [...varNames].sort(naturalCompareName);
  const used = new Set<number>();
  const raw = sorted.map((name, idx) => {
    let swIdx = inputMap[name];
    if (typeof swIdx !== 'number' || swIdx < 0 || swIdx > 15 || used.has(swIdx)) {
      swIdx = idx % 16;
      while (used.has(swIdx)) swIdx = (swIdx + 1) % 16;
    }
    used.add(swIdx);
    return { name, swIdx };
  });

  return raw.map((item, idx) => ({
    ...item,
    isMsb: idx === 0,
    isLsb: idx === raw.length - 1,
  }));
}

/**
 * Derives a human-readable Boolean expression from the wired netlist for `outputLed`.
 */
export function deriveNetlistBooleanExpression(
  circuit: CircuitState,
  outputLed: number,
  switchLabels?: Record<number, string>
): string | null {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    if (!parent.has(k)) parent.set(k, k);
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  const wiredRoots = new Set<string>();
  for (const w of circuit.wires) {
    const ra = find(netKey(w.a));
    const rb = find(netKey(w.b));
    if (ra !== rb) parent.set(ra, rb);
    wiredRoots.add(find(netKey(w.a)));
    wiredRoots.add(find(netKey(w.b)));
  }

  const rootOf = (id: string) => find(netKey(id));
  const ledRoot = rootOf(`t:l${outputLed}`);
  if (!wiredRoots.has(ledRoot)) return null;

  const switchByRoot = new Map<string, string>();
  for (let i = 0; i < 16; i++) {
    const r = rootOf(`t:s${i}`);
    if (wiredRoots.has(r)) {
      switchByRoot.set(r, switchLabels?.[i] ?? `I${i}`);
    }
  }

  const vccR = rootOf('t:vcc0');
  const gndR = rootOf('t:gnd0');
  const isShort = vccR === gndR;
  if (isShort) return null;

  interface GateNode {
    fn: string;
    powered: boolean;
    inRoots: string[];
  }
  const driverByRoot = new Map<string, GateNode>();
  for (const ic of circuit.ics) {
    const def = IC_DEFS[ic.type];
    if (!def) continue;
    const powered =
      rootOf(icPinNode(ic, def.vccPin)) === vccR && rootOf(icPinNode(ic, def.gndPin)) === gndR;
    for (const pins of def.gates) {
      const inPins = pins.slice(0, -1);
      const outPin = pins[pins.length - 1];
      const outRoot = rootOf(icPinNode(ic, outPin));
      if (!driverByRoot.has(outRoot)) {
        driverByRoot.set(outRoot, {
          fn: def.fn,
          powered,
          inRoots: inPins.map((p) => rootOf(icPinNode(ic, p))),
        });
      }
    }
  }

  const visiting = new Set<string>();
  const exprForRoot = (root: string, depth: number): string | null => {
    if (depth > 16 || visiting.has(root)) return null;
    if (switchByRoot.has(root)) return switchByRoot.get(root)!;
    if (root === vccR) return '1';
    if (root === gndR) return '0';
    const drv = driverByRoot.get(root);
    if (!drv || !drv.powered) return null;

    visiting.add(root);
    const args: string[] = [];
    for (const ir of drv.inRoots) {
      const sub = exprForRoot(ir, depth + 1);
      if (!sub) {
        visiting.delete(root);
        return null;
      }
      args.push(sub);
    }
    visiting.delete(root);

    const wrap = (s: string) => (/[+·⊕⊙]/.test(s) && !s.startsWith('(') ? `(${s})` : s);
    switch (drv.fn) {
      case 'NOT':
        return args[0].length === 1 || /^I\d+$/.test(args[0]) ? `${args[0]}′` : `NOT(${args[0]})`;
      case 'AND':
        return args.map(wrap).join(' · ');
      case 'OR':
        return args.join(' + ');
      case 'XOR':
        return args.map(wrap).join(' ⊕ ');
      case 'XNOR':
        return `(${args.map(wrap).join(' ⊕ ')})′`;
      case 'NAND':
        return `(${args.map(wrap).join(' · ')})′`;
      case 'NOR':
        return `(${args.join(' + ')})′`;
      default:
        return null;
    }
  };

  const direct = exprForRoot(ledRoot, 0);
  return direct;
}

export function hashTruthTableInputs(
  circuit: CircuitState,
  equation: string,
  inputMap: Record<string, number>,
  outputLed: number
): string {
  const ics = circuit.ics.map((i) => `${i.type}@${i.board}:${i.col}`).join('|');
  const wires = circuit.wires.map((w) => `${w.a}-${w.b}`).join('|');
  const mapStr = Object.entries(inputMap)
    .sort(([a], [b]) => naturalCompareName(a, b))
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
  return `${ics}##${wires}##${equation.trim()}##${mapStr}##O${outputLed}`;
}

export function buildTruthTableModel(params: {
  circuit: CircuitState;
  inputs: KitInputs;
  equation: string;
  inputMap: Record<string, number>;
  outputLed: number;
  maxInputs?: number;
  sampleLimit?: boolean;
}): TruthTableModel {
  const { circuit, inputs, equation, inputMap, outputLed, maxInputs = 10, sampleLimit = false } =
    params;
  const parsed = parseBooleanEquation(equation);
  const io = detectConnectedIO(circuit);

  let activeVars: OrderedInputVar[] = [];
  if (parsed.ok) {
    activeVars = buildOrderedInputs(parsed.variables, inputMap);
  } else if (io.ins.length > 0) {
    const manualMap: Record<string, number> = {};
    const names = io.ins.map((sw) => {
      const name = `I${sw}`;
      manualMap[name] = sw;
      return name;
    });
    activeVars = buildOrderedInputs(names, manualMap);
  }

  const effectiveLed = parsed.ok
    ? outputLed
    : io.outs.includes(outputLed)
      ? outputLed
      : (io.outs[0] ?? outputLed);

  const n = activeVars.length;
  const totalCombinations = n > 0 ? Math.pow(2, n) : 0;
  const exceedsLimit = n > maxInputs || (n > 5 && !sampleLimit && !parsed.ok);
  const sweepVarsCount = n > maxInputs ? 0 : n;

  const steps = parsed.ok ? parsed.steps : [];
  let rows: TruthTableRow[] = [];
  let gateTraces: GateTraceEntry[] = [];

  if (sweepVarsCount > 0 && sweepVarsCount <= maxInputs) {
    const swList = activeVars.map((v) => v.swIdx);
    const sweepData = sweepCircuitTruthTable(circuit, inputs, swList);
    gateTraces = sweepData.gateTraces;

    const maxRowsToBuild = sampleLimit && sweepVarsCount > 5 ? 32 : 1 << sweepVarsCount;
    for (let mask = 0; mask < maxRowsToBuild; mask++) {
      const rowData = sweepData.rows[mask];
      if (!rowData) continue;

      const bits = rowData.bits.map((b) => (b ? 1 : 0) as 0 | 1);
      const env: Record<string, 0 | 1> = {};
      activeVars.forEach((v, idx) => {
        env[v.name] = bits[idx];
      });

      const expectedSteps = parsed.ok ? parsed.steps.map((s) => s.evalNode(env)) : [];
      const expectedFinal: 0 | 1 | null =
        parsed.ok && expectedSteps.length > 0
          ? expectedSteps[expectedSteps.length - 1]
          : null;

      const rawLive: LogicLevel = rowData.ledStates[effectiveLed];
      const liveFinal: 0 | 1 | undefined =
        rawLive === 0 || rawLive === 1 ? rawLive : undefined;
      const liveReason = rowData.ledReasons[effectiveLed];

      let status: TruthTableRow['status'];
      if (liveFinal === undefined) {
        status = expectedFinal !== null ? 'mismatch' : 'undefined';
      } else if (expectedFinal === null) {
        status = 'live_only';
      } else {
        status = liveFinal === expectedFinal ? 'ok' : 'mismatch';
      }

      rows.push({
        mask,
        bits,
        expectedSteps,
        expectedFinal,
        liveFinal,
        liveReason,
        liveGateValues: rowData.strictGateValues,
        status,
      });
    }
  }

  const mismatchRows = rows.filter((r) => r.status === 'mismatch').map((r) => r.mask);
  const hasUndefined = rows.some((r) => r.liveFinal === undefined);
  const switchLabels: Record<number, string> = {};
  for (const v of activeVars) switchLabels[v.swIdx] = v.name;
  const derivedExpression = deriveNetlistBooleanExpression(circuit, effectiveLed, switchLabels);

  return {
    mode: parsed.ok ? 'auto' : 'manual',
    activeVars,
    outputLed: io.outs.length > 0 || parsed.ok ? effectiveLed : null,
    detectedIns: io.ins,
    detectedOuts: io.outs,
    deadEndIns: io.deadEndIns,
    unloadedGateOutputs: io.unloadedGateOutputs,
    steps,
    rows,
    gateTraces,
    mismatchRows,
    hasUndefined,
    exceedsLimit,
    totalCombinations,
    derivedExpression,
  };
}

export function formatAstShort(node: Parameters<typeof formatAstPlain>[0]): string {
  return formatAstPlain(node);
}
