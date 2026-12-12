import { askGemini, GeminiClientError, type GeminiContentTurn } from './gemini-client';
import { resolveClientModelChain, type ModelPreference } from './lab-settings';
import { IC_DEFS, IC_TYPES, nearestValidRailCol } from './circuit-engine';
import { COLS, isValidNodeId } from './kit-geometry';
import { COMPONENT_BY_ID } from './components/registry';
import type {
  CameraPreset,
  ExperimentAction,
  ExperimentPlan,
  ExperimentStep,
  ICType,
  NarrationPair,
  WireColorName,
} from './circuit-types';
import {
  latinToDevanagariSpeech,
  splitNarrationSentences,
  validateSpeech,
} from './narration-transliterator';
import { latexToUnicode } from './latex-to-unicode';

const VALID_COLORS = new Set<WireColorName>([
  'red',
  'black',
  'blue',
  'green',
  'yellow',
  'orange',
  'white',
  'purple',
]);

const VALID_CAMERAS = new Set<CameraPreset>([
  'bench',
  'top',
  'breadboard',
  'inputs',
  'outputs',
  'power',
]);

function sanitizeNodeId(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let id = raw.trim();

  const mRail = /^r:(tp|tn|mp|mn|bp|bn):(\d+)$/.exec(id);
  if (mRail) {
    const col = nearestValidRailCol(Number(mRail[2]));
    id = `r:${mRail[1]}:${col}`;
    return isValidNodeId(id) ? id : null;
  }

  const mHole = /^h:([01]):(\d+):([a-j])$/.exec(id);
  if (mHole) {
    const b = Number(mHole[1]);
    const c = Math.max(0, Math.min(COLS - 1, Number(mHole[2])));
    let row = mHole[3];
    if (row === 'e') row = 'd';
    if (row === 'f') row = 'g';
    id = `h:${b}:${c}:${row}`;
    return isValidNodeId(id) ? id : null;
  }

  return isValidNodeId(id) ? id : null;
}

