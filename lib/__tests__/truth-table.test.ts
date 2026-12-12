import { describe, expect, it } from 'vitest';
import {
  LAB_PRESETS,
  buildPresetCircuit,
  createInitialInputs,
  detectConnectedIO,
  icPinNode,
} from '../circuit-engine';
import type { CircuitState, ICType } from '../circuit-types';
import {
  buildOrderedInputs,
  buildTruthTableModel,
  deriveNetlistBooleanExpression,
  naturalCompareName,
} from '../truth-table';

function buildSingleGateCircuit(icType: ICType, outLed = 0): CircuitState {
  const isNot = icType === '7404';
  const ic = { id: 'ic1', type: icType, board: 0 as const, col: 10 };
  const wires: CircuitState['wires'] = [
    { id: 'w1', a: 't:vcc0', b: icPinNode(ic, 14), color: 'red' },
    { id: 'w2', a: 't:gnd0', b: icPinNode(ic, 7), color: 'black' },
    { id: 'w3', a: 't:s0', b: icPinNode(ic, 1), color: 'blue' },
  ];
  if (isNot) {
    wires.push({ id: 'w4', a: icPinNode(ic, 2), b: `t:l${outLed}`, color: 'orange' });
  } else {
    wires.push({ id: 'w4', a: 't:s1', b: icPinNode(ic, 2), color: 'green' });
    wires.push({ id: 'w5', a: icPinNode(ic, 3), b: `t:l${outLed}`, color: 'orange' });
  }
  return { ics: [ic], wires };
}

