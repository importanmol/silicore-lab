import type { WireColorName } from './circuit-types';

/**
 * Physical geometry specification for the Vinytics DL-ADTKP Digital Electronics Kit.
 * 1 world unit = 2.54 mm (standard 0.1" DIP breadboard pitch).
 */
export const PW = 104; // Panel width (X: -52 .. +52)
export const PD = 78; // Panel depth (Z: -39 .. +39)
export const PANEL_THICKNESS = 2.2;

export const COLS = 60;
export const BW = 63; // Dual breadboard width
export const BD = 33.4; // Dual breadboard depth
export const BB_CX = -7.0; // Breadboard X center
export const BB_CZ = 0.4; // Breadboard Z center
export const BB_TOP = 1.65; // Breadboard top surface height above panel (Y=0)

export const NEAR_ROWS = ['a', 'b', 'c', 'd', 'e'] as const;
export const FAR_ROWS = ['f', 'g', 'h', 'i', 'j'] as const;
export type BreadboardRow = (typeof NEAR_ROWS)[number] | (typeof FAR_ROWS)[number];

/** Breadboard trench Z coordinates in world space */
export const BB_TRENCH_Z: Record<0 | 1, number> = {
  0: -6.8,
  1: 7.8,
};

/** Relative Z offset from a breadboard's center trench */
export const ROW_REL_Z: Record<BreadboardRow, number> = {
  j: -5.0,
  i: -4.0,
  h: -3.0,
  g: -2.0,
  f: -1.0,
  e: 1.0,
  d: 2.0,
  c: 3.0,
  b: 4.0,
  a: 5.0,
};

export type RailId = 'tp' | 'tn' | 'mp' | 'mn' | 'bp' | 'bn';

/** World Z coordinate of each horizontal power rail */
export const RAIL_WORLD_Z: Record<RailId, number> = {
  tp: -14.8,
  tn: -13.6,
  mp: -0.2,
  mn: 1.0,
  bp: 14.4,
  bn: 15.6,
};

export function colToWorldX(col: number): number {
  return BB_CX - 29.5 + col;
}

export function worldXToCol(x: number): number {
  return Math.round(x - (BB_CX - 29.5));
}

export function railHoleValid(col: number): boolean {
  // Standard breadboard 5-hole groups separated by 1-hole gap
  return col >= 2 && col <= 57 && (col - 2) % 6 !== 5;
}

export function holeId(board: 0 | 1, col: number, row: BreadboardRow): string {
  return `h:${board}:${col}:${row}`;
}

export function railId(rail: RailId, col: number): string {
  return `r:${rail}:${col}`;
}

export type TerminalKind =
  | 'vcc'
  | 'gnd'
  | 'sw'
  | 'led'
  | 'pulse'
  | 'clk'
  | 'seg'
  | 'probe'
  | 'var';

export interface PanelTerminal {
  id: string;
  label: string;
  x: number;
  z: number;
  kind: TerminalKind;
}

export function switchWorldX(index: number): number {
  // I15 on far left (-31.5) .. I0 on far right (+48.0), step 5.3
  return 48.0 - index * 5.3;
}

export function ledWorldX(index: number): number {
  // O15 on left (-6.0) .. O0 on right (+48.0), step 3.6
  return 48.0 - index * 3.6;
}

