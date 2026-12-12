const DIGIT_WORDS: Record<string, string> = {
  '0': 'जीरो',
  '1': 'वन',
  '2': 'टू',
  '3': 'थ्री',
  '4': 'फोर',
  '5': 'फाइव',
  '6': 'सिक्स',
  '7': 'सेवन',
  '8': 'एट',
  '9': 'नाइन',
};

const ONES_WORDS = [
  'जीरो',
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
  'फिफ्टीन',
  'सिक्सटीन',
  'सेवनटीन',
  'एटीन',
  'नाइनटीन',
];

const TENS_WORDS: Record<number, string> = {
  20: 'ट्वेंटी',
  30: 'थर्टी',
  40: 'फोर्टी',
  50: 'फिफ्टी',
  60: 'सिक्स्टी',
  70: 'सेवंटी',
  80: 'एटी',
  90: 'नाइंटी',
};

export function numberToEnglishWordsDevanagari(n: number): string {
  const num = Math.trunc(Math.abs(n));
  if (num < 20) return ONES_WORDS[num];
  if (num < 100) {
    const tens = Math.floor(num / 10) * 10;
    const rem = num % 10;
    return rem === 0 ? TENS_WORDS[tens] : `${TENS_WORDS[tens]} ${ONES_WORDS[rem]}`;
  }
  if (num < 1000) {
    const hundreds = Math.floor(num / 100);
    const rem = num % 100;
    const prefix = `${ONES_WORDS[hundreds]} हंड्रेड`;
    return rem === 0 ? prefix : `${prefix} ${numberToEnglishWordsDevanagari(rem)}`;
  }
  return digitsToDevanagari(String(num));
}

export function digitsToDevanagari(str: string): string {
  return str
    .split('')
    .map((ch) => DIGIT_WORDS[ch] ?? '')
    .filter(Boolean)
    .join(' ');
}

export const LAB_GLOSSARY: Record<string, string> = {
  // Electronics & Lab terms
  ic: 'आईसी',
  ics: 'आईसीज़',
  pin: 'पिन',
  pins: 'पिन्स',
  wire: 'वायर',
  wires: 'वायर्स',
  jumper: 'जम्पर',
  breadboard: 'ब्रेडबोर्ड',
  gate: 'गेट',
  gates: 'गेट्स',
  and: 'एंड',
  or: 'ऑर',
  not: 'नॉट',
  nand: 'नैंड',
  nor: 'नॉर',
  xor: 'एक्स-ओआर',
  xnor: 'एक्स-नॉर',
  gnd: 'ग्राउंड',
  ground: 'ग्राउंड',
  vcc: 'वीसीसी',
  led: 'एलईडी',
  leds: 'एलईडीज़',
  switch: 'स्विच',
  switches: 'स्विचेज़',
  input: 'इनपुट',
  inputs: 'इनपुट्स',
  output: 'आउटपुट',
  outputs: 'आउटपुट्स',
  truth: 'ट्रुथ',
  table: 'टेबल',
  high: 'हाई',
  low: 'लो',
  one: 'वन',
  zero: 'जीरो',
  attach: 'अटैच',
  connect: 'कनेक्ट',
  connected: 'कनेक्टेड',
  volt: 'वोल्ट',
  volts: 'वोल्ट्स',
  plus: 'प्लस',
  quad: 'क्वाड',
  hex: 'हेक्स',
  triple: 'ट्रिपल',
  dual: 'डुअल',
  inverter: 'इन्वर्टर',
  power: 'पावर',
  supply: 'सप्लाई',
  rail: 'रेल',
  rails: 'रेल्स',
  column: 'कॉलम',
  col: 'कॉलम',
  row: 'रो',
  step: 'स्टेप',
  experiment: 'एक्सपेरिमेंट',
  circuit: 'सर्किट',
  boolean: 'बूलियन',
  equation: 'इक्वेशन',
  logic: 'लॉजिक',
  level: 'लेवल',
  on: 'ऑन',
  off: 'ऑफ',
  red: 'रेड',
  black: 'ब्लैक',
  blue: 'ब्लू',
  green: 'ग्रीन',
  yellow: 'येलो',
  orange: 'ऑरेंज',
  white: 'व्हाइट',
  purple: 'पर्पल',
  board: 'बोर्ड',
  trainer: 'ट्रेनर',
  kit: 'किट',
  verify: 'वेरिफाई',
  test: 'टेस्ट',
  testing: 'टेस्टिंग',
  toggle: 'टॉगल',
  clear: 'क्लियर',
  check: 'चेक',
  signal: 'सिग्नल',
  flow: 'फ्लो',
  // Common Hinglish words
  ab: 'अब',
  hum: 'हम',
  ham: 'हम',
  par: 'पर',
  pe: 'पे',
  lagate: 'लगाते',
  lagao: 'लगाओ',
  lagayenge: 'लगाएंगे',
  hain: 'हैं',
  hai: 'है',
  ye: 'ये',
  yeh: 'यह',
  ek: 'एक',
  ko: 'को',
  se: 'से',
  tak: 'तक',
  aur: 'और',
  or_: 'और',
  me: 'में',
  mein: 'में',
  ka: 'का',
  ki: 'की',
  ke: 'के',
  karo: 'करो',
  karte: 'करते',
  karenge: 'करेंगे',
  dekh: 'देख',
  dekho: 'देखो',
  sakte: 'सकते',
  ho: 'हो',
  is: 'इस',
  iske: 'इसके',
  iska: 'इसका',
  baad: 'बाद',
  pehle: 'पहले',
  sabse: 'सबसे',
  jodte: 'जोड़ते',
  jodo: 'जोड़ो',
  chalega: 'चलेगा',
  jalega: 'जलेगा',
  bujhega: 'बुझेगा',
  dekhte: 'देखते',
  chaliye: 'चलिए',
  toh: 'तो',
  to: 'तो',
  bhi: 'भी',
  nahi: 'नहीं',
  agar: 'अगर',
  jab: 'जब',
  tab: 'तब',
  dono: 'दोनों',
  saath: 'साथ',
  liye: 'लिए',
};

