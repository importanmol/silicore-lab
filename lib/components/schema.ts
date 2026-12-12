import { z } from 'zod';

export const PinTypeSchema = z.enum([
  'input',
  'output',
  'vcc',
  'gnd',
  'nc',
  'clock',
  'reset',
  'enable',
]);

export type PinType = z.infer<typeof PinTypeSchema>;

export const ComponentPinSchema = z.object({
  number: z.number().int().positive(),
  name: z.string().min(1),
  type: PinTypeSchema,
  description: z.string().min(1),
  descriptionHi: z.string().min(1),
});

export type ComponentPin = z.infer<typeof ComponentPinSchema>;

export const ComponentKindSchema = z.enum([
  'ic',
  'passive',
  'led',
  'switch',
  'display',
  'source',
  'wire',
  'tool',
]);

export type ComponentKind = z.infer<typeof ComponentKindSchema>;

export const ComponentPackageSchema = z.enum([
  'DIP-8',
  'DIP-14',
  'DIP-16',
  'DIP-18',
  'DIP-24',
  'axial',
  'radial',
  '5mm',
  '7seg',
  'bar10',
  'TO-92',
  'DO-41',
  'DO-35',
  'pot',
  'toggle',
  'dip-sw',
  'tactile',
  'rotary',
  'module',
  'probe',
  'wire',
]);

export type ComponentPackage = z.infer<typeof ComponentPackageSchema>;

export const FootprintSchema = z.object({
  widthPitch: z.number().positive(),
  rows: z.number().int().positive(),
  pinCount: z.number().int().nonnegative(),
  placementRule: z.string().min(1),
  placementRuleHi: z.string().min(1),
});

export type ComponentFootprint = z.infer<typeof FootprintSchema>;

export const ElectricalSpecSchema = z.object({
  vccMin: z.number().nullable(),
  vccMax: z.number().nullable(),
  vccTypical: z.number().nullable(),
  family: z.enum(['TTL', 'CMOS', '-']),
  logicHighMin: z.number().nullable(),
  logicLowMax: z.number().nullable(),
  propagationDelayNs: z.number().nullable(),
  maxFanout: z.number().int().nullable(),
  powerNote: z.string().min(1),
});

export type ElectricalSpec = z.infer<typeof ElectricalSpecSchema>;

export const TruthTableSchema = z.object({
  kind: z.literal('truthTable'),
  inputs: z.array(z.string().min(1)).min(1),
  outputs: z.array(z.string().min(1)).min(1),
  rows: z.array(
    z.object({
      in: z.array(z.enum(['0', '1'])),
      out: z.array(z.enum(['0', '1'])),
    })
  ),
  expression: z.string().min(1),
});

export type TruthTableBehavior = z.infer<typeof TruthTableSchema>;

export const FunctionTableSchema = z.object({
  kind: z.literal('function'),
  functionKey: z.string().min(1),
  headers: z.array(z.string().min(1)).min(2),
  rows: z.array(z.array(z.string().min(1))).min(1),
  summary: z.string().min(1),
});

export type FunctionBehavior = z.infer<typeof FunctionTableSchema>;

export const ComponentBehaviorSchema = z.discriminatedUnion('kind', [
  TruthTableSchema,
  FunctionTableSchema,
]);

export type ComponentBehavior = z.infer<typeof ComponentBehaviorSchema>;

export const DifficultySchema = z.enum(['basic', 'intermediate', 'advanced']);
export type DifficultyLevel = z.infer<typeof DifficultySchema>;

export const CategoryIdSchema = z.enum([
  'ic-logic-gates',
  'ic-flip-flops',
  'ic-counters',
  'ic-shift-registers',
  'ic-decoders-encoders',
  'ic-mux-demux',
  'ic-arithmetic',
  'ic-memory',
  'ic-timers-misc',
  'passive-resistors',
  'passive-capacitors',
  'passive-potentiometers',
  'passive-inductors',
  'led-displays',
  'switches-inputs',
  'diodes-transistors',
  'sources-clocks',
  'wires-tools',
]);