export const PANEL_TERMINALS: PanelTerminal[] = (() => {
  const list: PanelTerminal[] = [];

  // +5V supply sockets (4 taps in 2x2 grid)
  list.push(
    { id: 't:vcc0', label: '+5V', x: -3.5, z: -23.8, kind: 'vcc' },
    { id: 't:vcc1', label: '+5V', x: 0.2, z: -23.8, kind: 'vcc' },
    { id: 't:vcc2', label: '+5V', x: -3.5, z: -20.5, kind: 'vcc' },
    { id: 't:vcc3', label: '+5V', x: 0.2, z: -20.5, kind: 'vcc' }
  );

  // GND supply sockets (4 taps in 2x2 grid)
  list.push(
    { id: 't:gnd0', label: 'GND', x: 5.8, z: -23.8, kind: 'gnd' },
    { id: 't:gnd1', label: 'GND', x: 10.0, z: -23.8, kind: 'gnd' },
    { id: 't:gnd2', label: 'GND', x: 5.8, z: -20.5, kind: 'gnd' },
    { id: 't:gnd3', label: 'GND', x: 10.0, z: -20.5, kind: 'gnd' }
  );

  // 16 Digital Output LED sockets (O15 .. O0)
  for (let i = 0; i < 16; i++) {
    list.push({
      id: `t:l${i}`,
      label: `O${i}`,
      x: ledWorldX(i),
      z: -28.4,
      kind: 'led',
    });
  }

  // 16 Digital Input Switch sockets (I15 .. I0)
  for (let i = 0; i < 16; i++) {
    list.push({
      id: `t:s${i}`,
      label: `I${i}`,
      x: switchWorldX(i),
      z: 29.0,
      kind: 'sw',
    });
  }

  // 4-Digit BCD Seven-Segment Display sockets: DIS3, DIS2 (left), DIS1, DIS0 (right)
  const segConfigs: { digit: number; baseX: number; z: number }[] = [
    { digit: 3, baseX: -44.0, z: -24.5 },
    { digit: 2, baseX: -44.0, z: -20.8 },
    { digit: 1, baseX: -25.0, z: -24.5 },
    { digit: 0, baseX: -25.0, z: -20.8 },
  ];
  const bitNames = ['A', 'B', 'C', 'D'] as const;
  for (const cfg of segConfigs) {
    bitNames.forEach((bit, bi) => {
      list.push({
        id: `t:d${cfg.digit}:${bit}`,
        label: `DIS${cfg.digit} ${bit}`,
        x: cfg.baseX + bi * 3.8,
        z: cfg.z,
        kind: 'seg',
      });
    });
  }

  // Variable +/-15V sockets (decorative/groundable)
  list.push(
    { id: 't:varp', label: '+15V', x: 30.8, z: -22.8, kind: 'var' },
    { id: 't:varg1', label: 'GND', x: 35.8, z: -22.8, kind: 'gnd' },
    { id: 't:varm', label: '-15V', x: 42.2, z: -22.8, kind: 'var' },
    { id: 't:varg2', label: 'GND', x: 47.2, z: -22.8, kind: 'gnd' }
  );

  // Logic Probe input socket (LP)
  list.push({
    id: 't:lp',
    label: 'LP',
    x: 45.8,
    z: -1.4,
    kind: 'probe',
  });

  // Pulser P1 / P2 complementary outputs
  list.push(
    { id: 't:p1', label: 'P1', x: 30.8, z: 11.4, kind: 'pulse' },
    { id: 't:p1n', label: "P1'", x: 30.8, z: 16.2, kind: 'pulse' },
    { id: 't:p2', label: 'P2', x: 47.4, z: 11.4, kind: 'pulse' },
    { id: 't:p2n', label: "P2'", x: 47.4, z: 16.2, kind: 'pulse' }
  );

  // TTL Clock 5 frequencies (bottom-left)
  const clkDefs = [
    { id: 't:clk1', label: '1Hz', x: -48.6 },
    { id: 't:clk10', label: '10Hz', x: -45.6 },
    { id: 't:clk100', label: '100Hz', x: -42.6 },
    { id: 't:clk1k', label: '1KHz', x: -39.6 },
    { id: 't:clk10k', label: '10KHz', x: -36.6 },
  ];
  for (const c of clkDefs) {
    list.push({
      id: c.id,
      label: c.label,
      x: c.x,
      z: 35.2,
      kind: 'clk',
    });
  }

  return list;
})();

export interface KitNodePos {
  id: string;
  x: number;
  y: number;
  z: number;
  rad: number;
}

