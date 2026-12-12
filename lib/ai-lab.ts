// Copyright (c) 2026 Anmol (https://github.com/importanmol) — All Rights Reserved. See LICENSE.
import { askGemini, GeminiClientError, type GeminiContentTurn } from './gemini-client';
import { resolveClientModelChain, type ModelPreference } from './lab-settings';
import { IC_DEFS, IC_TYPES } from './circuit-engine';
import { COMPONENT_BY_ID } from './components/registry';
import { parseBooleanEquation } from './boolean-parser';
import { compileEquationToPlan } from './circuit-compiler';
import {
  attachCompiledStepNarrations,
  buildDeterministicStepNarration,
  extractEquationFromTopic,
  validateStepNarrationContent,
} from './offline-guide';
import type {
  ExperimentPlan,
  NarrationPair,
} from './circuit-types';
import {
  latinToDevanagariSpeech,
  splitNarrationSentences,
  validateSpeech,
} from './narration-transliterator';
import { latexToUnicode } from './latex-to-unicode';

const EQUATION_EXTRACT_INSTRUCTION = `You are a Digital Electronics Lab assistant. Convert the student's request into a clean Boolean equation using operators +, ·, ⊕, ⊙, NOT(...) and single-letter variables A, B, C, D, E, F.
Return JSON with: equation, title, titleHindi, outputLed (default 9). Never return breadboard coordinates, wires, or IC placements.`;

const EQUATION_EXTRACT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    equation: { type: 'STRING', description: 'Parser-friendly Boolean equation e.g. A · B + C' },
    title: { type: 'STRING' },
    titleHindi: { type: 'STRING' },
    outputLed: { type: 'INTEGER' },
  },
  required: ['equation', 'title', 'titleHindi', 'outputLed'],
};

const NARRATION_ONLY_INSTRUCTION = `You are an Indian Digital Electronics Lab Professor writing friendly Hinglish captions and Devanagari TTS speech for an ALREADY-COMPILED list of breadboard steps.
Rules:
1. Keep the EXACT same number of steps and stepNumber order. Never invent or change IC types, pin numbers, column/row numbers, or wire colours.
2. For each step write "narrationPairs": array of { "caption", "speech" } objects.
   - "caption": natural Hinglish in Roman script (technical English words stay in English). Mention the exact IC, pin(s), column/row, and colour from the step description.
   - "speech": EXACT SAME sentence in pure Devanagari script for TTS, with English words transliterated (attach -> अटैच, wire -> वायर, breadboard -> ब्रेडबोर्ड, gate -> गेट, ground -> ग्राउंड, LED -> एलईडी, switch -> स्विच), IC numbers digit-by-digit (7408 -> सेवन फोर जीरो एट), pins as English words in Devanagari (pin 14 -> पिन फोर्टीन, pin 7 -> पिन सेवन). NO [A-Za-z0-9] anywhere in "speech"!
Few-shot examples:
- { "caption": "Ab hum breadboard BB1 column 5 par IC 7408 lagate hain.", "speech": "अब हम ब्रेडबोर्ड बीबी वन कॉलम फाइव पर आईसी सेवन फोर जीरो एट लगाते हैं।" }
- { "caption": "Ab red wire se pin 14 ko +5V rail par attach karo.", "speech": "अब रेड वायर से पिन फोर्टीन को प्लस फाइव वोल्ट रेल पर अटैच करो।" }`;

const NARRATION_ONLY_SCHEMA = {
  type: 'OBJECT',
  properties: {
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          stepNumber: { type: 'INTEGER' },
          narrationPairs: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                caption: { type: 'STRING' },
                speech: { type: 'STRING' },
              },
              required: ['caption', 'speech'],
            },
          },
        },
        required: ['stepNumber', 'narrationPairs'],
      },
    },
  },
  required: ['steps'],
};

async function callWithFallback(
  preference: ModelPreference,
  task: 'generate' | 'doubt' | 'explain',
  customModelId: string | undefined,
  run: (model: string) => Promise<{ text: string; model: string }>
): Promise<{ text: string; model: string }> {
  const { primary, fallback } = resolveClientModelChain(preference, task, customModelId);
  try {
    return await run(primary);
  } catch (err) {
    if (
      err instanceof GeminiClientError &&
      (err.code === 'no_key' || err.code === 'invalid_key' || err.code === 'blocked')
    ) {
      throw err;
    }
    if (fallback && fallback !== primary) {
      return await run(fallback);
    }
    throw err;
  }
}