const EXPERIMENT_SYSTEM_INSTRUCTION = `You are an expert Indian Computer Science & Digital Electronics Lab Professor guiding students live on a Vinytics DL-ADTKP 3D Digital Electronics Trainer Kit.

You will receive a student's circuit prompt (in English, Hinglish, or Hindi) and generate a 100% electrically accurate, step-by-step interactive lab experiment blueprint in JSON, with EVERY step's voice narration written in clear, natural **Hindi Devanagari script (हिंदी देवनागरी)**!

### AVAILABLE DIP-14 ICs & EXACT PINOUTS (CRITICAL — DO NOT MIX UP PINS!)
Every IC has Pin 14 = +5V (VCC) and Pin 7 = GND.
- 7400 (Quad 2-in NAND): Gate1=(1,2 -> out 3), Gate2=(4,5 -> out 6), Gate3=(9,10 -> out 8), Gate4=(12,13 -> out 11)
- 7402 (Quad 2-in NOR — REVERSED!): Gate1=(2,3 -> out 1), Gate2=(5,6 -> out 4), Gate3=(8,9 -> out 10), Gate4=(11,12 -> out 13)
- 7404 (Hex NOT / Inverter): (1->2), (3->4), (5->6), (9->8), (11->10), (13->12)
- 7408 (Quad 2-in AND): Gate1=(1,2 -> out 3), Gate2=(4,5 -> out 6), Gate3=(9,10 -> out 8), Gate4=(12,13 -> out 11)
- 7410 (Triple 3-in NAND): Gate1=(1,2,13 -> out 12), Gate2=(3,4,5 -> out 6), Gate3=(9,10,11 -> out 8)
- 7411 (Triple 3-in AND): Gate1=(1,2,13 -> out 12), Gate2=(3,4,5 -> out 6), Gate3=(9,10,11 -> out 8)
- 7420 (Dual 4-in NAND): Gate1=(1,2,4,5 -> out 6), Gate2=(9,10,12,13 -> out 8)
- 7432 (Quad 2-in OR): Gate1=(1,2 -> out 3), Gate2=(4,5 -> out 6), Gate3=(9,10 -> out 8), Gate4=(12,13 -> out 11)
- 7486 (Quad 2-in XOR): Gate1=(1,2 -> out 3), Gate2=(4,5 -> out 6), Gate3=(9,10 -> out 8), Gate4=(12,13 -> out 11)
- 74266 (Quad 2-in XNOR): Gate1=(1,2 -> out 3), Gate2=(5,6 -> out 4), Gate3=(8,9 -> out 10), Gate4=(12,13 -> out 11)

### EXACT DL-ADTKP BREADBOARD COORDINATES & NODE IDs
- Two breadboards: board = 0 (upper, default) or board = 1 (lower). Columns are 0..59 (IC occupies col..col+6, so place ICs at e.g. col=10, col=24, col=38 with plenty of space!).
- When an IC is placed at (board, col):
  - Pin p in 1..7 is at column (col + p - 1) on the NEAR side (rows a, b, c, d share the column; NEVER use row e).
    Example: Pin 1 -> h:0:{col}:c, Pin 2 -> h:0:{col+1}:c, Pin 3 -> h:0:{col+2}:d, Pin 7 (GND) -> h:0:{col+6}:b.
  - Pin p in 8..14 is at column (col + 14 - p) on the FAR side (rows g, h, i, j share the column; NEVER use row f).
    Example: Pin 14 (VCC) -> h:0:{col}:i, Pin 13 -> h:0:{col+1}:h, Pin 8 -> h:0:{col+6}:h.
- Power Rails:
  - Top +5V rail: "r:tp:10", "r:tp:12", "r:tp:20", "r:tp:24", "r:tp:28", "r:tp:38"
  - Mid GND rail: "r:mn:16", "r:mn:18", "r:mn:24", "r:mn:30", "r:mn:34", "r:mn:44"
- Trainer Kit Panel Sockets:
  - +5V supply: "t:vcc0", "t:vcc1"
  - GND supply: "t:gnd0", "t:gnd1"
  - Input switches I0..I15: "t:s0" .. "t:s15" (prefer I9="t:s9", I8="t:s8", I7="t:s7", I6="t:s6" for 2-4 inputs!)
  - Output LEDs O0..O15: "t:l0" .. "t:l15" (prefer O9="t:l9", O8="t:l8"!)

### MANDATORY BUILD RULES
1. ALWAYS begin Step 1 with action { type: "clear" } and introduce the experiment and Boolean equation in Hindi Devanagari.
2. ALWAYS wire +5V ("t:vcc0" -> "r:tp:20", red) and GND ("t:gnd0" -> "r:mn:24", black), AND wire Pin 14 (h:0:{col}:i -> r:tp:{col}, red) and Pin 7 (h:0:{col+6}:b -> r:mn:{col+6}, black) for EVERY SINGLE IC!
3. Double-check every pin calculation: col + (pin - 1) for pins 1..7, and col + (14 - pin) for pins 8..14!
4. After finishing all wiring, include 4 live test steps (phase: "test_input") using action { type: "set_switches", switches: [...] } for key input combinations (for 2 variables, test ALL 4 rows: 00, 01, 10, 11; for 3 variables, test 4 representative rows including ON and OFF cases) and explain the exact intermediate pin value and final LED ON/OFF status in Hindi Devanagari!
5. Write EVERY step's narration as a sentence-aligned array "narrationPairs" of { caption, speech } objects:
   - "caption": natural Hinglish in ROMAN script (technical English words stay in English).
   - "speech": the EXACT SAME sentence in pure DEVANAGARI script for TTS, with English words transliterated (attach -> अटैच, wire -> वायर, breadboard -> ब्रेडबोर्ड, gate -> गेट, ground -> ग्राउंड, LED -> एलईडी, switch -> स्विच), IC numbers spoken digit-by-digit (7408 -> सेवन फोर जीरो एट, 74266 -> सेवन फोर टू सिक्स सिक्स), pin/other numbers as English words in Devanagari (pin 14 -> पिन फोर्टीन, pin 7 -> पिन सेवन, +5V -> प्लस फाइव वोल्ट), and symbols spoken (A + B -> ए प्लस बी, A' -> ए नॉट, A·B -> ए एंड बी, ⊕ -> एक्स-ओआर). NO Latin letters [A-Za-z] and NO digits [0-9] anywhere in "speech"! Use "।" or "," for pauses.
   - Few-shot examples:
     Example 1: { "caption": "Ab hum breadboard par IC 7408 lagate hain.", "speech": "अब हम ब्रेडबोर्ड पर आईसी सेवन फोर जीरो एट लगाते हैं।" }
     Example 2: { "caption": "Ye Quad 2-input AND gate hai, iska pin 14 +5V aur pin 7 GND par attach karo.", "speech": "ये क्वाड टू इनपुट एंड गेट है, इसका पिन फोर्टीन प्लस फाइव वोल्ट और पिन सेवन ग्राउंड पर अटैच करो।" }
     Example 3: { "caption": "Boolean equation A · B aur A ⊕ B ko LED O9 par verify karte hain.", "speech": "बूलियन इक्वेशन ए एंड बी और ए एक्स-ओआर बी को एलईडी ओ नाइन पर वेरिफाई करते हैं।" }
6. Set "equation" using clean parser-friendly syntax like "NOT(A + B)", "A ⊕ B", "A · B + C", "NOT(A · B)" where variables match "inputMap" keys ("A", "B", "C", "D").`;