describe('Truth Table Accuracy (P1-P4)', () => {
  it('uses natural sort so I2 comes before I10', () => {
    expect(naturalCompareName('I2', 'I10')).toBeLessThan(0);
    const ordered = buildOrderedInputs(['I10', 'I2', 'I0'], { I10: 10, I2: 2, I0: 0 });
    expect(ordered.map((v) => v.name)).toEqual(['I0', 'I2', 'I10']);
    expect(ordered[0].isMsb).toBe(true);
    expect(ordered[ordered.length - 1].isLsb).toBe(true);
  });

  it('verifies all golden single-gate circuits against equations', () => {
    const cases: { ic: ICType; eq: string; inputMap: Record<string, number> }[] = [
      { ic: '7404', eq: 'NOT(A)', inputMap: { A: 0 } },
      { ic: '7408', eq: 'A · B', inputMap: { A: 0, B: 1 } },
      { ic: '7432', eq: 'A + B', inputMap: { A: 0, B: 1 } },
      { ic: '7400', eq: 'NOT(A · B)', inputMap: { A: 0, B: 1 } },
      { ic: '7402', eq: 'NOT(A + B)', inputMap: { A: 1, B: 2 } }, // 7402 gate 1: pins 2,3 -> 1
      { ic: '7486', eq: 'A ⊕ B', inputMap: { A: 0, B: 1 } },
      { ic: '74266', eq: 'A ⊙ B', inputMap: { A: 0, B: 1 } },
    ];

    for (const c of cases) {
      let circuit: CircuitState;
      if (c.ic === '7402') {
        const ic = { id: 'ic1', type: '7402' as const, board: 0 as const, col: 10 };
        circuit = {
          ics: [ic],
          wires: [
            { id: 'w1', a: 't:vcc0', b: icPinNode(ic, 14), color: 'red' },
            { id: 'w2', a: 't:gnd0', b: icPinNode(ic, 7), color: 'black' },
            { id: 'w3', a: 't:s1', b: icPinNode(ic, 2), color: 'blue' },
            { id: 'w4', a: 't:s2', b: icPinNode(ic, 3), color: 'green' },
            { id: 'w5', a: icPinNode(ic, 1), b: 't:l0', color: 'orange' },
          ],
        };
      } else {
        circuit = buildSingleGateCircuit(c.ic, 0);
      }

      const model = buildTruthTableModel({
        circuit,
        inputs: createInitialInputs(),
        equation: c.eq,
        inputMap: c.inputMap,
        outputLed: 0,
      });

      expect(model.mismatchRows).toEqual([]);
      expect(model.hasUndefined).toBe(false);
      expect(model.rows.every((r) => r.status === 'ok')).toBe(true);
    }
  });

  it('verifies preset multi-IC circuits (NOR, Half Adder, 4-NAND XOR, De Morgan)', () => {
    for (const id of ['nor_7432_7404', 'half_adder', 'xor_4nand', 'demorgan_1']) {
      const preset = LAB_PRESETS.find((p) => p.id === id)!;
      const { circuit, inputs } = buildPresetCircuit(preset);
      const model = buildTruthTableModel({
        circuit,
        inputs,
        equation: preset.equation,
        inputMap: preset.inputMap,
        outputLed: preset.outputLed,
      });
      expect(model.mismatchRows).toEqual([]);
      expect(model.hasUndefined).toBe(false);
    }
  });

  it('never displays undefined as 0 or 1 when IC is unpowered, floating, or LED disconnected', () => {
    const base = buildSingleGateCircuit('7408', 0);

    // 1. Remove VCC wire
    const noVcc: CircuitState = {
      ...base,
      wires: base.wires.filter((w) => w.a !== 't:vcc0'),
    };
    const m1 = buildTruthTableModel({
      circuit: noVcc,
      inputs: createInitialInputs(),
      equation: 'A · B',
      inputMap: { A: 0, B: 1 },
      outputLed: 0,
    });
    expect(m1.hasUndefined).toBe(true);
    expect(m1.rows.every((r) => r.liveFinal === undefined)).toBe(true);
    expect(m1.rows[0].liveReason).toMatch(/unpowered|missing \+5V/i);
    expect(m1.mismatchRows).toEqual([0, 1, 2, 3]);

    // 2. Floating input (remove B wire)
    const floatingIn: CircuitState = {
      ...base,
      wires: base.wires.filter((w) => w.a !== 't:s1'),
    };
    const m2 = buildTruthTableModel({
      circuit: floatingIn,
      inputs: createInitialInputs(),
      equation: 'A · B',
      inputMap: { A: 0, B: 1 },
      outputLed: 0,
    });
    expect(m2.hasUndefined).toBe(true);
    expect(m2.rows.every((r) => r.liveFinal === undefined)).toBe(true);
    expect(m2.rows[0].liveReason).toMatch(/floating input/i);

    // 3. Unconnected LED
    const noLed: CircuitState = {
      ...base,
      wires: base.wires.filter((w) => w.b !== 't:l0'),
    };
    const m3 = buildTruthTableModel({
      circuit: noLed,
      inputs: createInitialInputs(),
      equation: 'A · B',
      inputMap: { A: 0, B: 1 },
      outputLed: 0,
    });
    expect(m3.hasUndefined).toBe(true);
    expect(m3.rows.every((r) => r.liveFinal === undefined)).toBe(true);
    expect(m3.rows[0].liveReason).toMatch(/not connected/i);

    // 4. Bus contention (two gate outputs shorted to same LED)
    const ic = base.ics[0];
    const contention: CircuitState = {
      ...base,
      wires: [
        ...base.wires,
        { id: 'w6', a: 't:s0', b: icPinNode(ic, 4), color: 'blue' },
        { id: 'w7', a: 't:vcc0', b: icPinNode(ic, 5), color: 'red' },
        { id: 'w8', a: icPinNode(ic, 6), b: 't:l0', color: 'purple' },
      ],
    };
    const m4 = buildTruthTableModel({
      circuit: contention,
      inputs: createInitialInputs(),
      equation: 'A · B',
      inputMap: { A: 0, B: 1 },
      outputLed: 0,
    });
    expect(m4.rows.some((r) => r.liveFinal === undefined && /contention/i.test(r.liveReason ?? ''))).toBe(
      true
    );
  });

  it('auto-detects connected I/O, dead-end switches, and derives Boolean expression in manual mode', () => {
    const circuit = buildSingleGateCircuit('7408', 0);
    // Add a dead-end switch I7 wired to an empty hole
    const withDeadEnd: CircuitState = {
      ...circuit,
      wires: [...circuit.wires, { id: 'w_dead', a: 't:s7', b: 'h:1:5:a', color: 'white' }],
    };

    const io = detectConnectedIO(withDeadEnd);
    expect(io.ins).toEqual([0, 1]);
    expect(io.outs).toEqual([0]);
    expect(io.deadEndIns).toEqual([7]);

    const inputs = createInitialInputs();
    inputs.sw[0] = 1;
    inputs.sw[1] = 0;
    const swBefore = inputs.sw.slice();

    const manualModel = buildTruthTableModel({
      circuit: withDeadEnd,
      inputs,
      equation: '',
      inputMap: {},
      outputLed: 0,
    });

    // Real board switches were never mutated during sweep
    expect(inputs.sw).toEqual(swBefore);
    expect(manualModel.mode).toBe('manual');
    expect(manualModel.activeVars.map((v) => v.name)).toEqual(['I0', 'I1']);
    expect(manualModel.derivedExpression).toBe('I0 · I1');
    expect(manualModel.rows.map((r) => r.liveFinal)).toEqual([0, 0, 0, 1]);
  });

  it('derives netlist expression for NOR preset', () => {
    const preset = LAB_PRESETS.find((p) => p.id === 'nor_7432_7404')!;
    const { circuit } = buildPresetCircuit(preset);
    const expr = deriveNetlistBooleanExpression(circuit, 9, { 9: 'A', 8: 'B' });
    expect(expr).toBe('NOT(A + B)');
  });
});
