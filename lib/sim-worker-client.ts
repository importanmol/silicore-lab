import { sweepCircuitTruthTable } from './circuit-engine';
import type { CircuitState, KitInputs } from './circuit-types';
import type { SimWorkerResponse } from './workers/sim.worker';

let workerInstance: Worker | null = null;
let workerFailed = false;
let seq = 0;

function getSimWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./workers/sim.worker.ts', import.meta.url));
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return workerInstance;
}

export function sweepCircuitTruthTableAsync(
  circuit: CircuitState,
  inputs: KitInputs,
  switchIndices: number[]
): Promise<ReturnType<typeof sweepCircuitTruthTable>> {
  const worker = getSimWorker();
  if (!worker) {
    return Promise.resolve(sweepCircuitTruthTable(circuit, inputs, switchIndices));
  }

  const id = ++seq;
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent<SimWorkerResponse>) => {
      if (event.data?.id !== id) return;
      cleanup();
      resolve(event.data.result);
    };
    const onError = () => {
      cleanup();
      workerFailed = true;
      resolve(sweepCircuitTruthTable(circuit, inputs, switchIndices));
    };
    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({ id, circuit, inputs, switchIndices });
  });
}