const EXPERIMENT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Short English experiment title' },
    titleHindi: { type: 'STRING', description: 'Short Hindi Devanagari title' },
    equation: {
      type: 'STRING',
      description: 'Boolean equation using A, B, C, D and +, ·, ⊕, NOT(...)',
    },
    inputBindings: {
      type: 'ARRAY',
      description: 'Mapping of variables A, B, C, D to switch index 0..15',
      items: {
        type: 'OBJECT',
        properties: {
          variable: { type: 'STRING' },
          switchIndex: { type: 'INTEGER' },
        },
        required: ['variable', 'switchIndex'],
      },
    },
    outputLed: { type: 'INTEGER', description: 'Primary output LED index 0..15' },
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          stepNumber: { type: 'INTEGER' },
          title: { type: 'STRING' },
          phase: { type: 'STRING' },
          narrationPairs: {
            type: 'ARRAY',
            description: 'Sentence-aligned { caption, speech } pairs',
            items: {
              type: 'OBJECT',
              properties: {
                caption: {
                  type: 'STRING',
                  description: 'Natural Hinglish sentence in Roman script',
                },
                speech: {
                  type: 'STRING',
                  description: 'Pure Devanagari transliteration with zero A-Z or 0-9',
                },
              },
              required: ['caption', 'speech'],
            },
          },
          cameraFocus: { type: 'STRING' },
          actions: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                type: {
                  type: 'STRING',
                  description: 'One of: clear, place_ic, add_wire, set_switches, highlight_node',
                },
                icType: { type: 'STRING' },
                board: { type: 'INTEGER' },
                col: { type: 'INTEGER' },
                a: { type: 'STRING' },
                b: { type: 'STRING' },
                color: { type: 'STRING' },
                nodeId: { type: 'STRING' },
                switches: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      index: { type: 'INTEGER' },
                      value: { type: 'INTEGER' },
                    },
                    required: ['index', 'value'],
                  },
                },
              },
              required: ['type'],
            },
          },
        },
        required: ['stepNumber', 'title', 'phase', 'narrationPairs', 'cameraFocus', 'actions'],
      },
    },
  },
  required: ['title', 'titleHindi', 'equation', 'inputBindings', 'outputLed', 'steps'],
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

  const requestContents = `Design a complete, electrically verified DL-ADTKP lab experiment for this student request:\n"${prompt}"`;

  let result = await callWithFallback(
    options.modelPreference,
    'generate',
    options.customModelId,
    (model) =>
      askGemini({
        model,
        contents: requestContents,
        systemInstruction: EXPERIMENT_SYSTEM_INSTRUCTION,
        jsonMode: true,
        responseSchema: EXPERIMENT_RESPONSE_SCHEMA,
      })
  );

  let parsed = JSON.parse(result.text) as Record<string, unknown>;

  const collectErrors = (p: Record<string, unknown>): string[] => {
    const errs: string[] = [];
    const rawSteps = Array.isArray(p.steps) ? (p.steps as Array<Record<string, unknown>>) : [];
    for (const st of rawSteps) {
      const pairs = Array.isArray(st.narrationPairs)
        ? (st.narrationPairs as Array<Record<string, unknown>>)
        : [];
      for (const pair of pairs) {
        const err = validateSpeech(String(pair?.caption || ''), String(pair?.speech || ''));
        if (err) errs.push(err);
      }
    }
    return errs;
  };

  const firstErrors = collectErrors(parsed);
  if (firstErrors.length > 0) {
    try {
      const retryResult = await callWithFallback(
        options.modelPreference,
        'generate',
        options.customModelId,
        (model) =>
          askGemini({
            model,
            contents: `${requestContents}\n\nPREVIOUS OUTPUT VALIDATION ERRORS (fix these so speech has zero [A-Za-z0-9] and matches caption sentence count):\n- ${firstErrors.slice(0, 5).join('\n- ')}`,
            systemInstruction: EXPERIMENT_SYSTEM_INSTRUCTION,
            jsonMode: true,
            responseSchema: EXPERIMENT_RESPONSE_SCHEMA,
          })
      );
      parsed = JSON.parse(retryResult.text) as Record<string, unknown>;
      result = retryResult;
    } catch {
      // Deterministic safety net below repairs any remaining invalid pairs
    }
  }

  const inputMap: Record<string, number> = {};
  if (Array.isArray(parsed.inputBindings)) {
    for (const b of parsed.inputBindings as Array<Record<string, unknown>>) {
      const key = String(b.variable || '').toUpperCase().slice(0, 1);
      const idx = Math.max(0, Math.min(15, Number(b.switchIndex) || 0));
      if (key && /[A-H]/.test(key)) inputMap[key] = idx;
    }
  }
  if (Object.keys(inputMap).length === 0) {
    inputMap.A = 9;
    inputMap.B = 8;
  }

  const outputLed = Math.max(0, Math.min(15, Number(parsed.outputLed ?? 9)));

  const steps: ExperimentStep[] = (Array.isArray(parsed.steps) ? parsed.steps : []).map(
    (s: Record<string, unknown>, idx: number) => {
      const rawActions = Array.isArray(s.actions) ? s.actions : [];
      const actions: ExperimentAction[] = [];

      for (const a of rawActions as Record<string, unknown>[]) {
        if (a.type === 'clear') {
          actions.push({ type: 'clear' });
        } else if (a.type === 'place_ic') {
          const icType = String(a.icType || '7408') as ICType;
          if (IC_TYPES.includes(icType) && IC_DEFS[icType]) {
            actions.push({
              type: 'place_ic',
              icType,
              board: Number(a.board) === 1 ? 1 : 0,
              col: Math.max(0, Math.min(COLS - 7, Number(a.col) || 12)),
            });
          }
        } else if (a.type === 'add_wire') {
          const na = sanitizeNodeId(String(a.a || ''));
          const nb = sanitizeNodeId(String(a.b || ''));
          const color = VALID_COLORS.has(a.color as WireColorName)
            ? (a.color as WireColorName)
            : 'yellow';
          if (na && nb && na !== nb) {
            actions.push({ type: 'add_wire', a: na, b: nb, color });
          }
        } else if (a.type === 'set_switches' && Array.isArray(a.switches)) {
          const switches = a.switches
            .map((sw: Record<string, unknown>) => ({
              index: Math.max(0, Math.min(15, Number(sw.index) || 0)),
              value: (Number(sw.value) ? 1 : 0) as 0 | 1,
            }))
            .filter((sw) => !Number.isNaN(sw.index));
          if (switches.length > 0) {
            actions.push({ type: 'set_switches', switches });
          }
        } else if (a.type === 'highlight_node') {
          const n = sanitizeNodeId(String(a.nodeId || ''));
          if (n) actions.push({ type: 'highlight_node', nodeId: n });
        }
      }

      const cam = VALID_CAMERAS.has(s.cameraFocus as CameraPreset)
        ? (s.cameraFocus as CameraPreset)
        : 'breadboard';

      const validPhases = [
        'setup',
        'place_ic',
        'power_wire',
        'signal_wire',
        'test_input',
        'summary',
      ] as const;
      const phase = validPhases.includes(s.phase as (typeof validPhases)[number])
        ? (s.phase as ExperimentStep['phase'])
        : 'signal_wire';

      const { pairs } = normalizeAndValidateStepPairs(
        s.narrationPairs,
        typeof s.narrationHindi === 'string' ? s.narrationHindi : undefined
      );
      const narrationCaption = pairs.map((p) => p.caption).join(' ');
      const narrationHindi = pairs.map((p) => p.speech).join(' ');

      return {
        stepNumber: idx + 1,
        title: String(s.title || `Step ${idx + 1}`),
        phase,
        narrationHindi,
        narrationCaption,
        narrationPairs: pairs,
        cameraFocus: cam,
        actions,
      };
    }
  );

  const plan: ExperimentPlan = {
    title: String(parsed.title || 'Digital Logic Experiment'),
    titleHindi: String(parsed.titleHindi || 'डिजिटल इलेक्ट्रॉनिक्स प्रयोग'),
    equation: String(parsed.equation || 'A + B'),
    inputMap,
    outputLed,
    steps,
  };

  return { plan, modelUsed: result.model };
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
