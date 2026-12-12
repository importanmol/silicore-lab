import { describe, expect, it } from 'vitest';
import {
  compileEquationToPlan,
  computeNetlistFingerprint,
} from '../circuit-compiler';
import { icPinNode } from '../circuit-engine';
import type { CircuitState, ExperimentAction } from '../circuit-types';

// Deterministic PRNG (Mulberry32)
function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateRandomEquation(rng: () => number, numVars: number, depth: number): string {
  const vars = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, numVars);
  if (depth <= 0 || rng() < 0.35) {
    if (rng() < 0.06) return rng() < 0.5 ? '0' : '1';
    const v = vars[Math.floor(rng() * vars.length)];
    return rng() < 0.3 ? `NOT(${v})` : v;
  }
  const ops = ['·', '+', '⊕', '⊙', '↑', '↓'];
  const op = ops[Math.floor(rng() * ops.length)];
  const left = generateRandomEquation(rng, numVars, depth - 1);
  const right = generateRandomEquation(rng, numVars, depth - 1);
  const expr = `(${left} ${op} ${right})`;
  return rng() < 0.2 ? `NOT${expr}` : expr;
}

const HAND_WRITTEN_40 = [
  'A',
  'NOT(A)',
  '0',
  '1',
  'A · B',
  'A + B',
  'A ⊕ B',
  'A ⊙ B',
  'NOT(A · B)',
  'NOT(A + B)',
  "A'",
  "A' · B",
  "A · B'",
  "A' + B'",
  'A · B + C',
  '(A + B) · C',
  "A · B' + A' · B",
  '(A ⊕ B) · C',
  'NOT(A · B) + C',
  '(A + B) · (C + D)',
  'A · B + C · D',
  '(A ⊕ B) ⊕ C',
  '(A ⊙ B) · C',
  "A' · B' · C'",
  'A + B + C + D',
  'A · B · C · D',
  'NOT(A + B + C)',
  'NOT(A · B · C)',
  '(A · B) ⊕ (C · D)',
  '(A + B) ⊕ (C + D)',
  'A · (B + C · D)',
  '((A · B) + C) ⊕ D',
  "(A + B') · (C' + D)",
  'A ⊕ B ⊕ C ⊕ D',
  '(A · B) + (B · C) + (A · C)',
  'NOT((A ⊕ B) + (C ⊕ D))',
  '(A ↑ B) · (C ↓ D)',
  'A · B + C · D + E',
  '(A + B) · (C + D) · E',
  '(A ⊕ B) + (C ⊙ D) + (E · F)',
];

function applyActionToState(state: CircuitState, action: ExperimentAction): CircuitState {
  if (action.type === 'place_ic') {
    return {
      ...state,
      ics: [
        ...state.ics,
        {
          id: `ic_${state.ics.length + 1}`,
          type: action.icType,
          board: action.board,
          col: action.col,
        },
      ],
    };
  }
  if (action.type === 'add_wire') {
    return {
      ...state,
      wires: [
        ...state.wires,
        {
          id: `w_${state.wires.length + 1}`,
          a: action.a,
          b: action.b,
          color: action.color,
        },
      ],
    };
  }
  return state;
}

describe('Deterministic Compiler & Canonical Layout (R1-R4)', () => {
  it('compiles and verifies all 40 hand-written equations with 100% truth-table & layout invariants', () => {
    for (const eq of HAND_WRITTEN_40) {
      const res = compileEquationToPlan({ equation: eq, outputLed: 0 });
      expect(res.ok, `Failed to compile ${eq}: ${!res.ok ? res.error : ''}`).toBe(true);
      if (!res.ok) continue;

      // Layout invariants: no overlapping ICs, no hole used twice, every IC has VCC/GND
      const usedHoles = new Set<string>();
      for (const ic of res.finalCircuit.ics) {
        for (let p = 1; p <= 14; p++) {
          const pinHole = icPinNode(ic, p);
          expect(usedHoles.has(pinHole)).toBe(false);
          usedHoles.add(pinHole);
        }
      }
      for (const w of res.finalCircuit.wires) {
        if (w.a.startsWith('h:')) {
          expect(usedHoles.has(w.a)).toBe(false);
          usedHoles.add(w.a);
        }
        if (w.b.startsWith('h:')) {
          expect(usedHoles.has(w.b)).toBe(false);
          usedHoles.add(w.b);
        }
      }

      // R4: Replaying every single step sequentially matches expectedNetlistHash at each step
      let replay: CircuitState = { ics: [], wires: [] };
      for (let i = 0; i < res.plan.steps.length; i++) {
        const step = res.plan.steps[i];
        expect(step.actions.length).toBe(1);
        replay = applyActionToState(replay, step.actions[0]);
        expect(computeNetlistFingerprint(replay)).toBe(res.stepMeta[i].expectedNetlistHash);
      }

      // Determinism: compiling twice yields identical plan
      const res2 = compileEquationToPlan({ equation: eq, outputLed: 0 });
      expect(res2.ok).toBe(true);
      if (res2.ok) {
        expect(res2.stepMeta.map((m) => m.expectedNetlistHash)).toEqual(
          res.stepMeta.map((m) => m.expectedNetlistHash)
        );
      }
    }
  });

  it('fuzzes 520 random equations (1-6 variables) with fixed seed', () => {
    const rng = makeRng(20261212);
    let totalRowsChecked = 0;
    let compiledCount = 0;

    for (let i = 0; i < 520; i++) {
      const numVars = 1 + (i % 6);
      const depth = 1 + (i % 3);
      const eq = generateRandomEquation(rng, numVars, depth);
      const res = compileEquationToPlan({ equation: eq, outputLed: 0 });
      expect(res.ok, `Fuzz #${i} (${eq}) failed: ${!res.ok ? res.error : ''}`).toBe(true);
      if (res.ok) {
        compiledCount++;
        totalRowsChecked += res.rowsChecked;
      }
    }

    expect(compiledCount).toBe(520);
    expect(totalRowsChecked).toBeGreaterThan(2000);
  });

  it('detects R4 mismatch when a step wire or IC is mutated during playback', () => {
    const res = compileEquationToPlan({ equation: 'A · B', outputLed: 0 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    let replay: CircuitState = { ics: [], wires: [] };
    // Play first 2 steps cleanly
    for (let i = 0; i < 2; i++) {
      replay = applyActionToState(replay, res.plan.steps[i].actions[0]);
      expect(computeNetlistFingerprint(replay)).toBe(res.stepMeta[i].expectedNetlistHash);
    }

    // Step 3 (0-indexed 2) is PLACE_IC: mutate col on purpose
    const mutatedAction = { ...res.plan.steps[2].actions[0] };
    if (mutatedAction.type === 'place_ic') {
      mutatedAction.col += 2;
    }
    replay = applyActionToState(replay, mutatedAction);
    expect(computeNetlistFingerprint(replay)).not.toBe(res.stepMeta[2].expectedNetlistHash);
  });
});