export type CategoryId = z.infer<typeof CategoryIdSchema>;

export const ModelKeySchema = z.enum([
  'dip-ic',
  'resistor-axial',
  'capacitor-ceramic',
  'capacitor-electrolytic',
  'potentiometer',
  'inductor',
  'led-5mm',
  'seven-segment',
  'led-bar',
  'toggle-switch',
  'dip-switch',
  'push-button',
  'pulser',
  'rotary-switch',
  'diode-axial',
  'transistor-to92',
  'source-module',
  'jumper-wire',
  'probe-tool',
]);

export type ModelKey = z.infer<typeof ModelKeySchema>;

export const ComponentEntrySchema = z.object({
  id: z.string().min(2),
  partNumber: z.string().min(1),
  category: CategoryIdSchema,
  name: z.string().min(2),
  shortName: z.string().min(1),
  description: z.string().min(5),
  descriptionHi: z.string().min(5),
  kind: ComponentKindSchema,
  package: ComponentPackageSchema,
  footprint: FootprintSchema,
  pins: z.array(ComponentPinSchema),
  electrical: ElectricalSpecSchema,
  behavior: ComponentBehaviorSchema,
  tags: z.array(z.string().min(1)).min(1),
  difficulty: DifficultySchema,
  commonlyUsedIn: z.array(z.string().min(1)).min(1),
  modelKey: ModelKeySchema,
  /** Optional parametric visual metadata (e.g. resistance in ohms, led hex color, capacitor code) */
  visualParams: z
    .object({
      resistanceOhms: z.number().positive().optional(),
      bandCount: z.union([z.literal(4), z.literal(5)]).optional(),
      ledColor: z.string().optional(),
      bodyColor: z.string().optional(),
      labelCode: z.string().optional(),
      polarity: z.enum(['cc', 'ca', 'npn', 'pnp', 'zener', 'signal', 'rectifier']).optional(),
      wireColor: z.string().optional(),
    })
    .optional(),
  /** If supported natively by the existing 74xx breadboard simulation engine */
  simICType: z
    .enum(['7400', '7402', '7404', '7408', '7410', '7411', '7420', '7432', '7486', '74266'])
    .optional(),
});

export type ComponentEntry = z.infer<typeof ComponentEntrySchema>;

/** Helper to construct standard TTL 74LS electrical parameters */
export function ttlElectrical(
  propagationDelayNs = 10,
  maxFanout = 10,
  powerNote = 'Connect Pin 14 to +5V (VCC) and Pin 7 to GND before applying inputs.'
): ElectricalSpec {
  return {
    vccMin: 4.75,
    vccMax: 5.25,
    vccTypical: 5.0,
    family: 'TTL',
    logicHighMin: 2.0,
    logicLowMax: 0.8,
    propagationDelayNs,
    maxFanout,
    powerNote,
  };
}

export function cmosElectrical(
  propagationDelayNs = 18,
  maxFanout = 50,
  powerNote = 'Connect VCC to +5V and GND to 0V; tie unused CMOS inputs to GND or VCC.'
): ElectricalSpec {
  return {
    vccMin: 3.0,
    vccMax: 15.0,
    vccTypical: 5.0,
    family: 'CMOS',
    logicHighMin: 3.5,
    logicLowMax: 1.5,
    propagationDelayNs,
    maxFanout,
    powerNote,
  };
}

export function passiveElectrical(powerNote: string): ElectricalSpec {
  return {
    vccMin: null,
    vccMax: null,
    vccTypical: null,
    family: '-',
    logicHighMin: null,
    logicLowMax: null,
    propagationDelayNs: null,
    maxFanout: null,
    powerNote,
  };
}

