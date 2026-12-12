import { sweepCircuitTruthTable } from '../circuit-engine';
import type { CircuitState, KitInputs } from '../circuit-types';

export interface SimWorkerRequest {
  id: number;
  circuit: CircuitState;
  inputs: KitInputs;
  switchIndices: number[];
}

export interface SimWorkerResponse {
  id: number;
  result: ReturnType<typeof sweepCircuitTruthTable>;
}

self.addEventListener('message', (event: MessageEvent<SimWorkerRequest>) => {
  const { id, circuit, inputs, switchIndices } = event.data;
  const result = sweepCircuitTruthTable(circuit, inputs, switchIndices);
  const payload: SimWorkerResponse = { id, result };
  self.postMessage(payload);
});
