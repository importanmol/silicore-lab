// Copyright (c) 2026 Anmol (https://github.com/importanmol) — All Rights Reserved. See LICENSE.
import type {
  CircuitState,
  CircuitWarning,
  GateTraceEntry,
  ICDefinition,
  ICInstance,
  ICType,
  KitInputs,
  LogicFunction,
  LogicLevel,
  SimulationResult,
  WireColorName,
} from './circuit-types';
import { COLS, NEAR_ROWS, holeId, railHoleValid, type BreadboardRow } from './kit-geometry';

export const IC_DEFS: Record<ICType, ICDefinition> = {
  '7400': {
    type: '7400',
    fn: 'NAND',
    title: 'Quad 2-Input NAND',
    shortName: 'NAND',
    eq: 'Y = (A·B)̄',
    partCode: 'SN74LS00N',
    gates: [
      [1, 2, 3],
      [4, 5, 6],
      [9, 10, 8],
      [12, 13, 11],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '7402': {
    type: '7402',
    fn: 'NOR',
    title: 'Quad 2-Input NOR',
    shortName: 'NOR',
    eq: 'Y = (A+B)̄',
    partCode: 'SN74LS02N',
    gates: [
      [2, 3, 1],
      [5, 6, 4],
      [8, 9, 10],
      [11, 12, 13],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '7404': {
    type: '7404',
    fn: 'NOT',
    title: 'Hex Inverter (NOT)',
    shortName: 'NOT',
    eq: 'Y = Ā',
    partCode: 'SN74LS04N',
    gates: [
      [1, 2],
      [3, 4],
      [5, 6],
      [9, 8],
      [11, 10],
      [13, 12],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '7408': {
    type: '7408',
    fn: 'AND',
    title: 'Quad 2-Input AND',
    shortName: 'AND',
    eq: 'Y = A·B',
    partCode: 'SN74LS08N',
    gates: [
      [1, 2, 3],
      [4, 5, 6],
      [9, 10, 8],
      [12, 13, 11],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '7410': {
    type: '7410',
    fn: 'NAND',
    title: 'Triple 3-Input NAND',
    shortName: '3-NAND',
    eq: 'Y = (A·B·C)̄',
    partCode: 'SN74LS10N',
    gates: [
      [1, 2, 13, 12],
      [3, 4, 5, 6],
      [9, 10, 11, 8],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '7411': {
    type: '7411',
    fn: 'AND',
    title: 'Triple 3-Input AND',
    shortName: '3-AND',
    eq: 'Y = A·B·C',
    partCode: 'SN74LS11N',
    gates: [
      [1, 2, 13, 12],
      [3, 4, 5, 6],
      [9, 10, 11, 8],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '7420': {
    type: '7420',
    fn: 'NAND',
    title: 'Dual 4-Input NAND',
    shortName: '4-NAND',
    eq: 'Y = (A·B·C·D)̄',
    partCode: 'SN74LS20N',
    gates: [
      [1, 2, 4, 5, 6],
      [9, 10, 12, 13, 8],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '7432': {
    type: '7432',
    fn: 'OR',
    title: 'Quad 2-Input OR',
    shortName: 'OR',
    eq: 'Y = A+B',
    partCode: 'SN74LS32N',
    gates: [
      [1, 2, 3],
      [4, 5, 6],
      [9, 10, 8],
      [12, 13, 11],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '7486': {
    type: '7486',
    fn: 'XOR',
    title: 'Quad 2-Input XOR',
    shortName: 'XOR',
    eq: 'Y = A⊕B',
    partCode: 'SN74LS86N',
    gates: [
      [1, 2, 3],
      [4, 5, 6],
      [9, 10, 8],
      [12, 13, 11],
    ],
    vccPin: 14,
    gndPin: 7,
  },
  '74266': {
    type: '74266',
    fn: 'XNOR',
    title: 'Quad 2-Input XNOR',
    shortName: 'XNOR',
    eq: 'Y = A⊙B',
    partCode: 'SN74LS266N',
    gates: [
      [1, 2, 3],
      [5, 6, 4],
      [8, 9, 10],
      [12, 13, 11],
    ],
    vccPin: 14,
    gndPin: 7,
  },
};

export const IC_TYPES = Object.keys(IC_DEFS) as ICType[];

export function createInitialInputs(): KitInputs {
  return {
    sw: new Array(16).fill(0),
    p1: 0,
    p2: 0,
    clk: { c1: 0, c10: 0, c100: 0, c1k: 0, c10k: 0 },
  };
}

/**
 * Returns the physical breadboard hole node ID underneath a DIP-14 IC pin.
 * Pin 1..7 sit on near row 'e' (left to right: col + 0 .. col + 6).
 * Pin 8..14 sit on far row 'f' (right to left: col + 6 .. col + 0).
 */
export function icPinNode(ic: Pick<ICInstance, 'board' | 'col'>, pin: number): string {
  if (pin <= 7) {
    return holeId(ic.board, ic.col + pin - 1, 'e');
  }
  return holeId(ic.board, ic.col + (14 - pin), 'f');
}

/**
 * Maps any physical node ID to its electrical breadboard bus / net key.
 */
export function netKey(id: string): string {
  if (id.startsWith('h:')) {
    const [, b, c, r] = id.split(':');
    const isNear = (NEAR_ROWS as readonly string[]).includes(r);
    return `b${b}:c${c}:${isNear ? 'n' : 'f'}`;
  }
  if (id.startsWith('r:')) {
    const [, rail] = id.split(':');
    return `rail:${rail}`;
  }
  if (id.startsWith('t:vcc')) return 'VCC';
  if (id.startsWith('t:gnd') || id.startsWith('t:varg')) return 'GND';
  return id;
}

export function evalLogicFn(fn: LogicFunction, ins: number[]): number {
  switch (fn) {
    case 'AND':
      return ins.every((v) => v === 1) ? 1 : 0;
    case 'NAND':
      return ins.every((v) => v === 1) ? 0 : 1;
    case 'OR':
      return ins.some((v) => v === 1) ? 1 : 0;
    case 'NOR':
      return ins.some((v) => v === 1) ? 0 : 1;
    case 'XOR':
      return ins.reduce((a, v) => a ^ v, 0) === 1 ? 1 : 0;
    case 'XNOR':
      return ins.reduce((a, v) => a ^ v, 0) === 0 ? 1 : 0;
    case 'NOT':
      return ins[0] === 1 ? 0 : 1;
  }
}

function buildUnionFind(wires: CircuitState['wires']) {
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
  for (const w of wires) {
    const a = find(netKey(w.a));
    const b = find(netKey(w.b));
    if (a !== b) parent.set(a, b);
  }
  return find;
}

/**
 * Accurate iterative digital logic simulator for the DL-ADTKP trainer kit.
 * Passing a fresh Map as `gateMemory` guarantees deterministic combinational evaluation;
 * passing a persistent Map allows sequential circuits (SR latches, feedback loops) to retain state.
 */
export function simulateCircuit(
  circuit: CircuitState,
  inputs: KitInputs,
  gateMemory: Map<string, number>
): SimulationResult {
  const find = buildUnionFind(circuit.wires);
  const rootOf = (id: string) => find(netKey(id));

  const vccR = rootOf('t:vcc0');
  const gndR = rootOf('t:gnd0');
  const isShort = vccR === gndR;

  const warnings: CircuitWarning[] = [];
  if (isShort) {
    warnings.push({
      key: 'short',
      level: 'bad',
      msg: '+5V and GND are shorted together. Remove the shorting wire immediately.',
    });
  }

  const sources = new Map<string, number[]>();
  const addSrc = (root: string, v: number) => {
    const list = sources.get(root);
    if (list) list.push(v);
    else sources.set(root, [v]);
  };

  addSrc(vccR, 1);
  addSrc(gndR, 0);

  for (let i = 0; i < 16; i++) {
    addSrc(rootOf(`t:s${i}`), inputs.sw[i] ? 1 : 0);
  }

  addSrc(rootOf('t:p1'), inputs.p1 ? 1 : 0);
  addSrc(rootOf('t:p1n'), inputs.p1 ? 0 : 1);
  addSrc(rootOf('t:p2'), inputs.p2 ? 1 : 0);
  addSrc(rootOf('t:p2n'), inputs.p2 ? 0 : 1);

  addSrc(rootOf('t:clk1'), inputs.clk.c1 ? 1 : 0);
  addSrc(rootOf('t:clk10'), inputs.clk.c10 ? 1 : 0);
  addSrc(rootOf('t:clk100'), inputs.clk.c100 ? 1 : 0);
  addSrc(rootOf('t:clk1k'), inputs.clk.c1k ? 1 : 0);
  addSrc(rootOf('t:clk10k'), inputs.clk.c10k ? 1 : 0);

  const wiredRoots = new Set<string>();
  for (const w of circuit.wires) {
    wiredRoots.add(rootOf(w.a));
    wiredRoots.add(rootOf(w.b));
  }

  interface InternalGate {
    ic: ICInstance;
    gi: number;
    key: string;
    fn: LogicFunction;
    powered: boolean;
    inputPins: number[];
    outputPin: number;
    outNodeId: string;
    inRoots: string[];
    outRoot: string;
  }

  const gates: InternalGate[] = [];
  const drivers = new Map<string, string[]>();
  const icPowerInfo: { ic: ICInstance; powered: boolean; hasVcc: boolean; hasGnd: boolean }[] = [];

  for (const ic of circuit.ics) {
    const def = IC_DEFS[ic.type];
    if (!def) continue;
    const hasVcc = rootOf(icPinNode(ic, def.vccPin)) === vccR;
    const hasGnd = rootOf(icPinNode(ic, def.gndPin)) === gndR;
    const powered = !isShort && hasVcc && hasGnd;
    icPowerInfo.push({ ic, powered, hasVcc, hasGnd });

    def.gates.forEach((pins, gi) => {
      const inputPins = pins.slice(0, -1);
      const outputPin = pins[pins.length - 1];
      const outNodeId = icPinNode(ic, outputPin);
      const outRoot = rootOf(outNodeId);
      const key = `${ic.id}:${gi}`;
      gates.push({
        ic,
        gi,
        key,
        fn: def.fn,
        powered,
        inputPins,
        outputPin,
        outNodeId,
        inRoots: inputPins.map((p) => rootOf(icPinNode(ic, p))),
        outRoot,
      });
      const d = drivers.get(outRoot);
      if (d) d.push(key);
      else drivers.set(outRoot, [key]);
    });
  }

  const resolveNet = (root: string): LogicLevel => {
    let has0 = false;
    let has1 = false;
    const s = sources.get(root);
    if (s) {
      for (const v of s) {
        if (v) has1 = true;
        else has0 = true;
      }
    }
    const d = drivers.get(root);
    if (d) {
      for (const key of d) {
        const o = gateMemory.get(key);
        if (o === undefined) continue;
        if (o) has1 = true;
        else has0 = true;
      }
    }
    if (has0 && has1) return 'X';
    if (has1) return 1;
    if (has0) return 0;
    return undefined;
  };

  // Strict three-valued evaluation (P3: unpowered/floating/contention/unconnected = undefined)
  const strictGateValues = new Map<string, 0 | 1 | undefined>();
  const strictGateReasons = new Map<string, string>();
  const resolveStrictNet = (root: string): LogicLevel => {
    let has0 = false;
    let has1 = false;
    const s = sources.get(root);
    if (s) {
      for (const v of s) {
        if (v) has1 = true;
        else has0 = true;
      }
    }
    const d = drivers.get(root);
    if (d) {
      for (const key of d) {
        const o = strictGateValues.get(key);
        if (o === undefined) continue;
        if (o) has1 = true;
        else has0 = true;
      }
    }
    if (has0 && has1) return 'X';
    if (has1) return 1;
    if (has0) return 0;
    return undefined;
  };

  let converged = false;
  for (let iter = 0; iter < 100; iter++) {
    let changed = false;
    for (const g of gates) {
      if (!g.powered) {
        if (gateMemory.has(g.key)) {
          gateMemory.delete(g.key);
          changed = true;
        }
        strictGateValues.set(g.key, undefined);
        strictGateReasons.set(
          g.key,
          isShort ? '+5V and GND are shorted' : `IC ${g.ic.type} is unpowered (missing +5V or GND)`
        );
        continue;
      }
      // In real 74LS TTL logic, an open/floating input reads as HIGH (1)
      const ins = g.inRoots.map((rt) => {
        const v = resolveNet(rt);
        return v === undefined ? 1 : v === 'X' ? 0 : v;
      });
      const outVal = evalLogicFn(g.fn, ins);
      if (gateMemory.get(g.key) !== outVal) {
        gateMemory.set(g.key, outVal);
        changed = true;
      }

      // Strict three-valued evaluation
      const strictIns: number[] = [];
      let strictReason: string | undefined;
      for (let pi = 0; pi < g.inRoots.length; pi++) {
        const sv = resolveStrictNet(g.inRoots[pi]);
        if (sv === undefined) {
          strictReason = `Floating input on ${g.ic.type} Gate ${g.gi + 1} (Pin ${g.inputPins[pi]})`;
          break;
        }
        if (sv === 'X') {
          strictReason = `Bus contention on ${g.ic.type} Gate ${g.gi + 1} (Pin ${g.inputPins[pi]})`;
          break;
        }
        strictIns.push(sv);
      }
      if (strictReason) {
        if (strictGateValues.get(g.key) !== undefined || !strictGateReasons.has(g.key)) {
          strictGateValues.set(g.key, undefined);
          strictGateReasons.set(g.key, strictReason);
        }
      } else {
        const strictOut = (evalLogicFn(g.fn, strictIns) ? 1 : 0) as 0 | 1;
        if (strictGateValues.get(g.key) !== strictOut) {
          strictGateValues.set(g.key, strictOut);
          strictGateReasons.delete(g.key);
          changed = true;
        }
      }
    }
    if (!changed) {
      converged = true;
      break;
    }
  }

  if (!converged) {
    warnings.push({
      key: 'osc',
      level: 'warn',
      msg: 'Feedback loop did not stabilize (oscillator or race condition).',
    });
  }

  // Output LEDs O0..O15
  const leds: number[] = [];
  const ledStates: LogicLevel[] = [];
  const ledReasons: (string | undefined)[] = [];
  const ledRoots: string[] = [];
  for (let i = 0; i < 16; i++) {
    const rt = rootOf(`t:l${i}`);
    ledRoots.push(rt);
    leds.push(resolveNet(rt) === 1 ? 1 : 0);

    if (isShort) {
      ledStates.push(undefined);
      ledReasons.push('+5V and GND are shorted');
    } else if (!wiredRoots.has(rt)) {
      ledStates.push(undefined);
      ledReasons.push(`LED O${i} is not connected`);
    } else {
      const sv = resolveStrictNet(rt);
      if (sv === 0 || sv === 1) {
        ledStates.push(sv);
        ledReasons.push(undefined);
      } else if (sv === 'X') {
        ledStates.push(undefined);
        ledReasons.push('Bus contention: two outputs driving the same net');
      } else {
        ledStates.push(undefined);
        const drv = drivers.get(rt);
        const drvReason = drv?.map((k) => strictGateReasons.get(k)).find(Boolean);
        ledReasons.push(drvReason ?? `LED O${i} has no active driver (floating)`);
      }
    }
  }

  // 4-Digit BCD Seven-Segment Displays DIS0..DIS3 (A=1, B=2, C=4, D=8)
  const sevenSeg: (number | null)[] = [];
  const bitNames = ['A', 'B', 'C', 'D'] as const;
  for (let d = 0; d < 4; d++) {
    let anyWired = false;
    let val = 0;
    bitNames.forEach((bit, bi) => {
      const rt = rootOf(`t:d${d}:${bit}`);
      if (wiredRoots.has(rt)) anyWired = true;
      if (resolveNet(rt) === 1) val |= 1 << bi;
    });
    sevenSeg.push(anyWired ? val : null);
  }

  // Logic Probe LP socket
  const probeValue = resolveNet(rootOf('t:lp'));

  // Power warnings
  if (!isShort) {
    for (const info of icPowerInfo) {
      if (!info.powered) {
        const missing =
          !info.hasVcc && !info.hasGnd
            ? '+5V (Pin 14) and GND (Pin 7)'
            : !info.hasVcc
              ? '+5V (Pin 14)'
              : 'GND (Pin 7)';
        warnings.push({
          key: `pwr:${info.ic.id}`,
          level: 'warn',
          msg: `IC ${info.ic.type} at BB${info.ic.board + 1} Col ${info.ic.col + 1} is missing ${missing}.`,
          focusNodeId: icPinNode(info.ic, !info.hasVcc ? 14 : 7),
          icId: info.ic.id,
        });
      }
    }
  }

  // Floating used-gate input warnings
  let floatCount = 0;
  for (const g of gates) {
    if (!g.powered) continue;
    const isGateUsed = wiredRoots.has(g.outRoot) || g.inRoots.some((r) => wiredRoots.has(r));
    if (!isGateUsed) continue;
    const floatPinIdx = g.inRoots.findIndex((r) => resolveNet(r) === undefined);
    if (floatPinIdx >= 0 && floatCount < 4) {
      floatCount++;
      warnings.push({
        key: `flt:${g.key}`,
        level: 'warn',
        msg: `${g.ic.type} Gate ${g.gi + 1} (Pin ${g.inputPins[floatPinIdx]}) has a floating input (TTL defaults to 1).`,
        focusNodeId: icPinNode(g.ic, g.inputPins[floatPinIdx]),
        icId: g.ic.id,
      });
    }
  }

  // Bus contention / clash check
  const fought = new Set<string>();
  for (const root of new Set([...sources.keys(), ...drivers.keys()])) {
    if (!isShort && resolveNet(root) === 'X' && !fought.has(root) && fought.size < 3) {
      fought.add(root);
      const drvKey = drivers.get(root)?.[0];
      const drvGate = drvKey ? gates.find((g) => g.key === drvKey) : undefined;
      warnings.push({
        key: `clash:${root}`,
        level: 'bad',
        msg: 'Bus contention: two outputs are driving the same wire to opposite logic levels.',
        focusNodeId: drvGate?.outNodeId,
        icId: drvGate?.ic.id,
      });
    }
  }

  // Gate traces for step-by-step truth table annotation
  const gateTraces: GateTraceEntry[] = gates
    .filter((g) => wiredRoots.has(g.outRoot) || g.inRoots.some((r) => wiredRoots.has(r)))
    .map((g) => {
      const connectedLeds: number[] = [];
      for (let i = 0; i < 16; i++) {
        if (wiredRoots.has(ledRoots[i]) && ledRoots[i] === g.outRoot) {
          connectedLeds.push(i);
        }
      }
      const rawVal = gateMemory.get(g.key);
      const strictVal = strictGateValues.get(g.key);
      return {
        key: g.key,
        icId: g.ic.id,
        icType: g.ic.type,
        fn: g.fn,
        board: g.ic.board,
        col: g.ic.col,
        gateIndex: g.gi,
        inputPins: g.inputPins,
        outputPin: g.outputPin,
        outNodeId: g.outNodeId,
        powered: g.powered,
        value: rawVal === 0 || rawVal === 1 ? rawVal : undefined,
        strictValue: strictVal === 0 || strictVal === 1 ? strictVal : undefined,
        reason: strictGateReasons.get(g.key),
        connectedLeds,
      };
    });

  return {
    leds,
    ledStates,
    ledReasons,
    sevenSeg,
    probeValue,
    warnings,
    gateTraces,
    netValue: (id: string) => resolveNet(rootOf(id)),
  };
}

/**
 * Returns sorted lists of switch indices (0..15) and LED indices (0..15) wired in the circuit.
 * Uses natural ascending order (I0, I1, I2, ... I10) per P4.
 */
export function getWiredIO(circuit: CircuitState): { ins: number[]; outs: number[] } {
  const ins = new Set<number>();
  const outs = new Set<number>();
  for (const w of circuit.wires) {
    for (const id of [w.a, w.b]) {
      const mIn = /^t:s(\d+)$/.exec(id);
      if (mIn) ins.add(Number(mIn[1]));
      const mOut = /^t:l(\d+)$/.exec(id);
      if (mOut) outs.add(Number(mOut[1]));
    }
  }
  return {
    ins: [...ins].sort((a, b) => a - b),
    outs: [...outs].sort((a, b) => a - b),
  };
}

/**
 * Detects connected switches and LEDs in manual mode by tracing electrical nets:
 * - Inputs: switches whose net reaches at least one IC input pin or an output terminal.
 * - Outputs: LEDs whose net is driven by a gate output or a switch.
 */
export function detectConnectedIO(circuit: CircuitState): {
  ins: number[];
  outs: number[];
  deadEndIns: number[];
  unloadedGateOutputs: { icId: string; icType: ICType; pin: number; nodeId: string }[];
} {
  const find = buildUnionFind(circuit.wires);
  const rootOf = (id: string) => find(netKey(id));

  const wiredRoots = new Set<string>();
  for (const w of circuit.wires) {
    wiredRoots.add(rootOf(w.a));
    wiredRoots.add(rootOf(w.b));
  }

  const gateInputRoots = new Set<string>();
  const gateOutputRoots = new Set<string>();
  const gateOutputs: { icId: string; icType: ICType; pin: number; nodeId: string; root: string; inRoots: string[] }[] = [];

  for (const ic of circuit.ics) {
    const def = IC_DEFS[ic.type];
    if (!def) continue;
    for (const pins of def.gates) {
      const inPins = pins.slice(0, -1);
      const outPin = pins[pins.length - 1];
      const inRoots = inPins.map((p) => rootOf(icPinNode(ic, p)));
      for (const r of inRoots) gateInputRoots.add(r);
      const outNodeId = icPinNode(ic, outPin);
      const outRoot = rootOf(outNodeId);
      gateOutputRoots.add(outRoot);
      gateOutputs.push({ icId: ic.id, icType: ic.type, pin: outPin, nodeId: outNodeId, root: outRoot, inRoots });
    }
  }

  const outputRoots = new Set<string>();
  const outs: number[] = [];
  const switchRoots = new Set<string>();
  for (let i = 0; i < 16; i++) {
    const swR = rootOf(`t:s${i}`);
    if (wiredRoots.has(swR)) switchRoots.add(swR);
  }

  for (let i = 0; i < 16; i++) {
    const lR = rootOf(`t:l${i}`);
    if (!wiredRoots.has(lR)) continue;
    outputRoots.add(lR);
    if (gateOutputRoots.has(lR) || switchRoots.has(lR)) {
      outs.push(i);
    }
  }
  for (let d = 0; d < 4; d++) {
    for (const bit of ['A', 'B', 'C', 'D']) {
      const dR = rootOf(`t:d${d}:${bit}`);
      if (wiredRoots.has(dR)) outputRoots.add(dR);
    }
  }

  const ins: number[] = [];
  const deadEndIns: number[] = [];
  for (let i = 0; i < 16; i++) {
    const swR = rootOf(`t:s${i}`);
    if (!wiredRoots.has(swR)) continue;
    if (gateInputRoots.has(swR) || outputRoots.has(swR)) {
      ins.push(i);
    } else {
      deadEndIns.push(i);
    }
  }

  const unloadedGateOutputs = gateOutputs
    .filter(
      (g) =>
        (wiredRoots.has(g.root) || g.inRoots.some((r) => wiredRoots.has(r))) &&
        !gateInputRoots.has(g.root) &&
        !outputRoots.has(g.root)
    )
    .map(({ icId, icType, pin, nodeId }) => ({ icId, icType, pin, nodeId }));

  return { ins, outs, deadEndIns, unloadedGateOutputs };
}

export interface CircuitSweepRow {
  mask: number;
  bits: number[];
  leds: number[];
  ledStates: LogicLevel[];
  ledReasons: (string | undefined)[];
  gateValues: Record<string, 0 | 1 | undefined>;
  strictGateValues: Record<string, 0 | 1 | undefined>;
}

/**
 * Deterministically sweeps all 2^N combinations for `switchIndices` using a clean
 * combinational state per row so every input combination produces 100% accurate output.
 */
export function sweepCircuitTruthTable(
  circuit: CircuitState,
  baseInputs: KitInputs,
  switchIndices: number[]
): { rows: CircuitSweepRow[]; gateTraces: GateTraceEntry[] } {
  const n = switchIndices.length;
  const rows: CircuitSweepRow[] = [];
  let latestTraces: GateTraceEntry[] = [];

  for (let mask = 0; mask < 1 << n; mask++) {
    const sw = baseInputs.sw.slice();
    const bits: number[] = [];
    for (let j = 0; j < n; j++) {
      const bit = (mask >> (n - 1 - j)) & 1;
      bits.push(bit);
      sw[switchIndices[j]] = bit;
    }
    const freshMem = new Map<string, number>();
    const res = simulateCircuit(circuit, { ...baseInputs, sw }, freshMem);
    if (mask === 0) latestTraces = res.gateTraces;

    const gateValues: Record<string, 0 | 1 | undefined> = {};
    const strictGateValues: Record<string, 0 | 1 | undefined> = {};
    for (const gt of res.gateTraces) {
      gateValues[gt.key] = gt.value;
      strictGateValues[gt.key] = gt.strictValue;
    }
    rows.push({
      mask,
      bits,
      leds: res.leds,
      ledStates: res.ledStates,
      ledReasons: res.ledReasons,
      gateValues,
      strictGateValues,
    });
  }

  return { rows, gateTraces: latestTraces };
}

export function getOccupiedICPinNodes(circuit: CircuitState): Set<string> {
  const set = new Set<string>();
  for (const ic of circuit.ics) {
    for (let p = 1; p <= 14; p++) {
      set.add(icPinNode(ic, p));
    }
  }
  return set;
}

export function validateICPlacement(
  circuit: CircuitState,
  board: 0 | 1,
  col: number
): string | null {
  if (col < 0 || col > COLS - 7) {
    return 'IC does not fit inside columns 1–60.';
  }
  for (const ic of circuit.ics) {
    if (ic.board === board && col <= ic.col + 6 && col + 6 >= ic.col) {
      return `Overlaps existing ${ic.type} on BB${board + 1} at column ${ic.col + 1}.`;
    }
  }
  for (const w of circuit.wires) {
    for (const id of [w.a, w.b]) {
      const m = /^h:([01]):(\d+):([ef])$/.exec(id);
      if (m && Number(m[1]) === board) {
        const c = Number(m[2]);
        if (c >= col && c <= col + 6) {
          return `Hole BB${board + 1} ${c + 1}${m[3]} has a jumper wire. Move it first.`;
        }
      }
    }
  }
  return null;
}

/** Snaps any rail column to the nearest valid rail hole column */
export function nearestValidRailCol(col: number): number {
  const clamped = Math.max(2, Math.min(57, col));
  if (railHoleValid(clamped)) return clamped;
  return railHoleValid(clamped - 1) ? clamped - 1 : clamped + 1;
}

export interface PresetDefinition {
  id: string;
  name: string;
  subtitle: string;
  equation: string;
  inputMap: Record<string, number>;
  outputLed: number;
  initialSwitches: Record<number, 0 | 1>;
  ics: { type: ICType; board: 0 | 1; col: number }[];
  wires: { a: string; b: string; color: WireColorName }[];
}

export const LAB_PRESETS: PresetDefinition[] = [
  {
    id: 'nor_7432_7404',
    name: 'NOR Gate (7432 OR + 7404 NOT)',
    subtitle: 'I9, I8 → 7432 Pin 3 → 7404 Pin 2 → LED O9',
    equation: 'NOT(A + B)',
    inputMap: { A: 9, B: 8 },
    outputLed: 9,
    initialSwitches: { 9: 0, 8: 0 },
    ics: [
      { type: '7432', board: 0, col: 12 },
      { type: '7404', board: 0, col: 28 },
    ],
    wires: [
      { a: 't:vcc0', b: 'r:tp:20', color: 'red' },
      { a: 't:gnd0', b: 'r:mn:24', color: 'black' },
      { a: 'h:0:12:i', b: 'r:tp:12', color: 'red' },
      { a: 'h:0:18:b', b: 'r:mn:18', color: 'black' },
      { a: 'h:0:28:i', b: 'r:tp:28', color: 'red' },
      { a: 'h:0:34:b', b: 'r:mn:34', color: 'black' },
      { a: 't:s9', b: 'h:0:12:c', color: 'blue' },
      { a: 't:s8', b: 'h:0:13:c', color: 'green' },
      { a: 'h:0:14:d', b: 'h:0:28:d', color: 'yellow' },
      { a: 'h:0:29:c', b: 't:l9', color: 'orange' },
    ],
  },
  {
    id: 'half_adder',
    name: 'Half Adder (7486 XOR + 7408 AND)',
    subtitle: 'Sum S = A ⊕ B on O0, Carry C = A·B on O1',
    equation: 'A ⊕ B',
    inputMap: { A: 1, B: 0 },
    outputLed: 0,
    initialSwitches: { 1: 1, 0: 0 },
    ics: [
      { type: '7486', board: 0, col: 10 },
      { type: '7408', board: 0, col: 26 },
    ],
    wires: [
      { a: 't:vcc0', b: 'r:tp:20', color: 'red' },
      { a: 't:gnd0', b: 'r:mn:24', color: 'black' },
      { a: 'h:0:10:i', b: 'r:tp:10', color: 'red' },
      { a: 'h:0:16:b', b: 'r:mn:16', color: 'black' },
      { a: 'h:0:26:i', b: 'r:tp:26', color: 'red' },
      { a: 'h:0:32:b', b: 'r:mn:32', color: 'black' },
      { a: 't:s1', b: 'h:0:10:c', color: 'yellow' },
      { a: 't:s0', b: 'h:0:11:c', color: 'green' },
      { a: 'h:0:10:a', b: 'h:0:26:a', color: 'yellow' },
      { a: 'h:0:11:b', b: 'h:0:27:b', color: 'green' },
      { a: 'h:0:12:d', b: 't:l0', color: 'orange' },
      { a: 'h:0:28:d', b: 't:l1', color: 'blue' },
    ],
  },
  {
    id: 'xor_4nand',
    name: 'XOR Using 4 NAND Gates (7400)',
    subtitle: 'Universal gate synthesis on a single SN74LS00N',
    equation: 'A ⊕ B',
    inputMap: { A: 1, B: 0 },
    outputLed: 0,
    initialSwitches: { 1: 1, 0: 0 },
    ics: [{ type: '7400', board: 0, col: 20 }],
    wires: [
      { a: 't:vcc0', b: 'r:tp:20', color: 'red' },
      { a: 't:gnd0', b: 'r:mn:26', color: 'black' },
      { a: 'h:0:20:i', b: 'r:tp:20', color: 'red' },
      { a: 'h:0:26:b', b: 'r:mn:26', color: 'black' },
      { a: 't:s1', b: 'h:0:20:c', color: 'yellow' },
      { a: 'h:0:20:a', b: 'h:0:23:a', color: 'yellow' },
      { a: 't:s0', b: 'h:0:21:c', color: 'green' },
      { a: 'h:0:21:b', b: 'h:0:24:h', color: 'green' },
      { a: 'h:0:22:d', b: 'h:0:24:d', color: 'blue' },
      { a: 'h:0:22:b', b: 'h:0:25:h', color: 'blue' },
      { a: 'h:0:25:c', b: 'h:0:22:h', color: 'purple' },
      { a: 'h:0:26:h', b: 'h:0:21:h', color: 'white' },
      { a: 'h:0:23:h', b: 't:l0', color: 'orange' },
    ],
  },
  {
    id: 'demorgan_1',
    name: "De Morgan's Law: (A+B)̄ = Ā·B̄",
    subtitle: 'Compare LHS on O9 (7432+7404) vs RHS on O8 (7404+7408)',
    equation: 'NOT(A + B)',
    inputMap: { A: 9, B: 8 },
    outputLed: 9,
    initialSwitches: { 9: 0, 8: 0 },
    ics: [
      { type: '7432', board: 0, col: 10 },
      { type: '7404', board: 0, col: 24 },
      { type: '7408', board: 0, col: 38 },
    ],
    wires: [
      { a: 't:vcc0', b: 'r:tp:20', color: 'red' },
      { a: 't:gnd0', b: 'r:mn:24', color: 'black' },
      // Power all 3 ICs
      { a: 'h:0:10:i', b: 'r:tp:10', color: 'red' },
      { a: 'h:0:16:b', b: 'r:mn:16', color: 'black' },
      { a: 'h:0:24:i', b: 'r:tp:24', color: 'red' },
      { a: 'h:0:30:b', b: 'r:mn:30', color: 'black' },
      { a: 'h:0:38:i', b: 'r:tp:38', color: 'red' },
      { a: 'h:0:44:b', b: 'r:mn:44', color: 'black' },
      // Inputs A=I9, B=I8 to 7432 (1,2)
      { a: 't:s9', b: 'h:0:10:c', color: 'blue' },
      { a: 't:s8', b: 'h:0:11:c', color: 'green' },
      // LHS: 7432 pin 3 -> 7404 pin 1 -> 7404 pin 2 -> O9
      { a: 'h:0:12:d', b: 'h:0:24:d', color: 'yellow' },
      { a: 'h:0:25:c', b: 't:l9', color: 'orange' },
      // RHS: A -> 7404 pin 3 -> pin 4 -> 7408 pin 1
      { a: 'h:0:10:a', b: 'h:0:26:a', color: 'blue' },
      { a: 'h:0:27:d', b: 'h:0:38:d', color: 'purple' },
      // B -> 7404 pin 5 -> pin 6 -> 7408 pin 2
      { a: 'h:0:11:b', b: 'h:0:28:b', color: 'green' },
      { a: 'h:0:29:d', b: 'h:0:39:d', color: 'white' },
      // 7408 pin 3 -> O8
      { a: 'h:0:40:c', b: 't:l8', color: 'orange' },
    ],
  },
  {
    id: 'bcd_7seg',
    name: 'BCD to 7-Segment Live Display',
    subtitle: 'Switches I3..I0 drive 7-Segment DIS0 (0–9)',
    equation: 'A + B + C + D',
    inputMap: { A: 0, B: 1, C: 2, D: 3 },
    outputLed: 0,
    initialSwitches: { 3: 0, 2: 1, 1: 0, 0: 1 },
    ics: [],
    wires: [
      { a: 't:s0', b: 't:d0:A', color: 'yellow' },
      { a: 't:s1', b: 't:d0:B', color: 'green' },
      { a: 't:s2', b: 't:d0:C', color: 'blue' },
      { a: 't:s3', b: 't:d0:D', color: 'orange' },
      { a: 't:s0', b: 't:l0', color: 'yellow' },
      { a: 't:s1', b: 't:l1', color: 'green' },
      { a: 't:s2', b: 't:l2', color: 'blue' },
      { a: 't:s3', b: 't:l3', color: 'orange' },
    ],
  },
];

let nextUid = 1;
export function genId(prefix = 'o'): string {
  return `${prefix}${nextUid++}`;
}

export function buildPresetCircuit(preset: PresetDefinition): {
  circuit: CircuitState;
  inputs: KitInputs;
} {
  const inputs = createInitialInputs();
  for (const [idx, val] of Object.entries(preset.initialSwitches)) {
    inputs.sw[Number(idx)] = val;
  }
  const circuit: CircuitState = {
    ics: preset.ics.map((ic) => ({
      id: genId('ic'),
      type: ic.type,
      board: ic.board,
      col: ic.col,
    })),
    wires: preset.wires.map((w) => ({
      id: genId('w'),
      a: w.a,
      b: w.b,
      color: w.color,
    })),
  };
  return { circuit, inputs };
}

export function pinoutLabels(type: ICType): Record<number, string> {
  const def = IC_DEFS[type];
  const labels: Record<number, string> = {
    [def.gndPin]: 'GND',
    [def.vccPin]: 'VCC',
  };
  def.gates.forEach((pins, gi) => {
    const numInputs = pins.length - 1;
    pins.forEach((pin, idx) => {
      if (idx === numInputs) {
        labels[pin] = `${gi + 1}Y`;
      } else {
        labels[pin] = `${gi + 1}${numInputs === 1 ? 'A' : 'ABCD'[idx]}`;
      }
    });
  });
  for (let p = 1; p <= 14; p++) {
    if (!labels[p]) labels[p] = 'NC';
  }
  return labels;
}

export function isBreadboardRow(r: string): r is BreadboardRow {
  return ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].includes(r);
}