const LETTER_NAMES: Record<string, string> = {
  a: 'ए',
  b: 'बी',
  c: 'सी',
  d: 'डी',
  e: 'ई',
  f: 'एफ',
  g: 'जी',
  h: 'एच',
  i: 'आई',
  j: 'जे',
  k: 'के',
  l: 'एल',
  m: 'एम',
  n: 'एन',
  o: 'ओ',
  p: 'पी',
  q: 'क्यू',
  r: 'आर',
  s: 'एस',
  t: 'टी',
  u: 'यू',
  v: 'वी',
  w: 'डब्ल्यू',
  x: 'एक्स',
  y: 'वाई',
  z: 'ज़ेड',
};

const PHONETIC_DIGRAPHS: Array<[string, string]> = [
  ['sh', 'श'],
  ['ch', 'च'],
  ['th', 'थ'],
  ['dh', 'ध'],
  ['ph', 'फ'],
  ['bh', 'भ'],
  ['kh', 'ख'],
  ['gh', 'घ'],
  ['jh', 'झ'],
  ['ee', 'ई'],
  ['oo', 'ऊ'],
  ['ai', 'ऐ'],
  ['au', 'औ'],
  ['aa', 'आ'],
];

const PHONETIC_SINGLE: Record<string, string> = {
  a: 'अ',
  b: 'ब',
  c: 'क',
  d: 'द',
  e: 'ए',
  f: 'फ',
  g: 'ग',
  h: 'ह',
  i: 'इ',
  j: 'ज',
  k: 'क',
  l: 'ल',
  m: 'म',
  n: 'न',
  o: 'ओ',
  p: 'प',
  q: 'क',
  r: 'र',
  s: 'स',
  t: 'त',
  u: 'उ',
  v: 'व',
  w: 'व',
  x: 'क्स',
  y: 'य',
  z: 'ज़',
};

function phoneticTransliterateWord(word: string): string {
  const lower = word.toLowerCase();
  if (lower.length === 1 && LETTER_NAMES[lower]) {
    return LETTER_NAMES[lower];
  }
  let out = '';
  let i = 0;
  while (i < lower.length) {
    const two = lower.slice(i, i + 2);
    const digraph = PHONETIC_DIGRAPHS.find(([k]) => k === two);
    if (digraph) {
      out += digraph[1];
      i += 2;
      continue;
    }
    const ch = lower[i];
    out += PHONETIC_SINGLE[ch] ?? '';
    i += 1;
  }
  return out || 'शब्द';
}