export const ALL_KIT_NODES: KitNodePos[] = (() => {
  const arr: KitNodePos[] = [];
  const allRows: BreadboardRow[] = [...FAR_ROWS, ...NEAR_ROWS];

  // Dual 60-column breadboard holes
  for (const board of [0, 1] as const) {
    const tz = BB_TRENCH_Z[board];
    for (let c = 0; c < COLS; c++) {
      const x = colToWorldX(c);
      for (const r of allRows) {
        arr.push({
          id: holeId(board, c, r),
          x,
          y: BB_TOP,
          z: tz + ROW_REL_Z[r],
          rad: 0.56,
        });
      }
    }
  }

  // 3 Dual power rails (top, mid, bot)
  const rails: RailId[] = ['tp', 'tn', 'mp', 'mn', 'bp', 'bn'];
  for (const r of rails) {
    const z = RAIL_WORLD_Z[r];
    for (let c = 0; c < COLS; c++) {
      if (!railHoleValid(c)) continue;
      arr.push({
        id: railId(r, c),
        x: colToWorldX(c),
        y: BB_TOP,
        z,
        rad: 0.56,
      });
    }
  }

  // Panel sockets
  for (const t of PANEL_TERMINALS) {
    arr.push({
      id: t.id,
      x: t.x,
      y: 0.65,
      z: t.z,
      rad: 0.96,
    });
  }

  return arr;
})();

export const KIT_NODE_MAP = new Map<string, KitNodePos>(
  ALL_KIT_NODES.map((n) => [n.id, n])
);

export const WIRE_COLOR_HEX: Record<WireColorName, number> = {
  red: 0xd93025,
  black: 0x22262b,
  blue: 0x2563eb,
  green: 0x16a34a,
  yellow: 0xeab308,
  orange: 0xf97316,
  white: 0xe7e5e4,
  purple: 0x9333ea,
};

export const WIRE_COLOR_CSS: Record<WireColorName, string> = {
  red: '#d93025',
  black: '#22262b',
  blue: '#2563eb',
  green: '#16a34a',
  yellow: '#eab308',
  orange: '#f97316',
  white: '#e7e5e4',
  purple: '#9333ea',
};

export function nodeLabel(id: string): string {
  if (id.startsWith('h:')) {
    const [, b, c, r] = id.split(':');
    return `BB${Number(b) + 1} Hole ${Number(c) + 1}${r}`;
  }
  if (id.startsWith('r:')) {
    const [, r, c] = id.split(':');
    const names: Record<string, string> = {
      tp: 'Top + Rail',
      tn: 'Top − Rail',
      mp: 'Mid + Rail',
      mn: 'Mid − Rail',
      bp: 'Bot + Rail',
      bn: 'Bot − Rail',
    };
    return `${names[r] || r} Col ${Number(c) + 1}`;
  }
  if (id.startsWith('t:vcc')) return '+5V Supply';
  if (id.startsWith('t:gnd') || id.startsWith('t:varg')) return 'GND (0V)';
  if (id === 't:varp') return 'Variable +15V';
  if (id === 't:varm') return 'Variable -15V';
  if (id === 't:lp') return 'Logic Probe (LP)';
  if (id === 't:p1') return 'Pulser P1';
  if (id === 't:p1n') return "Pulser P1'";
  if (id === 't:p2') return 'Pulser P2';
  if (id === 't:p2n') return "Pulser P2'";
  const mClk = /^t:clk(.+)$/.exec(id);
  if (mClk) return `TTL Clock ${mClk[1].toUpperCase()}Hz`;
  const mSw = /^t:s(\d+)$/.exec(id);
  if (mSw) return `Input Switch I${mSw[1]}`;
  const mLed = /^t:l(\d+)$/.exec(id);
  if (mLed) return `Output LED O${mLed[1]}`;
  const mSeg = /^t:d(\d):([ABCD])$/.exec(id);
  if (mSeg) return `7-Seg DIS${mSeg[1]} Bit ${mSeg[2]}`;
  return id;
}

export function isValidNodeId(id: string): boolean {
  return KIT_NODE_MAP.has(id);
}
