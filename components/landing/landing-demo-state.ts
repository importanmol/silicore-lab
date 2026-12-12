export const DEMO_ROWS: ReadonlyArray<readonly [0 | 1, 0 | 1]> = [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
];

type DemoListener = (a: 0 | 1, b: 0 | 1, y: 0 | 1) => void;

let currentRowIndex = 1;
const listeners = new Set<DemoListener>();

export function getCurrentDemoState(): { rowIndex: number; a: 0 | 1; b: 0 | 1; y: 0 | 1 } {
  const [a, b] = DEMO_ROWS[currentRowIndex];
  const y = (a | b) as 0 | 1;
  return { rowIndex: currentRowIndex, a, b, y };
}

export function setCurrentDemoRow(idx: number): void {
  currentRowIndex = ((idx % DEMO_ROWS.length) + DEMO_ROWS.length) % DEMO_ROWS.length;
  const [a, b] = DEMO_ROWS[currentRowIndex];
  const y = (a | b) as 0 | 1;
  for (const l of listeners) {
    l(a, b, y);
  }
}

export function subscribeDemoState(listener: DemoListener): () => void {
  listeners.add(listener);
  const { a, b, y } = getCurrentDemoState();
  listener(a, b, y);
  return () => {
    listeners.delete(listener);
  };
}
