// Copyright (c) 2026 Anmol (https://github.com/importanmol) — All Rights Reserved. See LICENSE.
import {
  IC_DEFS,
  icPinNode,
  nearestValidRailCol,
  netKey,
  sweepCircuitTruthTable,
  validateICPlacement,
} from './circuit-engine';
import {
  formatAstPlain,
  parseBooleanEquation,
  type BoolAstNode,
} from './boolean-parser';
import { buildOrderedInputs } from './truth-table';
import type {
  CircuitState,
  ExperimentAction,
  ExperimentPlan,
  ExperimentStep,
  ICType,
  WireColorName,
} from './circuit-types';
import type { BreadboardRow } from './kit-geometry';

const CANONICAL_SLOTS: { board: 0 | 1; col: number }[] = [
  { board: 0, col: 4 },
  { board: 0, col: 15 },
  { board: 0, col: 26 },
  { board: 0, col: 37 },
  { board: 0, col: 48 },
  { board: 1, col: 4 },
  { board: 1, col: 15 },
  { board: 1, col: 26 },
  { board: 1, col: 37 },
  { board: 1, col: 48 },
];

const NEAR_PREF: BreadboardRow[] = ['c', 'b', 'd', 'a'];
const FAR_PREF: BreadboardRow[] = ['h', 'i', 'g', 'j'];
const SIGNAL_COLORS: WireColorName[] = ['blue', 'green', 'yellow', 'purple', 'white'];

export interface CompiledStepMeta {
  stepNumber: number;
  phase: ExperimentStep['phase'];
  kind: 'place_ic' | 'wire' | 'set_switches';
  icType?: ICType;
  board?: 0 | 1;
  col?: number;
  fromId?: string;
  toId?: string;
  fromLabel?: string;
  toLabel?: string;
  wireColor?: WireColorName;
  pinsInvolved?: number[];
  expectedNetlistHash: string;
}

export interface CompiledPlanResult {
  ok: true;
  plan: ExperimentPlan;
  stepMeta: CompiledStepMeta[];
  finalCircuit: CircuitState;
  rowsChecked: number;
}

export interface CompiledPlanError {
  ok: false;
  error: string;
  failingRows?: number[];
}

/** Human-readable label for a breadboard hole or kit terminal (e.g. "BB1 column 12, row c") */
export function formatNodeHuman(nodeId: string): string {
  const h = /^h:([01]):(\d+):([a-j])$/.exec(nodeId);
  if (h) {
    return `BB${Number(h[1]) + 1} column ${Number(h[2]) + 1}, row ${h[3]}`;
  }
  const r = /^r:(tp|tn|mp|mn|bp|bn):(\d+)$/.exec(nodeId);
  if (r) {
    const railName = r[1].endsWith('p') ? '+5V rail' : 'GND rail';
    return `${railName} column ${Number(r[2]) + 1}`;
  }
  if (nodeId.startsWith('t:s')) return `switch I${nodeId.slice(3)}`;
  if (nodeId.startsWith('t:l')) return `LED O${nodeId.slice(3)}`;
  if (nodeId.startsWith('t:vcc')) return '+5V terminal';
  if (nodeId.startsWith('t:gnd')) return 'GND terminal';
  return nodeId;
}

/**
 * Computes a deterministic structural + electrical netlist fingerprint for R4 verification.
 * Any missing IC, wrong IC slot, missing wire, or miswired net changes the hash.
 */
export function computeNetlistFingerprint(circuit: CircuitState): string {
  const icsSig = [...circuit.ics]
    .map((ic) => `${ic.type}@${ic.board}:${ic.col}`)
    .sort()
    .join(';');

  // Union-find over all wired electrical nets
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    if (!parent.has(k)) parent.set(k, k);
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = k;
    while (c !== r) {
      const n = parent.get(c)!;
      parent.set(c, r);
      c = n;
    }
    return r;
  };

  const keys = new Set<string>();
  for (const w of circuit.wires) {
    const ka = netKey(w.a);
    const kb = netKey(w.b);
    keys.add(ka);
    keys.add(kb);
    const ra = find(ka);
    const rb = find(kb);
    if (ra !== rb) parent.set(ra, rb);
  }

  const groups = new Map<string, string[]>();
  for (const k of keys) {
    const r = find(k);
    const list = groups.get(r);
    if (list) list.push(k);
    else groups.set(r, [k]);
  }

  const netsSig = [...groups.values()]
    .map((g) => g.sort().join('='))
    .sort()
    .join('|');

  return `${icsSig}##${netsSig}`;
}

