export type ICType =
  | '7400'
  | '7402'
  | '7404'
  | '7408'
  | '7410'
  | '7411'
  | '7420'
  | '7432'
  | '7486'
  | '74266';

export type LogicFunction = 'AND' | 'NAND' | 'OR' | 'NOR' | 'XOR' | 'XNOR' | 'NOT';

export interface ICDefinition {
  type: ICType;
  fn: LogicFunction;
  title: string;
  shortName: string;
  eq: string;
  partCode: string;
  /** Each sub-array is [...inputPins, outputPin] */
  gates: number[][];
  vccPin: number;
  gndPin: number;
}

export interface ICInstance {
  id: string;
  type: ICType;
  /** 0 = upper breadboard, 1 = lower breadboard */
  board: 0 | 1;
  /** 0-indexed left column (pin 1 column), 0..53 */
  col: number;
}

export type WireColorName =
  | 'red'
  | 'black'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'orange'
  | 'white'
  | 'purple';

export interface WireArchOffset {
  x: number;
  y: number;
  z: number;
}

export interface WireInstance {
  id: string;
  a: string;
  b: string;
  color: WireColorName;
  /** Optional real-time user-dragged curve bend offset in world units */
  archOffset?: WireArchOffset;
}

export interface CircuitState {
  ics: ICInstance[];
  wires: WireInstance[];
}

export interface KitInputs {
  /** 16 toggle switches I0..I15 */
  sw: number[];
  /** Pulser P1 and P2 momentary states */
  p1: number;
  p2: number;
  /** Live clock states */
  clk: {
    c1: number;
    c10: number;
    c100: number;
    c1k: number;
    c10k: number;
  };
}

export type LogicLevel = 0 | 1 | 'X' | undefined;

export interface CircuitWarning {
  key: string;
  level: 'warn' | 'bad';
  msg: string;
  focusNodeId?: string;
  icId?: string;
}

export interface GateTraceEntry {
  key: string;
  icId: string;
  icType: ICType;
  fn: LogicFunction;
  board: 0 | 1;
  col: number;
  gateIndex: number;
  inputPins: number[];
  outputPin: number;
  outNodeId: string;
  powered: boolean;
  value: 0 | 1 | undefined;
  /** Three-valued strict simulation value (undefined if unpowered, floating input, or contention) */
  strictValue?: 0 | 1 | undefined;
  /** Reason when strictValue is undefined */
  reason?: string;
  connectedLeds: number[];
}

export interface SimulationResult {
  leds: number[];
  /** Three-valued LED states (0 | 1 | undefined) for truth table & verifier (never coerces undefined to 0) */
  ledStates: LogicLevel[];
  /** Human-readable reason when ledStates[i] is undefined or 'X' */
  ledReasons: (string | undefined)[];
  /** Decoded BCD digits for DIS0..DIS3 (0..15 or null if unconnected) */
  sevenSeg: (number | null)[];
  probeValue: LogicLevel;
  warnings: CircuitWarning[];
  gateTraces: GateTraceEntry[];
  netValue: (nodeId: string) => LogicLevel;
}

export type ToolMode = 'wire' | 'ic' | 'erase';

export type CameraPreset = 'bench' | 'top' | 'breadboard' | 'inputs' | 'outputs' | 'power';

export type ExperimentAction =
  | { type: 'clear' }
  | { type: 'place_ic'; icType: ICType; board: 0 | 1; col: number }
  | { type: 'add_wire'; a: string; b: string; color: WireColorName }
  | { type: 'set_switches'; switches: { index: number; value: 0 | 1 }[] }
  | { type: 'highlight_node'; nodeId: string };

export interface NarrationPair {
  caption: string;
  speech: string;
}

export interface ExperimentStep {
  stepNumber: number;
  title: string;
  phase: 'setup' | 'place_ic' | 'power_wire' | 'signal_wire' | 'test_input' | 'summary';
  /** Devanagari speech text sent to TTS */
  narrationHindi: string;
  /** Hinglish Roman caption shown on screen */
  narrationCaption?: string;
  /** Sentence-aligned { caption, speech } pairs */
  narrationPairs?: NarrationPair[];
  /** R4 expected netlist fingerprint after executing this step */
  expectedNetlistHash?: string;
  cameraFocus: CameraPreset;
  actions: ExperimentAction[];
}

export interface ExperimentPlan {
  title: string;
  titleHindi: string;
  equation: string;
  inputMap: Record<string, number>;
  outputLed: number;
  steps: ExperimentStep[];
}
