// Copyright (c) 2026 Anmol (https://github.com/importanmol) — All Rights Reserved. See LICENSE.
import { computeNetlistFingerprint } from './circuit-compiler';
import type { CircuitState, ExperimentAction } from './circuit-types';

/**
 * Minimum animation duration (ms) for a single primitive step action, scaled by playbackRate.
 */
export function getMinActionDurationMs(
  action: ExperimentAction | undefined,
  playbackRate: number
): number {
  const rate = Math.max(0.5, playbackRate);
  if (!action) return 0;
  switch (action.type) {
    case 'place_ic':
      return Math.round(2000 / rate);
    case 'add_wire':
      return Math.round(1500 / rate);
    case 'set_switches':
    case 'clear':
    case 'highlight_node':
      return Math.round(900 / rate);
  }
}

/**
 * Detects sentence end times (in seconds) from an AudioBuffer using silence valleys,
 * falling back to proportional character lengths when silence count does not match.
 */
export function detectAudioSentenceBoundaries(
  channelData: Float32Array,
  sampleRate: number,
  durationSec: number,
  sentences: string[]
): number[] {
  const n = sentences.length;
  if (n <= 1 || durationSec <= 0) return [Math.max(0.1, durationSec)];

  // Scan 20ms RMS windows for silence valleys (< 0.015 RMS lasting >= 140ms)
  const winSize = Math.max(1, Math.floor(sampleRate * 0.02));
  const silences: { midSec: number; lenSec: number }[] = [];
  let inSilence = false;
  let silStart = 0;

  for (let i = 0; i + winSize <= channelData.length; i += winSize) {
    let sumSq = 0;
    for (let j = 0; j < winSize; j++) {
      const s = channelData[i + j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / winSize);
    const tSec = i / sampleRate;
    if (rms < 0.015) {
      if (!inSilence) {
        inSilence = true;
        silStart = tSec;
      }
    } else if (inSilence) {
      const len = tSec - silStart;
      if (len >= 0.14 && silStart > 0.15 && tSec < durationSec - 0.15) {
        silences.push({ midSec: (silStart + tSec) / 2, lenSec: len });
      }
      inSilence = false;
    }
  }

  if (silences.length === n - 1) {
    return [...silences.map((s) => s.midSec), durationSec];
  }

  // Fallback: proportional by character length
  const totalChars = Math.max(
    1,
    sentences.reduce((acc, s) => acc + Math.max(1, s.trim().length), 0)
  );
  const ends: number[] = [];
  let cum = 0;
  for (let i = 0; i < n; i++) {
    cum += Math.max(1, sentences[i].trim().length);
    ends.push((cum / totalChars) * durationSec);
  }
  return ends;
}

export function verifyStepNetlistMatch(
  circuit: CircuitState,
  expectedHash?: string
): { ok: true } | { ok: false; actual: string; expected: string } {
  if (!expectedHash) return { ok: true };
  const actual = computeNetlistFingerprint(circuit);
  if (actual !== expectedHash) {
    return { ok: false, actual, expected: expectedHash };
  }
  return { ok: true };
}

export interface TimelineStepCallbacks {
  onActionStart: () => void;
  onActionComplete: () => void;
  onStepReadyToAdvance: () => void;
}

/**
 * Single audio-clock timeline coordinator for one step.
 * Guarantees:
 * - Action starts within 120ms (<= 300ms) of narration start
 * - Step never advances until BOTH action animation AND voice narration complete + hold (~1s)
 * - Exact pause/resume preserving remaining animation & hold time
 * - Token cancellation prevents any overlapping audio/actions on rapid user taps
 */
export class StepTimelineCoordinator {
  private token = 0;
  private paused = false;
  private actionDone = false;
  private narrationDone = false;
  private holding = false;
  private actionTimer: ReturnType<typeof setTimeout> | null = null;
  private startDelayTimer: ReturnType<typeof setTimeout> | null = null;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private phaseStartedAt = 0;
  private remainingActionMs = 0;
  private remainingHoldMs = 0;
  private callbacks: TimelineStepCallbacks | null = null;

  public nextToken(): number {
    this.cancel();
    return ++this.token;
  }

  public getToken(): number {
    return this.token;
  }

  public startStep(
    token: number,
    actionDurationMs: number,
    playbackRate: number,
    callbacks: TimelineStepCallbacks
  ): void {
    if (token !== this.token) return;
    this.clearTimers();
    this.callbacks = callbacks;
    this.paused = false;
    this.actionDone = actionDurationMs <= 0;
    this.narrationDone = false;
    this.holding = false;
    this.remainingActionMs = actionDurationMs;
    this.remainingHoldMs = Math.round(1000 / Math.max(0.5, playbackRate));

    if (actionDurationMs > 0) {
      // Cue action within 120ms of narration start (<= 300ms requirement)
      this.startDelayTimer = setTimeout(() => {
        if (token !== this.token || this.paused) return;
        callbacks.onActionStart();
        this.phaseStartedAt = Date.now();
        this.actionTimer = setTimeout(() => {
          if (token !== this.token) return;
          this.actionDone = true;
          this.remainingActionMs = 0;
          callbacks.onActionComplete();
          this.tryBeginHold(token);
        }, this.remainingActionMs);
      }, 120);
    }
  }

  public markNarrationDone(token: number): void {
    if (token !== this.token) return;
    this.narrationDone = true;
    this.tryBeginHold(token);
  }

  public markActionDoneImmediate(token: number): void {
    if (token !== this.token) return;
    this.actionDone = true;
    this.remainingActionMs = 0;
    this.tryBeginHold(token);
  }

  private tryBeginHold(token: number): void {
    if (token !== this.token || this.paused || this.holding) return;
    if (!this.actionDone || !this.narrationDone) return;
    this.holding = true;
    this.phaseStartedAt = Date.now();
    this.holdTimer = setTimeout(() => {
      if (token !== this.token || this.paused) return;
      this.callbacks?.onStepReadyToAdvance();
    }, this.remainingHoldMs);
  }

  public pause(): void {
    if (this.paused) return;
    this.paused = true;
    const elapsed = this.phaseStartedAt > 0 ? Date.now() - this.phaseStartedAt : 0;
    if (!this.actionDone && this.actionTimer) {
      this.remainingActionMs = Math.max(0, this.remainingActionMs - elapsed);
    } else if (this.holding && this.holdTimer) {
      this.remainingHoldMs = Math.max(0, this.remainingHoldMs - elapsed);
    }
    this.clearTimers();
  }

  public resume(token: number): void {
    if (token !== this.token || !this.paused) return;
    this.paused = false;
    if (!this.actionDone) {
      this.phaseStartedAt = Date.now();
      this.actionTimer = setTimeout(() => {
        if (token !== this.token) return;
        this.actionDone = true;
        this.remainingActionMs = 0;
        this.callbacks?.onActionComplete();
        this.tryBeginHold(token);
      }, this.remainingActionMs);
    } else if (this.holding) {
      this.phaseStartedAt = Date.now();
      this.holdTimer = setTimeout(() => {
        if (token !== this.token || this.paused) return;
        this.callbacks?.onStepReadyToAdvance();
      }, this.remainingHoldMs);
    } else {
      this.tryBeginHold(token);
    }
  }

  private clearTimers(): void {
    if (this.startDelayTimer) {
      clearTimeout(this.startDelayTimer);
      this.startDelayTimer = null;
    }
    if (this.actionTimer) {
      clearTimeout(this.actionTimer);
      this.actionTimer = null;
    }
    if (this.holdTimer) {
      clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
  }

  public cancel(): void {
    this.paused = false;
    this.clearTimers();
    this.callbacks = null;
  }
}