interface DagNode {
  id: string;
  key: string;
  kind: 'var' | 'lit' | 'gate';
  varName?: string;
  litVal?: 0 | 1;
  op?: 'NOT' | 'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR';
  icType?: ICType;
  children: DagNode[];
}

function astToDag(root: BoolAstNode): { rootNode: DagNode; gateNodes: DagNode[] } {
  const memo = new Map<string, DagNode>();
  const gateNodes: DagNode[] = [];
  let counter = 0;

  const lower = (node: BoolAstNode): DagNode => {
    if (node.kind === 'lit') {
      const key = `lit:${node.value}`;
      const existing = memo.get(key);
      if (existing) return existing;
      const d: DagNode = { id: `n${++counter}`, key, kind: 'lit', litVal: node.value, children: [] };
      memo.set(key, d);
      return d;
    }
    if (node.kind === 'var') {
      const key = `var:${node.name}`;
      const existing = memo.get(key);
      if (existing) return existing;
      const d: DagNode = { id: `n${++counter}`, key, kind: 'var', varName: node.name, children: [] };
      memo.set(key, d);
      return d;
    }
    if (node.kind === 'not') {
      const child = lower(node.child);
      const key = `NOT(${child.key})`;
      const existing = memo.get(key);
      if (existing) return existing;
      const d: DagNode = {
        id: `n${++counter}`,
        key,
        kind: 'gate',
        op: 'NOT',
        icType: '7404',
        children: [child],
      };
      memo.set(key, d);
      gateNodes.push(d);
      return d;
    }

    // Binary node
    const left = lower(node.left);
    const right = lower(node.right);

    // XNOR synthesized via 7486 XOR + 7404 NOT (totem-pole TTL, no open-collector ambiguity)
    if (node.op === 'XNOR') {
      const xorKey = `XOR(${left.key},${right.key})`;
      let xorNode = memo.get(xorKey);
      if (!xorNode) {
        xorNode = {
          id: `n${++counter}`,
          key: xorKey,
          kind: 'gate',
          op: 'XOR',
          icType: '7486',
          children: [left, right],
        };
        memo.set(xorKey, xorNode);
        gateNodes.push(xorNode);
      }
      const notKey = `NOT(${xorNode.key})`;
      const existing = memo.get(notKey);
      if (existing) return existing;
      const notNode: DagNode = {
        id: `n${++counter}`,
        key: notKey,
        kind: 'gate',
        op: 'NOT',
        icType: '7404',
        children: [xorNode],
      };
      memo.set(notKey, notNode);
      gateNodes.push(notNode);
      return notNode;
    }

    const opMap: Record<'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR', ICType> = {
      AND: '7408',
      OR: '7432',
      NAND: '7400',
      NOR: '7402',
      XOR: '7486',
    };
    const key = `${node.op}(${left.key},${right.key})`;
    const existing = memo.get(key);
    if (existing) return existing;
    const d: DagNode = {
      id: `n${++counter}`,
      key,
      kind: 'gate',
      op: node.op,
      icType: opMap[node.op],
      children: [left, right],
    };
    memo.set(key, d);
    gateNodes.push(d);
    return d;
  };

  const rootNode = lower(root);
  return { rootNode, gateNodes };
}

interface AllocatedIC {
  slotIdx: number;
  icType: ICType;
  board: 0 | 1;
  col: number;
  gates: {
    dagNode: DagNode;
    gateIdx: number;
    inputPins: number[];
    outputPin: number;
  }[];
}

/**
 * Deterministically compiles any Boolean equation into a canonical breadboard layout,
 * teacher-ordered primitive actions, and verifies all 2^n truth-table rows on a hidden board (R3).
 */