export function normalizeAndValidateStepPairs(
  rawPairs: unknown,
  fallbackCaption?: string
): { pairs: NarrationPair[]; validationErrors: string[] } {
  const validationErrors: string[] = [];
  const pairs: NarrationPair[] = [];

  if (Array.isArray(rawPairs) && rawPairs.length > 0) {
    for (const item of rawPairs as Array<Record<string, unknown>>) {
      const caption = String(item?.caption || '').trim();
      const speech = String(item?.speech || '').trim();
      if (!caption && !speech) continue;
      const safeCaption = caption || speech;
      const err = validateSpeech(safeCaption, speech);
      if (err) {
        validationErrors.push(err);
        pairs.push({
          caption: safeCaption,
          speech: latinToDevanagariSpeech(safeCaption),
        });
      } else {
        pairs.push({ caption: safeCaption, speech });
      }
    }
  } else if (fallbackCaption && fallbackCaption.trim()) {
    for (const sentence of splitNarrationSentences(fallbackCaption)) {
      pairs.push({
        caption: sentence,
        speech: latinToDevanagariSpeech(sentence),
      });
    }
  }

  return { pairs, validationErrors };
}

export async function generateExperimentClient(options: {
  prompt: string;
  modelPreference: ModelPreference;
  customModelId?: string;
}): Promise<{ plan: ExperimentPlan; modelUsed: string }> {
  const prompt = options.prompt.trim();
  if (!prompt) {
    throw new Error('Please enter a circuit prompt.');
  }

  let equation = prompt;
  let customTitle: string | undefined;
  let customTitleHindi: string | undefined;
  let outputLed = 9;
  let modelUsed = 'deterministic-compiler';

  // Step 1: If the prompt is not already a valid Boolean equation, ask Gemini ONLY for the equation
  const directParse = parseBooleanEquation(prompt);
  if (!directParse.ok) {
    try {
      const extResult = await callWithFallback(
        options.modelPreference,
        'generate',
        options.customModelId,
        (model) =>
          askGemini({
            model,
            contents: `Student request: "${prompt}"`,
            systemInstruction: EQUATION_EXTRACT_INSTRUCTION,
            jsonMode: true,
            responseSchema: EQUATION_EXTRACT_SCHEMA,
          })
      );
      const ext = JSON.parse(extResult.text) as Record<string, unknown>;
      if (typeof ext.equation === 'string' && ext.equation.trim()) {
        equation = ext.equation.trim();
      }
      if (typeof ext.title === 'string' && ext.title.trim()) customTitle = ext.title.trim();
      if (typeof ext.titleHindi === 'string' && ext.titleHindi.trim()) {
        customTitleHindi = ext.titleHindi.trim();
      }
      if (typeof ext.outputLed === 'number' && ext.outputLed >= 0 && ext.outputLed <= 15) {
        outputLed = Math.floor(ext.outputLed);
      }
      modelUsed = extResult.model;
    } catch (err) {
      if (
        err instanceof GeminiClientError &&
        (err.code === 'no_key' || err.code === 'invalid_key' || err.code === 'blocked')
      ) {
        throw err;
      }
      equation = extractEquationFromTopic(prompt);
    }
  }

  // Step 2: Deterministic Compiler + Full 2^n Dry-Run Verifier (R1 & R3)
  const compiled = compileEquationToPlan({ equation, outputLed });
  if (!compiled.ok) {
    throw new Error(compiled.error);
  }

  let plan = attachCompiledStepNarrations(compiled.plan, compiled.stepMeta);
  if (customTitle) plan = { ...plan, title: customTitle };
  if (customTitleHindi) plan = { ...plan, titleHindi: customTitleHindi };

  // Step 3: Optionally ask Gemini for richer Hinglish+Devanagari narration ONLY (never layout/actions)
  try {
    const stepSummary = compiled.stepMeta.map((m, idx) => ({
      stepNumber: m.stepNumber,
      title: plan.steps[idx].title,
      phase: m.phase,
      icType: m.icType,
      pinsInvolved: m.pinsInvolved,
      fromLabel: m.fromLabel,
      toLabel: m.toLabel,
      wireColor: m.wireColor,
    }));

    const narRes = await callWithFallback(
      options.modelPreference,
      'generate',
      options.customModelId,
      (model) =>
        askGemini({
          model,
          contents: `Write natural Hinglish captions + pure Devanagari TTS speech for each compiled step:\n${JSON.stringify(stepSummary)}`,
          systemInstruction: NARRATION_ONLY_INSTRUCTION,
          jsonMode: true,
          responseSchema: NARRATION_ONLY_SCHEMA,
        })
    );
    modelUsed = narRes.model;
    const narJson = JSON.parse(narRes.text) as { steps?: Array<Record<string, unknown>> };
    if (Array.isArray(narJson.steps)) {
      const byNum = new Map<number, unknown>();
      for (const st of narJson.steps) {
        byNum.set(Number(st.stepNumber), st.narrationPairs);
      }
      plan = {
        ...plan,
        steps: plan.steps.map((step, idx) => {
          const meta = compiled.stepMeta[idx];
          const rawPairs = byNum.get(step.stepNumber);
          const { pairs, validationErrors } = normalizeAndValidateStepPairs(rawPairs);
          const contentErr =
            pairs.length > 0
              ? validateStepNarrationContent(pairs.map((p) => p.caption).join(' '), meta)
              : 'Empty narration';

          const finalPairs =
            pairs.length > 0 && validationErrors.length === 0 && !contentErr
              ? pairs
              : buildDeterministicStepNarration(step, meta);

          return {
            ...step,
            narrationPairs: finalPairs,
            narrationCaption: finalPairs.map((p) => p.caption).join(' '),
            narrationHindi: finalPairs.map((p) => p.speech).join(' '),
          };
        }),
      };
    }
  } catch {
    // Deterministic template narration is already attached on every step
  }

  return { plan, modelUsed };
}

