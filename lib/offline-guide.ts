import { compileEquationToPlan, type CompiledStepMeta } from './circuit-compiler';
import { IC_DEFS } from './circuit-engine';
import type { ExperimentPlan, ExperimentStep, NarrationPair } from './circuit-types';
import { latinToDevanagariSpeech, splitNarrationSentences } from './narration-transliterator';

export function buildNarrationPairsFromCaptions(captions: string[]): NarrationPair[] {
  const pairs: NarrationPair[] = [];
  for (const raw of captions) {
    for (const sentence of splitNarrationSentences(raw)) {
      pairs.push({
        caption: sentence,
        speech: latinToDevanagariSpeech(sentence),
      });
    }
  }
  return pairs;
}

/**
 * Deterministic teacher-style Hinglish + Devanagari narration grounded 100% in the compiled step metadata.
 * Always names the real IC number, real pins, real columns/rows, and real wire colour.
 */
export function buildDeterministicStepNarration(
  step: ExperimentStep,
  meta: CompiledStepMeta
): NarrationPair[] {
  let caption = step.title;

  if (meta.kind === 'place_ic' && meta.icType && meta.board !== undefined && meta.col !== undefined) {
    const def = IC_DEFS[meta.icType];
    caption = `Ab hum breadboard BB${meta.board + 1} column ${meta.col + 1} par IC ${meta.icType} (${def?.title ?? meta.icType}) lagate hain. Pin 1 bottom left par aur Pin 14 top left par baithega.`;
  } else if (meta.kind === 'wire' && meta.fromLabel && meta.toLabel && meta.wireColor) {
    const colorWord = meta.wireColor;
    if (meta.phase === 'setup') {
      caption = `Sabse pehle ${colorWord} wire se ${meta.fromLabel} ko ${meta.toLabel} par connect karo.`;
    } else if (meta.phase === 'power_wire' && meta.icType && meta.pinsInvolved?.length) {
      const pin = meta.pinsInvolved[0];
      const railType = pin === 14 ? '+5V VCC' : 'GND';
      caption = `Ab IC ${meta.icType} ke pin ${pin} (${meta.fromLabel}) ko ${colorWord} wire se ${meta.toLabel} (${railType}) par attach karo.`;
    } else if (meta.icType && meta.pinsInvolved && meta.pinsInvolved.length === 2) {
      caption = `Ab ${colorWord} wire se pin ${meta.pinsInvolved[0]} (${meta.fromLabel}) ko IC ${meta.icType} ke pin ${meta.pinsInvolved[1]} (${meta.toLabel}) par jodo.`;
    } else if (meta.icType && meta.pinsInvolved && meta.pinsInvolved.length === 1) {
      caption = `Ab ${colorWord} wire se ${meta.fromLabel} ko ${meta.toLabel} (IC ${meta.icType} pin ${meta.pinsInvolved[0]}) par connect karo.`;
    } else {
      caption = `Ab ${colorWord} wire se ${meta.fromLabel} ko ${meta.toLabel} par connect karo.`;
    }
  } else if (meta.kind === 'set_switches') {
    caption = `Ab switches set karke ${step.title} check karte hain.`;
  }

  return buildNarrationPairsFromCaptions([caption]);
}

/**
 * Validates that an LLM-written narration for a compiled step does not mention a wrong IC,
 * wrong wire colour, or wrong pin number. Returns null if valid, or an error reason.
 */
export function validateStepNarrationContent(
  caption: string,
  meta: CompiledStepMeta
): string | null {
  const lower = caption.toLowerCase();

  // Check IC numbers mentioned (4-digit or 5-digit 74xx numbers)
  const icMatches = lower.match(/\b74\d{2,3}\b/g) ?? [];
  if (icMatches.length > 0 && meta.icType) {
    for (const m of icMatches) {
      if (m !== meta.icType && meta.kind === 'place_ic') {
        return `Wrong IC ${m} mentioned (expected ${meta.icType})`;
      }
    }
  }

  // Check wire colours mentioned if this is a wire step
  if (meta.kind === 'wire' && meta.wireColor) {
    const colors = ['red', 'black', 'blue', 'green', 'yellow', 'orange', 'white', 'purple'];
    for (const c of colors) {
      if (new RegExp(`\\b${c}\\b`).test(lower) && c !== meta.wireColor) {
        return `Wrong wire colour ${c} mentioned (expected ${meta.wireColor})`;
      }
    }
  }

  // Check pin numbers mentioned if pinsInvolved is known
  if (meta.pinsInvolved && meta.pinsInvolved.length > 0) {
    const pinMatches = [...lower.matchAll(/\bpin\s+(\d+)\b/g)].map((m) => Number(m[1]));
    for (const p of pinMatches) {
      if (!meta.pinsInvolved.includes(p)) {
        return `Wrong pin ${p} mentioned (expected ${meta.pinsInvolved.join(' or ')})`;
      }
    }
  }

  return null;
}

export function attachCompiledStepNarrations(
  plan: ExperimentPlan,
  stepMeta: CompiledStepMeta[]
): ExperimentPlan {
  const steps = plan.steps.map((step, idx) => {
    const meta = stepMeta[idx];
    const pairs = buildDeterministicStepNarration(step, meta);
    return {
      ...step,
      expectedNetlistHash: meta.expectedNetlistHash,
      narrationPairs: pairs,
      narrationCaption: pairs.map((p) => p.caption).join(' '),
      narrationHindi: pairs.map((p) => p.speech).join(' '),
    };
  });
  return { ...plan, steps };
}

export function extractEquationFromTopic(topic?: string): string {
  const raw = (topic ?? '').trim();
  if (!raw) return 'A · B';
  const lower = raw.toLowerCase();
  if (lower.includes('xnor')) return 'A ⊙ B';
  if (lower.includes('xor')) return 'A ⊕ B';
  if (lower.includes('nand')) return 'NOT(A · B)';
  if (lower.includes('nor')) return 'NOT(A + B)';
  if (lower.includes('not') && !/[·+⊕⊙]/.test(raw)) return 'NOT(A)';
  if (lower.includes('or') && !lower.includes('xor') && !lower.includes('nor')) return 'A + B';
  if (lower.includes('and')) return 'A · B';
  return raw;
}

export function buildOfflineTemplatePlan(topic?: string): ExperimentPlan {
  const eq = extractEquationFromTopic(topic);
  let compiled = compileEquationToPlan({ equation: eq, outputLed: 9 });
  if (!compiled.ok) {
    compiled = compileEquationToPlan({ equation: 'A · B', outputLed: 9 });
  }
  if (!compiled.ok) {
    throw new Error(compiled.error);
  }
  return attachCompiledStepNarrations(compiled.plan, compiled.stepMeta);
}