export function compileEquationToPlan(params: {
  equation: string;
  inputMap?: Record<string, number>;
  outputLed?: number;
}): CompiledPlanResult | CompiledPlanError {
  const { equation, inputMap = {}, outputLed = 0 } = params;
  const parsed = parseBooleanEquation(equation);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const orderedVars = buildOrderedInputs(parsed.variables, inputMap);
  const resolvedInputMap: Record<string, number> = {};
  for (const v of orderedVars) resolvedInputMap[v.name] = v.swIdx;

  const { rootNode, gateNodes } = astToDag(parsed.ast);

  // Allocate ICs in signal-flow order (reuse open gate slots on already-allocated ICs of same type)
  const allocatedICs: AllocatedIC[] = [];
  const nodeAssignment = new Map<
    string,
    { ic: AllocatedIC; inputPins: number[]; outputPin: number }
  >();

  for (const g of gateNodes) {
    const icType = g.icType!;
    const def = IC_DEFS[icType];
    let targetIC = allocatedICs.find(
      (ic) => ic.icType === icType && ic.gates.length < def.gates.length
    );
    if (!targetIC) {
      if (allocatedICs.length >= CANONICAL_SLOTS.length) {
        return {
          ok: false,
          error: `Equation requires more than ${CANONICAL_SLOTS.length} ICs, exceeding breadboard slot capacity.`,
        };
      }
      const slot = CANONICAL_SLOTS[allocatedICs.length];
      targetIC = {
        slotIdx: allocatedICs.length,
        icType,
        board: slot.board,
        col: slot.col,
        gates: [],
      };
      allocatedICs.push(targetIC);
    }
    const gateIdx = targetIC.gates.length;
    const pins = def.gates[gateIdx];
    const inputPins = pins.slice(0, -1);
    const outputPin = pins[pins.length - 1];
    targetIC.gates.push({ dagNode: g, gateIdx, inputPins, outputPin });
    nodeAssignment.set(g.id, { ic: targetIC, inputPins, outputPin });
  }

  // Track occupied holes so no hole is ever used twice
  const occupiedHoles = new Set<string>();
  const allocHoleForPin = (board: 0 | 1, col: number, pin: number): string => {
    const pinCol = pin <= 7 ? col + pin - 1 : col + (14 - pin);
    const prefs = pin <= 7 ? NEAR_PREF : FAR_PREF;
    for (const row of prefs) {
      const id = `h:${board}:${pinCol}:${row}`;
      if (!occupiedHoles.has(id)) {
        occupiedHoles.add(id);
        return id;
      }
    }
    throw new Error(`No free tie-point holes left at BB${board + 1} col ${pinCol + 1}`);
  };

  // Virtual hidden circuit used to construct & verify each step (R3 & R4)
  const hiddenCircuit: CircuitState = { ics: [], wires: [] };
  const steps: ExperimentStep[] = [];
  const stepMeta: CompiledStepMeta[] = [];
  let stepCounter = 0;

  const pushWireStep = (
    phase: ExperimentStep['phase'],
    title: string,
    a: string,
    b: string,
    color: WireColorName,
    cameraFocus: ExperimentStep['cameraFocus'],
    icType?: ICType,
    pinsInvolved?: number[]
  ) => {
    hiddenCircuit.wires.push({ id: `cw_${stepCounter + 1}`, a, b, color });
    const hash = computeNetlistFingerprint(hiddenCircuit);
    stepCounter++;
    const fromLabel = formatNodeHuman(a);
    const toLabel = formatNodeHuman(b);
    const action: ExperimentAction = { type: 'add_wire', a, b, color };
    steps.push({
      stepNumber: stepCounter,
      title,
      phase,
      narrationHindi: '',
      narrationCaption: '',
      cameraFocus,
      actions: [action],
    });
    stepMeta.push({
      stepNumber: stepCounter,
      phase,
      kind: 'wire',
      icType,
      fromId: a,
      toId: b,
      fromLabel,
      toLabel,
      wireColor: color,
      pinsInvolved,
      expectedNetlistHash: hash,
    });
  };

  // Power rails setup if any IC is placed (or lit 0/1)
  const usesBB0 = allocatedICs.some((ic) => ic.board === 0);
  const usesBB1 = allocatedICs.some((ic) => ic.board === 1);
  if (usesBB0) {
    pushWireStep(
      'setup',
      'Connect +5V to top power rail',
      't:vcc0',
      'r:tp:20',
      'red',
      'power'
    );
    pushWireStep(
      'setup',
      'Connect GND to middle ground rail',
      't:gnd0',
      'r:mn:24',
      'black',
      'power'
    );
  }
  if (usesBB1) {
    pushWireStep(
      'setup',
      'Connect +5V to middle power rail',
      't:vcc0',
      'r:mp:20',
      'red',
      'power'
    );
    pushWireStep(
      'setup',
      'Connect GND to bottom ground rail',
      't:gnd0',
      'r:bn:24',
      'black',
      'power'
    );
  }

  let sigColorIdx = 0;
  const nextSignalColor = (): WireColorName => {
    const c = SIGNAL_COLORS[sigColorIdx % SIGNAL_COLORS.length];
    sigColorIdx++;
    return c;
  };

  // Teacher order: for each IC in signal-flow order:
  // 1) PLACE_IC, 2) WIRE VCC (pin 14), 3) WIRE GND (pin 7), 4) WIRE inputs of its gates
  for (const alloc of allocatedICs) {
    const err = validateICPlacement(hiddenCircuit, alloc.board, alloc.col);
    if (err) {
      return { ok: false, error: `Canonical placement conflict: ${err}` };
    }
    // Reserve IC pin holes (e and f)
    for (let p = 1; p <= 14; p++) {
      occupiedHoles.add(icPinNode({ board: alloc.board, col: alloc.col }, p));
    }

    hiddenCircuit.ics.push({
      id: `cic_${alloc.slotIdx + 1}`,
      type: alloc.icType,
      board: alloc.board,
      col: alloc.col,
    });
    const placeHash = computeNetlistFingerprint(hiddenCircuit);
    stepCounter++;
    steps.push({
      stepNumber: stepCounter,
      title: `Place IC ${alloc.icType} at BB${alloc.board + 1} Col ${alloc.col + 1}`,
      phase: 'place_ic',
      narrationHindi: '',
      narrationCaption: '',
      cameraFocus: 'breadboard',
      actions: [{ type: 'place_ic', icType: alloc.icType, board: alloc.board, col: alloc.col }],
    });
    stepMeta.push({
      stepNumber: stepCounter,
      phase: 'place_ic',
      kind: 'place_ic',
      icType: alloc.icType,
      board: alloc.board,
      col: alloc.col,
      expectedNetlistHash: placeHash,
    });

    // VCC (pin 14)
    const vccHole = allocHoleForPin(alloc.board, alloc.col, 14);
    const vccRail = alloc.board === 0 ? 'tp' : 'mp';
    const vccRailHole = `r:${vccRail}:${nearestValidRailCol(alloc.col)}`;
    pushWireStep(
      'power_wire',
      `Wire ${alloc.icType} Pin 14 to +5V`,
      vccHole,
      vccRailHole,
      'red',
      'breadboard',
      alloc.icType,
      [14]
    );

    // GND (pin 7)
    const gndHole = allocHoleForPin(alloc.board, alloc.col, 7);
    const gndRail = alloc.board === 0 ? 'mn' : 'bn';
    const gndRailHole = `r:${gndRail}:${nearestValidRailCol(alloc.col + 6)}`;
    pushWireStep(
      'power_wire',
      `Wire ${alloc.icType} Pin 7 to GND`,
      gndHole,
      gndRailHole,
      'black',
      'breadboard',
      alloc.icType,
      [7]
    );

    // Wire inputs for each allocated gate on this IC
    for (const g of alloc.gates) {
      g.dagNode.children.forEach((child, childIdx) => {
        const destPin = g.inputPins[childIdx];
        const destHole = allocHoleForPin(alloc.board, alloc.col, destPin);
        let srcEndpoint: string;
        let pinsInvolved = [destPin];
        let labelTitle: string;

        if (child.kind === 'var') {
          const swIdx = resolvedInputMap[child.varName!];
          srcEndpoint = `t:s${swIdx}`;
          labelTitle = `Connect ${child.varName} (I${swIdx}) to ${alloc.icType} Pin ${destPin}`;
        } else if (child.kind === 'lit') {
          srcEndpoint = child.litVal === 1 ? 't:vcc0' : 't:gnd0';
          labelTitle = `Connect logic ${child.litVal} to ${alloc.icType} Pin ${destPin}`;
        } else {
          const srcAssign = nodeAssignment.get(child.id)!;
          srcEndpoint = allocHoleForPin(
            srcAssign.ic.board,
            srcAssign.ic.col,
            srcAssign.outputPin
          );
          pinsInvolved = [srcAssign.outputPin, destPin];
          labelTitle = `Wire ${srcAssign.ic.icType} Pin ${srcAssign.outputPin} to ${alloc.icType} Pin ${destPin}`;
        }

        pushWireStep(
          'signal_wire',
          labelTitle,
          srcEndpoint,
          destHole,
          nextSignalColor(),
          'breadboard',
          alloc.icType,
          pinsInvolved
        );
      });
    }
  }

  // Final output wire -> LED O{outputLed}
  if (rootNode.kind === 'var') {
    const swIdx = resolvedInputMap[rootNode.varName!];
    pushWireStep(
      'signal_wire',
      `Connect ${rootNode.varName} (I${swIdx}) to LED O${outputLed}`,
      `t:s${swIdx}`,
      `t:l${outputLed}`,
      'orange',
      'outputs'
    );
  } else if (rootNode.kind === 'lit') {
    pushWireStep(
      'signal_wire',
      `Connect logic ${rootNode.litVal} to LED O${outputLed}`,
      rootNode.litVal === 1 ? 't:vcc0' : 't:gnd0',
      `t:l${outputLed}`,
      'orange',
      'outputs'
    );
  } else {
    const finalAssign = nodeAssignment.get(rootNode.id)!;
    const finalHole = allocHoleForPin(
      finalAssign.ic.board,
      finalAssign.ic.col,
      finalAssign.outputPin
    );
    pushWireStep(
      'signal_wire',
      `Connect ${finalAssign.ic.icType} Pin ${finalAssign.outputPin} to LED O${outputLed}`,
      finalHole,
      `t:l${outputLed}`,
      'orange',
      'outputs',
      finalAssign.ic.icType,
      [finalAssign.outputPin]
    );
  }

  // R3: Dry-run verification on the hidden board across ALL 2^n rows!
  const nVars = orderedVars.length;
  const swList = orderedVars.map((v) => v.swIdx);
  const totalRows = 1 << nVars;
  const baseInputs = {
    sw: new Array(16).fill(0),
    p1: 0,
    p2: 0,
    clk: { c1: 0, c10: 0, c100: 0, c1k: 0, c10k: 0 },
  };
  const sweep = sweepCircuitTruthTable(hiddenCircuit, baseInputs, swList);
  const failingRows: number[] = [];

  for (let mask = 0; mask < totalRows; mask++) {
    const row = sweep.rows[mask];
    const env: Record<string, 0 | 1> = {};
    orderedVars.forEach((v, idx) => {
      env[v.name] = (row?.bits[idx] ? 1 : 0) as 0 | 1;
    });
    const expected = parsed.evalFinal(env);
    const live = row?.ledStates[outputLed];
    if (live !== expected) {
      failingRows.push(mask);
    }
  }

  if (failingRows.length > 0) {
    return {
      ok: false,
      error: `Dry-run verification failed on row(s) ${failingRows.slice(0, 8).join(', ')}.`,
      failingRows,
    };
  }

  // Add verify-phase test_input steps (up to 8 rows so playback stays focused while R3 proved all 2^n)
  const testStepIndices =
    totalRows <= 8
      ? Array.from({ length: totalRows }, (_, i) => i)
      : [0, 1, 2, Math.floor(totalRows / 2), totalRows - 2, totalRows - 1];

  const finalBuildHash = computeNetlistFingerprint(hiddenCircuit);
  for (const mask of testStepIndices) {
    const row = sweep.rows[mask];
    const switches = orderedVars.map((v, idx) => ({
      index: v.swIdx,
      value: (row.bits[idx] ? 1 : 0) as 0 | 1,
    }));
    const label = orderedVars.map((v, idx) => `${v.name}=${row.bits[idx] ? 1 : 0}`).join(', ');
    const expectedOut = row.ledStates[outputLed] === 1 ? 1 : 0;
    stepCounter++;
    steps.push({
      stepNumber: stepCounter,
      title: `Verify ${label} → LED O${outputLed} = ${expectedOut ? 'ON' : 'OFF'}`,
      phase: 'test_input',
      narrationHindi: '',
      narrationCaption: '',
      cameraFocus: 'inputs',
      actions: [{ type: 'set_switches', switches }],
    });
    stepMeta.push({
      stepNumber: stepCounter,
      phase: 'test_input',
      kind: 'set_switches',
      expectedNetlistHash: finalBuildHash,
    });
  }

  const plainExpr = formatAstPlain(parsed.ast);
  return {
    ok: true,
    plan: {
      title: `${parsed.outputName} = ${plainExpr}`,
      titleHindi: `${parsed.outputName} = ${plainExpr} Lab Assembly`,
      equation: plainExpr,
      inputMap: resolvedInputMap,
      outputLed,
      steps,
    },
    stepMeta,
    finalCircuit: hiddenCircuit,
    rowsChecked: totalRows,
  };
}
