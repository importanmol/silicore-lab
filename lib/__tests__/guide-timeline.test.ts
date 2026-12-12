import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  StepTimelineCoordinator,
  detectAudioSentenceBoundaries,
  getMinActionDurationMs,
  verifyStepNetlistMatch,
} from '../guide-timeline';
import { compileEquationToPlan } from '../circuit-compiler';
import { validateStepNarrationContent } from '../offline-guide';

describe('Guide Timeline Sync & Grounded Narration (Part 2 & R4)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts action within 300ms and never advances until BOTH action and narration + hold complete', () => {
    const coord = new StepTimelineCoordinator();
    const events: string[] = [];
    const token = coord.nextToken();

    coord.startStep(token, 1500, 1, {
      onActionStart: () => events.push('action_start'),
      onActionComplete: () => events.push('action_done'),
      onStepReadyToAdvance: () => events.push('advance'),
    });

    // At 120ms (<= 300ms), action starts
    vi.advanceTimersByTime(120);
    expect(events).toEqual(['action_start']);

    // Action completes at +1500ms, narration is NOT done yet -> must wait!
    vi.advanceTimersByTime(1500);
    expect(events).toEqual(['action_start', 'action_done']);

    // Even after another 3000ms, still waits for voice narration
    vi.advanceTimersByTime(3000);
    expect(events).toEqual(['action_start', 'action_done']);

    // Voice narration finishes -> 1000ms hold begins
    coord.markNarrationDone(token);
    vi.advanceTimersByTime(999);
    expect(events).toEqual(['action_start', 'action_done']);

    vi.advanceTimersByTime(1);
    expect(events).toEqual(['action_start', 'action_done', 'advance']);
  });

  it('pauses and resumes cleanly without losing remaining duration or advancing early', () => {
    const coord = new StepTimelineCoordinator();
    const events: string[] = [];
    const token = coord.nextToken();

    coord.startStep(token, 2000, 1, {
      onActionStart: () => events.push('action_start'),
      onActionComplete: () => events.push('action_done'),
      onStepReadyToAdvance: () => events.push('advance'),
    });

    vi.advanceTimersByTime(120); // action_start
    vi.advanceTimersByTime(800); // 1200ms left
    coord.pause();

    // Advance 5000ms while paused -> nothing fires
    vi.advanceTimersByTime(5000);
    expect(events).toEqual(['action_start']);

    coord.resume(token);
    vi.advanceTimersByTime(1199);
    expect(events).toEqual(['action_start']);
    vi.advanceTimersByTime(1);
    expect(events).toEqual(['action_start', 'action_done']);
  });

  it('cancels prior step immediately on rapid taps (no overlapping audio/actions)', () => {
    const coord = new StepTimelineCoordinator();
    const events: string[] = [];

    const t1 = coord.nextToken();
    coord.startStep(t1, 2000, 1, {
      onActionStart: () => events.push('s1_start'),
      onActionComplete: () => events.push('s1_done'),
      onStepReadyToAdvance: () => events.push('s1_advance'),
    });

    // User rapidly taps next step before s1 even starts
    const t2 = coord.nextToken();
    coord.startStep(t2, 1500, 1, {
      onActionStart: () => events.push('s2_start'),
      onActionComplete: () => events.push('s2_done'),
      onStepReadyToAdvance: () => events.push('s2_advance'),
    });

    vi.advanceTimersByTime(3000);
    expect(events).toEqual(['s2_start', 's2_done']);
  });

  it('scales minimum action durations proportionally by speed control', () => {
    expect(getMinActionDurationMs({ type: 'place_ic', icType: '7408', board: 0, col: 4 }, 1)).toBe(
      2000
    );
    expect(
      getMinActionDurationMs({ type: 'place_ic', icType: '7408', board: 0, col: 4 }, 1.5)
    ).toBe(1333);
    expect(
      getMinActionDurationMs({ type: 'add_wire', a: 't:s0', b: 'h:0:4:c', color: 'blue' }, 0.75)
    ).toBe(2000);
  });

  it('detects audio sentence boundaries from silence valleys and falls back proportionally', () => {
    const sr = 1000;
    const pcm = new Float32Array(3000).fill(0.2);
    // Insert a 200ms silence valley around 1.2s..1.4s
    for (let i = 1200; i < 1400; i++) pcm[i] = 0;

    const bounds = detectAudioSentenceBoundaries(pcm, sr, 3.0, ['Sentence one.', 'Sentence two.']);
    expect(bounds.length).toBe(2);
    expect(bounds[0]).toBeGreaterThan(1.1);
    expect(bounds[0]).toBeLessThan(1.5);
    expect(bounds[1]).toBe(3.0);

    // Fallback when no silence matches 3 sentences
    const prop = detectAudioSentenceBoundaries(new Float32Array(3000).fill(0.2), sr, 3.0, [
      'A',
      'BB',
      'CCC',
    ]);
    expect(prop).toEqual([0.5, 1.5, 3.0]);
  });

  it('rejects grounded narration mentioning wrong IC, pin, or colour and detects R4 mismatch', () => {
    const res = compileEquationToPlan({ equation: 'A · B', outputLed: 0 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const placeMeta = res.stepMeta.find((m) => m.kind === 'place_ic')!;
    expect(validateStepNarrationContent('Ab hum IC 7432 lagate hain.', placeMeta)).toMatch(
      /Wrong IC/i
    );
    expect(validateStepNarrationContent('Ab hum IC 7408 lagate hain.', placeMeta)).toBeNull();

    const wireMeta = res.stepMeta.find((m) => m.phase === 'power_wire' && m.pinsInvolved?.[0] === 14)!;
    expect(validateStepNarrationContent('Blue wire se pin 14 jodo.', wireMeta)).toMatch(
      /Wrong wire colour/i
    );
    expect(validateStepNarrationContent('Red wire se pin 3 jodo.', wireMeta)).toMatch(/Wrong pin/i);
    expect(validateStepNarrationContent('Red wire se pin 14 jodo.', wireMeta)).toBeNull();

    const r4 = verifyStepNetlistMatch({ ics: [], wires: [] }, placeMeta.expectedNetlistHash);
    expect(r4.ok).toBe(false);
  });
});