export async function askDoubtClient(options: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: {
    experimentTitle?: string;
    equation?: string;
    currentStep?: string;
    icsSummary?: string;
    wireCount?: number;
    highSwitches?: string;
    litLeds?: string;
    warnings?: string;
  };
  modelPreference: ModelPreference;
  customModelId?: string;
}): Promise<{ answer: string; modelUsed: string }> {
  const question = options.question.trim();
  if (!question) {
    throw new Error('Please ask a question.');
  }

  const ctx = options.context ?? {};
  const systemInstruction = `You are a friendly, deeply knowledgeable Indian Computer Science & Digital Electronics Lab Professor inside "Silicore Lab" (a 3D Vinytics DL-ADTKP Digital Electronics Trainer Kit simulator).

A student has paused their live circuit assembly or experiment to ask a doubt.
Respond in clear, encouraging **HINGLISH written in Roman script** (NEVER Devanagari).

Formatting & Style Rules:
- Friendly teacher tone, short paragraphs, clear spacing, numbered steps, and bullet lists.
- Use Markdown tables whenever comparing gates, pins, or showing a truth table.
- Write Boolean expressions and equations in plain Unicode text or inline code: A·B + A′, (A + B)′, A ⊕ B, Y = A + B.
- NEVER output LaTeX (no $...$, $$...$$, \\frac, \\overline, \\bar, \\cdot, \\oplus, \\begin).
- Explain pin numbers, VCC (+5V on Pin 14), GND (Pin 7), logic voltage levels (0V = LOW/0, +5V = HIGH/1), and signal flow on the student's CURRENT breadboard.

LIVE LAB CONTEXT:
- Experiment Title: ${ctx.experimentTitle || 'Custom Lab Circuit'}
- Boolean Equation: ${ctx.equation || 'None'}
- Current Assembly Step: ${ctx.currentStep || 'Free experimentation mode'}
- Active ICs on Breadboard: ${ctx.icsSummary || 'None'}
- Active Connections Count: ${ctx.wireCount ?? 0} jumper wires
- Current HIGH (1) Switches: ${ctx.highSwitches || 'None (all 0)'}
- Current Lit (ON) Output LEDs: ${ctx.litLeds || 'None (all OFF)'}
- Circuit Warnings: ${ctx.warnings || 'None'}`;

  const contents: GeminiContentTurn[] = [
    ...options.history.slice(-8).map((m) => ({
      role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      parts: [{ text: m.content }],
    })),
    {
      role: 'user',
      parts: [{ text: question }],
    },
  ];

  const result = await callWithFallback(
    options.modelPreference,
    'doubt',
    options.customModelId,
    (model) =>
      askGemini({
        model,
        contents,
        systemInstruction,
      })
  );

  return { answer: latexToUnicode(result.text), modelUsed: result.model };
}

export interface VivaQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ExplanationPayload {
  summary: string;
  workingPrinciple: string;
  labTip: string;
  vivaQuiz: VivaQuestion[];
}

const EXPLAIN_CACHE = new Map<string, ExplanationPayload>();
const MAX_EXPLAIN_CACHE = 250;

const EXPLAIN_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: {
      type: 'STRING',
      description: '2-3 crisp student-friendly sentences introducing the component.',
    },
    workingPrinciple: {
      type: 'STRING',
      description: 'Short practical explanation of how it works on a breadboard / DL-ADTKP kit.',
    },
    labTip: {
      type: 'STRING',
      description: 'One concrete wiring/power safety tip (including exact VCC/GND pins if IC).',
    },
    vivaQuiz: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: { type: 'STRING' },
          options: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          correctIndex: { type: 'INTEGER' },
          explanation: { type: 'STRING' },
        },
        required: ['question', 'options', 'correctIndex', 'explanation'],
      },
    },
  },
  required: ['summary', 'workingPrinciple', 'labTip', 'vivaQuiz'],
};

