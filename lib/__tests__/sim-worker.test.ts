import { describe, expect, it } from 'vitest';
import { LAB_PRESETS, buildPresetCircuit, sweepCircuitTruthTable } from '../circuit-engine';
import { sweepCircuitTruthTableAsync } from '../sim-worker-client';

describe('sim-worker-client parity', () => {
  it('produces identical truth-table sweep results to main-thread sweepCircuitTruthTable', async () => {
    const built = buildPresetCircuit(LAB_PRESETS[0]);
    const switchIndices = [9, 8];

    const syncResult = sweepCircuitTruthTable(built.circuit, built.inputs, switchIndices);
    const asyncResult = await sweepCircuitTruthTableAsync(
      built.circuit,
      built.inputs,
      switchIndices
    );

    expect(asyncResult.rows).toEqual(syncResult.rows);
    expect(asyncResult.gateTraces.map((g) => g.key)).toEqual(
      syncResult.gateTraces.map((g) => g.key)
    );
  });
});
