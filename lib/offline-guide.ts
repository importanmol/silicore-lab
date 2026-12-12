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

function makeOfflineStep(
  stepNumber: number,
  title: string,
  phase: ExperimentStep['phase'],
  cameraFocus: ExperimentStep['cameraFocus'],
  captions: string[],
  actions: ExperimentStep['actions']
): ExperimentStep {
  const narrationPairs = buildNarrationPairsFromCaptions(captions);
  return {
    stepNumber,
    title,
    phase,
    narrationCaption: narrationPairs.map((p) => p.caption).join(' '),
    narrationHindi: narrationPairs.map((p) => p.speech).join(' '),
    narrationPairs,
    cameraFocus,
    actions,
  };
}

export function buildOfflineTemplatePlan(topic?: string): ExperimentPlan {
  const label = topic?.trim() || 'AND Gate (7408)';
  return {
    title: `${label} — Offline Guided Lab`,
    titleHindi: `${label} (Offline Template)`,
    equation: 'A · B',
    inputMap: { A: 9, B: 8 },
    outputLed: 9,
    steps: [
      makeOfflineStep(
        1,
        'Clear bench & introduce AND gate',
        'setup',
        'bench',
        [
          'Ab hum breadboard clear karke 7408 AND gate experiment start karte hain.',
          'Is circuit ki Boolean equation Y = A · B hai.',
        ],
        [{ type: 'clear' }]
      ),
      makeOfflineStep(
        2,
        'Place IC 7408 on breadboard',
        'place_ic',
        'breadboard',
        [
          'Ab hum breadboard par column 13 par IC 7408 lagate hain.',
          'Ye Quad 2-input AND gate IC hai jisme pin 14 VCC aur pin 7 ground hota hai.',
        ],
        [{ type: 'place_ic', icType: '7408', board: 0, col: 12 }]
      ),
      makeOfflineStep(
        3,
        'Connect +5V power and GND rails',
        'power_wire',
        'power',
        [
          'Sabse pehle +5V supply ko top rail se aur GND ko ground rail se connect karo.',
          'Ab IC ke pin 14 ko +5V aur pin 7 ko GND rail se attach karo.',
        ],
        [
          { type: 'add_wire', a: 't:vcc0', b: 'r:tp:20', color: 'red' },
          { type: 'add_wire', a: 't:gnd0', b: 'r:mn:24', color: 'black' },
          { type: 'add_wire', a: 'h:0:12:i', b: 'r:tp:12', color: 'red' },
          { type: 'add_wire', a: 'h:0:18:b', b: 'r:mn:18', color: 'black' },
        ]
      ),
      makeOfflineStep(
        4,
        'Wire inputs I9, I8 and output LED O9',
        'signal_wire',
        'breadboard',
        [
          'Switch I9 ko pin 1 aur switch I8 ko pin 2 par connect karo.',
          'Gate output pin 3 ko output LED O9 se jodo.',
        ],
        [
          { type: 'add_wire', a: 't:s9', b: 'h:0:12:c', color: 'blue' },
          { type: 'add_wire', a: 't:s8', b: 'h:0:13:c', color: 'green' },
          { type: 'add_wire', a: 'h:0:14:d', b: 't:l9', color: 'yellow' },
        ]
      ),
      makeOfflineStep(
        5,
        'Test truth table case A=1, B=1',
        'test_input',
        'outputs',
        [
          'Ab dono switches I9 aur I8 ko HIGH one par set karo.',
          'Dono inputs high hone par output LED O9 ON ho jaati hai.',
        ],
        [{ type: 'set_switches', switches: [{ index: 9, value: 1 }, { index: 8, value: 1 }] }]
      ),
    ],
  };
}