export async function explainComponentClient(options: {
  componentId: string;
  language?: 'hi' | 'en';
  context?: string;
  modelPreference: ModelPreference;
  customModelId?: string;
}): Promise<{ componentId: string; language: 'hi' | 'en'; cached: boolean; explanation: ExplanationPayload }> {
  const language = options.language ?? 'hi';
  const component = COMPONENT_BY_ID.get(options.componentId);
  if (!component) {
    throw new Error(`Component "${options.componentId}" not found in registry.`);
  }

  const cacheKey = `${options.componentId}:${language}`;
  const cached = EXPLAIN_CACHE.get(cacheKey);
  if (cached) {
    return { componentId: options.componentId, language, cached: true, explanation: cached };
  }

  const pinSummary = component.pins
    .slice(0, 16)
    .map((p) => `Pin ${p.number}: ${p.name} (${p.type})`)
    .join(', ');

  const langDirective =
    language === 'hi'
      ? 'Write ALL text (summary, workingPrinciple, labTip, and all 3 vivaQuiz questions, options, and explanations) in natural, student-friendly Devanagari Hindi (हिन्दी) while keeping standard electronics technical terms like VCC, GND, TTL, HIGH, LOW, IC, DIP, Pin, Breadboard, LED in English script or clear Hinglish-Devanagari.'
      : 'Write ALL text in clear, student-friendly engineering lab English suitable for Indian B.Tech / CSE digital electronics practicals.';

  const prompt = [
    `Component: ${component.partNumber} — ${component.name} (${component.package}, family: ${component.electrical.family})`,
    `Description: ${component.description}`,
    `Pins: ${pinSummary}`,
    `Power Note: ${component.electrical.powerNote}`,
    `Common Labs: ${component.commonlyUsedIn.join(', ')}`,
    options.context ? `Student Bench Context: ${options.context}` : '',
    '',
    'Generate a concise lab explanation and EXACTLY 3 multiple-choice viva exam questions (4 options each, correctIndex 0..3) that professors ask in an Indian college Digital Electronics practical.',
  ]
    .filter(Boolean)
    .join('\n');

  const result = await callWithFallback(
    options.modelPreference,
    'explain',
    options.customModelId,
    (model) =>
      askGemini({
        model,
        contents: prompt,
        systemInstruction: `You are an encouraging Indian engineering college Digital Electronics lab professor teaching on a Vinytics DL-ADTKP trainer kit. ${langDirective} Keep every field concise and accurate.`,
        jsonMode: true,
        responseSchema: EXPLAIN_RESPONSE_SCHEMA,
      })
  );

  const parsedJson = JSON.parse(result.text) as ExplanationPayload;
  const normalized: ExplanationPayload = {
    summary: String(parsedJson.summary || component.descriptionHi),
    workingPrinciple: String(parsedJson.workingPrinciple || component.electrical.powerNote),
    labTip: String(parsedJson.labTip || component.footprint.placementRuleHi),
    vivaQuiz: Array.isArray(parsedJson.vivaQuiz)
      ? parsedJson.vivaQuiz.slice(0, 3).map((q) => ({
          question: String(q.question || ''),
          options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [],
          correctIndex: Math.max(0, Math.min(3, Number(q.correctIndex) || 0)),
          explanation: String(q.explanation || ''),
        }))
      : [],
  };

  if (EXPLAIN_CACHE.size >= MAX_EXPLAIN_CACHE) {
    const oldest = EXPLAIN_CACHE.keys().next().value;
    if (oldest) EXPLAIN_CACHE.delete(oldest);
  }
  EXPLAIN_CACHE.set(cacheKey, normalized);

  return {
    componentId: options.componentId,
    language,
    cached: false,
    explanation: normalized,
  };
}

export async function testGeminiKeyClient(options: {
  apiKey: string;
  model: string;
}): Promise<{ ok: true; model: string } | { ok: false; message: string }> {
  try {
    const res = await askGemini({
      model: options.model,
      contents: 'Reply with the single word OK.',
      apiKeyOverride: options.apiKey,
      timeoutMs: 15_000,
    });
    return { ok: true, model: res.model };
  } catch (err) {
    if (err instanceof GeminiClientError) {
      return { ok: false, message: err.message };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Key test failed.',
    };
  }
}