function convertToken(token: string): string {
  if (!token) return '';

  // +5V or 5V
  const voltMatch = /^(\+)?(\d+)v$/i.exec(token);
  if (voltMatch) {
    const plusPrefix = voltMatch[1] ? 'प्लस ' : '';
    const numWord = numberToEnglishWordsDevanagari(Number(voltMatch[2]));
    return `${plusPrefix}${numWord} वोल्ट`;
  }

  // Switch/LED/Pin identifiers like I9, O9, I15, O0
  const ioMatch = /^([io])(\d{1,2})$/i.exec(token);
  if (ioMatch) {
    const letter = LETTER_NAMES[ioMatch[1].toLowerCase()] ?? ioMatch[1];
    const numWord = numberToEnglishWordsDevanagari(Number(ioMatch[2]));
    return `${letter} ${numWord}`;
  }

  // 4+ digit IC / part numbers (7400, 7408, 74266, etc.) -> digit by digit
  if (/^\d{4,}$/.test(token)) {
    return digitsToDevanagari(token);
  }

  // Smaller numbers (pins 1..14, columns 0..59, etc.) -> English number words
  if (/^\d+$/.test(token)) {
    return numberToEnglishWordsDevanagari(Number(token));
  }

  // Pure Devanagari or punctuation
  if (!/[A-Za-z0-9]/.test(token)) {
    return token;
  }

  // Hyphenated tokens like 2-input or gate-by-gate
  if (token.includes('-')) {
    return token
      .split('-')
      .map((part) => convertToken(part))
      .filter(Boolean)
      .join(' ');
  }

  // Single uppercase Boolean variable like A, B, C, Y
  if (/^[A-Z]$/.test(token)) {
    return LETTER_NAMES[token.toLowerCase()] ?? token;
  }

  const lower = token.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(LAB_GLOSSARY, lower)) {
    return LAB_GLOSSARY[lower];
  }

  // Mixed alphanumeric like 74LS08
  if (/[a-zA-Z]/.test(token) && /\d/.test(token)) {
    return token
      .replace(/([a-zA-Z]+|\d+)/g, (seg) => ` ${convertToken(seg)} `)
      .trim()
      .replace(/\s+/g, ' ');
  }

  // Pure Devanagari or punctuation
  if (!/[A-Za-z0-9]/.test(token)) {
    return token;
  }

  return phoneticTransliterateWord(token);
}

export function splitNarrationSentences(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[।.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [cleaned];
}

export function latinToDevanagariSpeech(caption: string): string {
  const sentences = splitNarrationSentences(caption);
  if (sentences.length === 0) return '';

  const convertedSentences = sentences.map((sentence) => {
    let s = sentence.trim();
    // Replace trailing sentence punctuation with Devanagari danda (or ? / !)
    const endsWithQ = s.endsWith('?');
    const endsWithBang = s.endsWith('!');
    s = s.replace(/[।.!?]+$/, '');

    // Symbol replacements before tokenizing
    s = s
      .replace(/([A-Za-z])'/g, '$1 नॉट')
      .replace(/\s*⊕\s*/g, ' एक्स-ओआर ')
      .replace(/\s*·\s*/g, ' एंड ')
      .replace(/\s*\+\s*(?=[A-Za-z(])/g, ' प्लस ')
      .replace(/\s*=\s*/g, ' बराबर ')
      .replace(/\s*(?:->|→)\s*/g, ' से ');

    const tokens = s.split(/\s+/).filter(Boolean);
    const mapped = tokens.map((rawTok) => {
      // Preserve leading/trailing commas or parentheses
      const match = /^([(\["']*)([^)\]"',]+)([)\]"',]*)$/.exec(rawTok);
      if (!match) return convertToken(rawTok);
      const [, lead, core, trail] = match;
      const converted = convertToken(core);
      const safeTrail = trail.includes(',') ? ',' : '';
      return `${converted}${safeTrail}`;
    });

    const body = mapped
      .join(' ')
      .replace(/[A-Za-z0-9]/g, '')
      .replace(/\s+,/g, ',')
      .replace(/\s+/g, ' ')
      .trim();

    const endPunct = endsWithQ ? '?' : endsWithBang ? '!' : '।';
    return body ? `${body}${endPunct}` : `स्टेप पूरा हुआ${endPunct}`;
  });

  return convertedSentences.join(' ');
}

export function validateSpeech(caption: string, speech: string): string | null {
  if (!speech || !speech.trim()) {
    return 'Speech text is empty.';
  }
  if (/[A-Za-z0-9]/.test(speech)) {
    return 'Speech text must not contain Latin letters [A-Za-z] or digits [0-9].';
  }
  const capCount = splitNarrationSentences(caption).length;
  const spCount = splitNarrationSentences(speech).length;
  if (capCount > 0 && capCount !== spCount) {
    return `Sentence count mismatch: caption has ${capCount} sentences but speech has ${spCount}.`;
  }
  return null;
}
