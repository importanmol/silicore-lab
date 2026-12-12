import { describe, expect, it, vi } from 'vitest';
import {
  digitsToDevanagari,
  latinToDevanagariSpeech,
  numberToEnglishWordsDevanagari,
  splitNarrationSentences,
  validateSpeech,
} from '../narration-transliterator';
import { normalizeAndValidateStepPairs } from '../ai-lab';
import { buildOfflineTemplatePlan } from '../offline-guide';

describe('narration-transliterator', () => {
  it('converts all 10 IC part numbers digit by digit', () => {
    const ics = [
      ['7400', 'सेवन फोर जीरो जीरो'],
      ['7402', 'सेवन फोर जीरो टू'],
      ['7404', 'सेवन फोर जीरो फोर'],
      ['7408', 'सेवन फोर जीरो एट'],
      ['7410', 'सेवन फोर वन जीरो'],
      ['7411', 'सेवन फोर वन वन'],
      ['7420', 'सेवन फोर टू जीरो'],
      ['7432', 'सेवन फोर थ्री टू'],
      ['7486', 'सेवन फोर एट सिक्स'],
      ['74266', 'सेवन फोर टू सिक्स सिक्स'],
    ] as const;

    for (const [num, expected] of ics) {
      expect(digitsToDevanagari(num)).toBe(expected);
    }
  });

  it('converts pins 1..14 to English number words in Devanagari', () => {
    const expected = [
      'वन',
      'टू',
      'थ्री',
      'फोर',
      'फाइव',
      'सिक्स',
      'सेवन',
      'एट',
      'नाइन',
      'टेन',
      'इलेवन',
      'ट्वेल्व',
      'थर्टीन',
      'फोर्टीन',
    ];
    for (let pin = 1; pin <= 14; pin++) {
      expect(numberToEnglishWordsDevanagari(pin)).toBe(expected[pin - 1]);
    }
  });

  it('handles +5V, Boolean symbols, glossary terms, and unknown words with zero [A-Za-z0-9]', () => {
    const samples = [
      'Ab hum breadboard par IC 7408 lagate hain. Ye Quad 2-input AND gate hai.',
      'Pin 14 ko +5V aur pin 7 ko GND par attach karo.',
      "Boolean equation A + B, A', A·B aur A ⊕ B ko LED O9 par verify karo.",
      'Zyxwvut unknownword check karte hain.',
    ];

    for (const caption of samples) {
      const speech = latinToDevanagariSpeech(caption);
      expect(speech).not.toMatch(/[A-Za-z0-9]/);
      expect(splitNarrationSentences(speech).length).toBe(
        splitNarrationSentences(caption).length
      );
      expect(validateSpeech(caption, speech)).toBeNull();
    }

    expect(latinToDevanagariSpeech('Pin 14 +5V')).toContain('प्लस फाइव वोल्ट');
    expect(latinToDevanagariSpeech("A'")).toContain('ए नॉट');
    expect(latinToDevanagariSpeech('A ⊕ B')).toContain('एक्स-ओआर');
  });

  it('detects invalid speech and falls back deterministically', () => {
    expect(validateSpeech('Hello world.', 'हेलो world.')).toMatch(/Latin letters/);
    expect(validateSpeech('One. Two.', 'एक।')).toMatch(/Sentence count mismatch/);

    const { pairs, validationErrors } = normalizeAndValidateStepPairs([
      { caption: 'Connect pin 14 to +5V.', speech: 'Connect पिन 14 to +5V.' },
    ]);
    expect(validationErrors.length).toBeGreaterThan(0);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].speech).not.toMatch(/[A-Za-z0-9]/);
  });

  it('offline template plan produces valid { caption, speech } pairs', () => {
    const plan = buildOfflineTemplatePlan('AND Gate');
    expect(plan.steps.length).toBeGreaterThanOrEqual(4);
    for (const step of plan.steps) {
      expect(step.narrationPairs?.length).toBeGreaterThan(0);
      for (const pair of step.narrationPairs ?? []) {
        expect(validateSpeech(pair.caption, pair.speech)).toBeNull();
      }
    }
  });
});