export function dipFootprint(pinCount: 8 | 14 | 16 | 18 | 24): ComponentFootprint {
  return {
    widthPitch: pinCount / 2,
    rows: pinCount >= 24 ? 6 : 3,
    pinCount,
    placementRule:
      pinCount >= 24
        ? 'Straddles centre channel (wide 0.6" DIP-24 span)'
        : 'Straddles centre channel (rows e and f)',
    placementRuleHi:
      pinCount >= 24
        ? 'ब्रेडबोर्ड के बीच की नाली (centre channel) के पार लगाएँ (चौड़ा 0.6" DIP-24)'
        : 'ब्रेडबोर्ड के बीच की नाली (rows e और f) के पार लगाएँ',
  };
}

export interface LibraryFolder {
  id: string;
  label: string;
  labelHi: string;
  categoryId?: CategoryId;
  children?: LibraryFolder[];
}

export const LIBRARY_FOLDERS: LibraryFolder[] = [
  {
    id: 'folder-ics',
    label: 'ICs',
    labelHi: 'इंटीग्रेटेड सर्किट (ICs)',
    children: [
      { id: 'folder-logic-gates', label: 'Logic Gates', labelHi: 'लॉजिक गेट्स', categoryId: 'ic-logic-gates' },
      { id: 'folder-flip-flops', label: 'Flip-Flops & Latches', labelHi: 'फ्लिप-फ्लॉप व लैच', categoryId: 'ic-flip-flops' },
      { id: 'folder-counters', label: 'Counters', labelHi: 'काउंटर्स', categoryId: 'ic-counters' },
      { id: 'folder-shift-registers', label: 'Shift Registers', labelHi: 'शिफ्ट रजिस्टर्स', categoryId: 'ic-shift-registers' },
      { id: 'folder-decoders-encoders', label: 'Decoders & Encoders', labelHi: 'डिकोडर व एनकोडर', categoryId: 'ic-decoders-encoders' },
      { id: 'folder-mux-demux', label: 'Multiplexers & Demux', labelHi: 'मल्टीप्लेक्सर व डीमक्स', categoryId: 'ic-mux-demux' },
      { id: 'folder-arithmetic', label: 'Arithmetic', labelHi: 'अंकगणितीय (ALU/Adder)', categoryId: 'ic-arithmetic' },
      { id: 'folder-memory', label: 'Memory', labelHi: 'मेमोरी (RAM)', categoryId: 'ic-memory' },
      { id: 'folder-timers-misc', label: 'Timers & Misc', labelHi: 'टाइमर व Op-Amp', categoryId: 'ic-timers-misc' },
    ],
  },
  {
    id: 'folder-passive',
    label: 'Passive',
    labelHi: 'पैसिव कंपोनेंट्स',
    children: [
      { id: 'folder-resistors', label: 'Resistors', labelHi: 'प्रतिरोधक (Resistors)', categoryId: 'passive-resistors' },
      { id: 'folder-capacitors', label: 'Capacitors', labelHi: 'संधारित्र (Capacitors)', categoryId: 'passive-capacitors' },
      { id: 'folder-potentiometers', label: 'Potentiometers', labelHi: 'पोटेंशियोमीटर', categoryId: 'passive-potentiometers' },
      { id: 'folder-inductors', label: 'Inductors', labelHi: 'इंडक्टर', categoryId: 'passive-inductors' },
    ],
  },
  {
    id: 'folder-leds-displays',
    label: 'LEDs & Displays',
    labelHi: 'एलईडी व डिस्प्ले',
    categoryId: 'led-displays',
  },
  {
    id: 'folder-switches',
    label: 'Switches & Inputs',
    labelHi: 'स्विच व इनपुट',
    categoryId: 'switches-inputs',
  },
  {
    id: 'folder-diodes-transistors',
    label: 'Diodes & Transistors',
    labelHi: 'डायोड व ट्रांजिस्टर',
    categoryId: 'diodes-transistors',
  },
  {
    id: 'folder-sources',
    label: 'Sources & Clocks',
    labelHi: 'सप्लाई व क्लॉक',
    categoryId: 'sources-clocks',
  },
  {
    id: 'folder-wires-tools',
    label: 'Wires & Tools',
    labelHi: 'जम्पर वायर व टूल्स',
    categoryId: 'wires-tools',
  },
];
