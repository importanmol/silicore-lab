import * as THREE from 'three';
import {
  BB_CX,
  BB_CZ,
  BB_TRENCH_Z,
  BD,
  BW,
  COLS,
  FAR_ROWS,
  NEAR_ROWS,
  PANEL_TERMINALS,
  PD,
  PW,
  RAIL_WORLD_Z,
  ROW_REL_Z,
  colToWorldX,
  ledWorldX,
  railHoleValid,
  switchWorldX,
} from './kit-geometry';
import { IC_DEFS } from './circuit-engine';
import type { ICType } from './circuit-types';
import type { BenchThemeId } from './lab-settings';

/**
 * Generates the exact Vinytics DL-ADTKP black PCB silkscreen panel texture.
 */
export function createPanelTexture(maxAniso: number): THREE.CanvasTexture {
  const scale = 28;
  const W = PW * scale;
  const H = PD * scale;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const X = (x: number) => (x + PW / 2) * scale;
  const Z = (z: number) => (z + PD / 2) * scale;

  // Matte black PCB base with subtle solder-mask sheen
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#14171c');
  bg.addColorStop(0.5, '#0e1014');
  bg.addColorStop(1, '#0a0c0f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle PCB copper trace sheen lines underneath silkscreen
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    const sx = switchWorldX(i);
    ctx.beginPath();
    ctx.moveTo(X(sx), Z(34));
    ctx.lineTo(X(sx), Z(25));
    ctx.stroke();

    const lx = ledWorldX(i);
    ctx.beginPath();
    ctx.moveTo(X(lx), Z(-36));
    ctx.lineTo(X(lx), Z(-28));
    ctx.stroke();
  }

  const box = (x0: number, z0: number, x1: number, z1: number, lw = 3.5, color = '#e5e7eb') => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.strokeRect(X(x0), Z(z0), X(x1) - X(x0), Z(z1) - Z(z0));
  };

  const txt = (
    s: string,
    x: number,
    z: number,
    px: number,
    align: CanvasTextAlign = 'center',
    color = '#f1f5f9',
    weight = 700,
    family = 'Barlow Condensed, Arial Narrow, sans-serif'
  ) => {
    ctx.font = `${weight} ${px}px ${family}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(s, X(x), Z(z));
  };

  // Outer silkscreen border
  box(-51.2, -38.2, 51.2, 38.2, 4, '#d4d8df');

  // 1. TOP-LEFT: SEVEN SEGMENT DISPLAY
  box(-50.4, -37.6, -10.0, -18.4, 3.2);
  txt('SEVEN SEGMENT DISPLAY', -30.2, -28.6, 26, 'center', '#f1f5f9', 700);
  txt('DIS3', -37.5, -29.9, 20, 'center', '#cbd5e1', 600);
  txt('DIS2', -32.2, -29.9, 20, 'center', '#cbd5e1', 600);
  txt('DIS1', -26.8, -29.9, 20, 'center', '#cbd5e1', 600);
  txt('DIS0', -21.5, -29.9, 20, 'center', '#cbd5e1', 600);

  // BCD socket sub-boxes
  box(-49.6, -26.8, -30.4, -19.0, 2.4, '#cbd5e1');
  box(-29.8, -26.8, -10.8, -19.0, 2.4, '#cbd5e1');
  txt('DIS3', -47.7, -24.5, 20, 'center', '#f8fafc', 700);
  txt('DIS2', -47.7, -20.8, 20, 'center', '#f8fafc', 700);
  txt('DIS1', -28.0, -24.5, 20, 'center', '#f8fafc', 700);
  txt('DIS0', -28.0, -20.8, 20, 'center', '#f8fafc', 700);

  const bitLetters = ['A', 'B', 'C', 'D'];
  for (let bi = 0; bi < 4; bi++) {
    txt(bitLetters[bi], -44.0 + bi * 3.8, -26.1, 18, 'center', '#e2e8f0', 600);
    txt(bitLetters[bi], -25.0 + bi * 3.8, -26.1, 18, 'center', '#e2e8f0', 600);
  }

  // 2. TOP-RIGHT: DIGITAL OUTPUT (O15 .. O0)
  box(-9.2, -37.6, 50.4, -26.2, 3.2);
  txt('DIGITAL OUTPUT', 21.0, -30.8, 30, 'center', '#f8fafc', 700);
  for (let i = 0; i < 16; i++) {
    const lx = ledWorldX(i);
    txt(`O${i}`, lx, -33.7, 19, 'center', '#e2e8f0', 600);
    txt(`O${i}`, lx, -27.0, 19, 'center', '#e2e8f0', 600);
  }

  // 3. TOP-CENTER: +5V & GND POWER SUPPLY
  box(-9.2, -25.6, 2.6, -18.4, 3.2);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(X(-8.6), Z(-22.1), X(-4.6) - X(-8.6), Z(-20.1) - Z(-22.1));
  txt('+5V', -6.6, -21.1, 24, 'center', '#0a0c0f', 700);

  box(3.4, -25.6, 13.0, -18.4, 3.2);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(X(5.6), Z(-22.8), X(10.2) - X(5.6), Z(-21.3) - Z(-22.8));
  txt('GND', 7.9, -22.05, 21, 'center', '#0a0c0f', 700);

  // 4. RIGHT COLUMN: VARIABLE +15V / -15V
  box(27.8, -25.6, 38.9, -10.0, 3.0);
  box(39.3, -25.6, 50.4, -10.0, 3.0);
  txt('VARIABLE +15V', 33.35, -20.6, 20, 'center', '#f8fafc', 700);
  txt('GND', 36.8, -19.0, 17, 'center', '#cbd5e1', 600);
  txt('VARIABLE -15V', 44.85, -20.6, 20, 'center', '#f8fafc', 700);
  txt('GND', 48.0, -19.0, 17, 'center', '#cbd5e1', 600);

  // White variable gain wedge ramps
  for (const bx of [29.4, 40.9]) {
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.moveTo(X(bx), Z(-11.4));
    ctx.lineTo(X(bx + 7.8), Z(-11.4));
    ctx.lineTo(X(bx + 7.8), Z(-13.0));
    ctx.closePath();
    ctx.fill();
  }
  txt('VARIABLE +15V', 33.35, -10.6, 17, 'center', '#cbd5e1', 600);
  txt('VARIABLE -15V', 44.85, -10.6, 17, 'center', '#cbd5e1', 600);

  // ONLY FOR ADTKP strip
  box(27.8, -9.5, 50.4, -7.2, 2.8);
  txt('ONLY FOR ADTKP', 39.1, -8.35, 23, 'center', '#f8fafc', 700);

  // 5. RIGHT COLUMN: LOGIC PROBE
  box(27.8, -7.2, 50.4, 5.4, 3.0);
  txt('LOW', 33.5, -2.5, 20, 'center', '#86efac', 700);
  txt('HIGH', 40.5, -2.5, 20, 'center', '#fca5a5', 700);
  txt('LP', 45.8, 0.8, 22, 'center', '#f8fafc', 700);
  txt('LOGIC PROBE', 39.1, 4.1, 26, 'center', '#f8fafc', 700);

  // 6. RIGHT COLUMN: PULSER (P1 / P2)
  box(27.8, 6.2, 50.4, 22.8, 3.0);
  txt('P1', 35.5, 15.2, 24, 'center', '#f8fafc', 700);
  txt('P2', 43.5, 15.2, 24, 'center', '#f8fafc', 700);
  txt('PULSER', 43.5, 21.4, 26, 'center', '#f8fafc', 700);

  // Pulse waveform icons beside P1 / P2 outputs
  const drawPulse = (x: number, z: number, inverted: boolean) => {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (!inverted) {
      ctx.moveTo(X(x - 1.2), Z(z + 0.5));
      ctx.lineTo(X(x - 0.5), Z(z + 0.5));
      ctx.lineTo(X(x - 0.5), Z(z - 0.5));
      ctx.lineTo(X(x + 0.5), Z(z - 0.5));
      ctx.lineTo(X(x + 0.5), Z(z + 0.5));
      ctx.lineTo(X(x + 1.2), Z(z + 0.5));
    } else {
      ctx.moveTo(X(x - 1.2), Z(z - 0.5));
      ctx.lineTo(X(x - 0.5), Z(z - 0.5));
      ctx.lineTo(X(x - 0.5), Z(z + 0.5));
      ctx.lineTo(X(x + 0.5), Z(z + 0.5));
      ctx.lineTo(X(x + 0.5), Z(z - 0.5));
      ctx.lineTo(X(x + 1.2), Z(z - 0.5));
    }
    ctx.stroke();
  };
  drawPulse(30.8, 9.5, false);
  drawPulse(30.8, 18.2, true);
  drawPulse(47.4, 9.5, false);
  drawPulse(47.4, 18.2, true);

  // 7. BRANDING BANNER (Vinytics | DIGITAL ELECTRONICS KIT | DL-ADTKP | KIT)
  box(-50.4, 19.2, 26.8, 22.8, 3.2);
  // Vinytics left badge
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(X(-49.8), Z(19.6), X(-47.1) - X(-49.8), Z(22.4) - Z(19.6));
  txt('V', -48.45, 21.0, 38, 'center', '#0a0c0f', 700);
  txt('Vinytics', -46.3, 21.0, 34, 'left', '#f8fafc', 700);

  // Center banner text
  txt('DIGITAL ELECTRONICS KIT', -6.5, 21.0, 40, 'center', '#f8fafc', 700);

  // DL-ADTKP | KIT boxes
  box(11.0, 19.4, 21.6, 22.6, 2.5);
  txt('DL-ADTKP', 16.3, 21.0, 34, 'center', '#f8fafc', 700);
  box(21.6, 19.4, 26.6, 22.6, 2.5);
  txt('KIT', 24.1, 21.0, 28, 'center', '#f8fafc', 700);

  // 8. BOTTOM-LEFT: TTL CLOCK
  box(-50.4, 23.6, -34.6, 37.6, 3.0);
  txt('TTL CLOCK', -42.5, 28.4, 24, 'center', '#f8fafc', 700);
  const clkLabels = ['1Hz', '10Hz', '100Hz', '1KHz', '10KHz'];
  clkLabels.forEach((lbl, idx) => {
    txt(lbl, -48.6 + idx * 3.0, 36.8, 17, 'center', '#e2e8f0', 600);
  });

  // 9. BOTTOM STRIP: DIGITAL INPUT (I15 .. I0)
  box(-34.0, 23.6, 50.4, 37.6, 3.2);
  txt('DIGITAL INPUT', 8.2, 36.8, 28, 'center', '#f8fafc', 700);
  for (let i = 0; i < 16; i++) {
    const sx = switchWorldX(i);
    txt(`I${i}`, sx, 27.3, 22, 'center', '#f8fafc', 700);
    txt(`I${i}`, sx + 1.5, 34.4, 20, 'left', '#e2e8f0', 600);
  }

  // Socket silkscreen rings
  for (const t of PANEL_TERMINALS) {
    ctx.beginPath();
    ctx.arc(X(t.x), Z(t.z), 0.96 * scale, 0, Math.PI * 2);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle =
      t.kind === 'vcc'
        ? '#ef4444'
        : t.kind === 'gnd'
          ? '#e5e7eb'
          : t.kind === 'led'
            ? '#fb923c'
            : t.kind === 'sw'
              ? '#93c5fd'
              : t.kind === 'var'
                ? '#c084fc'
                : '#cbd5e1';
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Generates the dual 60-column breadboard top texture with 3 power rails and crisp numbering.
 */
export function createBreadboardTexture(maxAniso: number): THREE.CanvasTexture {
  const scale = 36;
  const W = Math.round(BW * scale);
  const H = Math.round(BD * scale);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const X = (wx: number) => (wx - (BB_CX - BW / 2)) * scale;
  const Z = (wz: number) => (wz - (BB_CZ - BD / 2)) * scale;

  // Warm ivory ABS plastic body
  ctx.fillStyle = '#ece8dc';
  ctx.fillRect(0, 0, W, H);

  // Subtle plastic seam borders between strips
  ctx.fillStyle = '#d8d3c4';
  ctx.fillRect(0, Z(-12.8), W, 4);
  ctx.fillRect(0, Z(-1.0), W, 4);
  ctx.fillRect(0, Z(1.8), W, 4);
  ctx.fillRect(0, Z(13.6), W, 4);

  // Two recessed DIP center channels
  for (const board of [0, 1] as const) {
    const tz = BB_TRENCH_Z[board];
    ctx.fillStyle = '#d3cebe';
    ctx.fillRect(0, Z(tz - 0.58), W, Z(tz + 0.58) - Z(tz - 0.58));
    ctx.fillStyle = '#b9b3a1';
    ctx.fillRect(0, Z(tz - 0.58), W, 3);
    ctx.fillRect(0, Z(tz + 0.58) - 3, W, 3);
  }

  // Red (+) and Blue (-) power rail guide lines for top, middle, and bottom rails
  const railLines: [number, string][] = [
    [RAIL_WORLD_Z.tp - 0.52, '#dc2626'],
    [RAIL_WORLD_Z.tn + 0.52, '#2563eb'],
    [RAIL_WORLD_Z.mp - 0.52, '#dc2626'],
    [RAIL_WORLD_Z.mn + 0.52, '#2563eb'],
    [RAIL_WORLD_Z.bp - 0.52, '#dc2626'],
    [RAIL_WORLD_Z.bn + 0.52, '#2563eb'],
  ];
  for (const [rz, col] of railLines) {
    ctx.fillStyle = col;
    ctx.fillRect(X(colToWorldX(1)), Z(rz) - 3, X(colToWorldX(58)) - X(colToWorldX(1)), 6);
  }

  // Recessed square contact holes with metallic inner glint
  const drawHole = (wx: number, wz: number) => {
    const px = X(wx);
    const pz = Z(wz);
    const s = 0.42 * scale;
    ctx.fillStyle = '#c8c2b2';
    ctx.fillRect(px - s * 0.62, pz - s * 0.62, s * 1.24, s * 1.24);
    ctx.fillStyle = '#262522';
    ctx.fillRect(px - s / 2, pz - s / 2, s, s);
    ctx.fillStyle = '#52504a';
    ctx.fillRect(px - s / 2, pz - s / 2, s, 3);
  };

  const allRows = [...FAR_ROWS, ...NEAR_ROWS];
  for (const board of [0, 1] as const) {
    const tz = BB_TRENCH_Z[board];
    for (let c = 0; c < COLS; c++) {
      const wx = colToWorldX(c);
      for (const r of allRows) {
        drawHole(wx, tz + ROW_REL_Z[r]);
      }
    }
  }

  for (const rz of Object.values(RAIL_WORLD_Z)) {
    for (let c = 0; c < COLS; c++) {
      if (railHoleValid(c)) drawHole(colToWorldX(c), rz);
    }
  }

  // Column indices (1, 5, 10, ..., 60)
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#6c685c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let c = 0; c < COLS; c++) {
    if (c === 0 || (c + 1) % 5 === 0) {
      const wx = colToWorldX(c);
      ctx.fillText(String(c + 1), X(wx), Z(-12.35));
      ctx.fillText(String(c + 1), X(wx), Z(-1.2));
      ctx.fillText(String(c + 1), X(wx), Z(2.2));
      ctx.fillText(String(c + 1), X(wx), Z(13.35));
    }
  }

  // Row letters (a-j)
  ctx.font = '600 17px "IBM Plex Mono", monospace';
  for (const board of [0, 1] as const) {
    const tz = BB_TRENCH_Z[board];
    for (const r of allRows) {
      const wz = tz + ROW_REL_Z[r];
      ctx.fillText(r, X(colToWorldX(-1.0)), Z(wz));
      ctx.fillText(r, X(colToWorldX(COLS)), Z(wz));
    }
  }

  // + / - rail signs
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  const signPositions: [number, string, string][] = [
    [RAIL_WORLD_Z.tp, '+', '#dc2626'],
    [RAIL_WORLD_Z.tn, '−', '#2563eb'],
    [RAIL_WORLD_Z.mp, '+', '#dc2626'],
    [RAIL_WORLD_Z.mn, '−', '#2563eb'],
    [RAIL_WORLD_Z.bp, '+', '#dc2626'],
    [RAIL_WORLD_Z.bn, '−', '#2563eb'],
  ];
  for (const [rz, ch, col] of signPositions) {
    ctx.fillStyle = col;
    ctx.fillText(ch, X(colToWorldX(0.4)), Z(rz));
    ctx.fillText(ch, X(colToWorldX(58.6)), Z(rz));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Generates laser-etched DIP-14 IC top markings texture.
 */
export function createICTopTexture(type: ICType, maxAniso: number): THREE.CanvasTexture {
  const def = IC_DEFS[type];
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 220;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#2a2d33');
  g.addColorStop(1, '#17191d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Pin-1 left semicircular notch
  ctx.fillStyle = '#090a0c';
  ctx.beginPath();
  ctx.arc(0, canvas.height / 2, 32, -Math.PI / 2, Math.PI / 2);
  ctx.fill();

  // Pin-1 recessed dimple dot
  ctx.fillStyle = '#4e5560';
  ctx.beginPath();
  ctx.arc(38, canvas.height - 36, 12, 0, Math.PI * 2);
  ctx.fill();

  // Crisp laser-etched part number & gate title
  ctx.fillStyle = '#dfe4ec';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = '700 62px "IBM Plex Mono", monospace';
  ctx.fillText(def.partCode, canvas.width / 2 + 14, canvas.height * 0.4);

  ctx.fillStyle = '#9aa3b0';
  ctx.font = '600 28px "IBM Plex Mono", monospace';
  ctx.fillText(def.title.toUpperCase(), canvas.width / 2 + 14, canvas.height * 0.75);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

const SEG_MASKS: Record<number, number> = {
  // bits: a(1), b(2), c(4), d(8), e(16), f(32), g(64)
  0: 0b0111111,
  1: 0b0000110,
  2: 0b1011011,
  3: 0b1001111,
  4: 0b1100110,
  5: 0b1101101,
  6: 0b1111101,
  7: 0b0000111,
  8: 0b1111111,
  9: 0b1101111,
  10: 0b1110111, // A
  11: 0b1111100, // b
  12: 0b0111001, // C
  13: 0b1011110, // d
  14: 0b1111001, // E
  15: 0b1110001, // F
};

/**
 * Draws the 4-digit red 7-segment display canvas (DIS3, DIS2, DIS1, DIS0 left to right).
 */
export function drawSevenSegCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  digits: (number | null)[]
) {
  ctx.fillStyle = '#2a0709';
  ctx.fillRect(0, 0, w, h);

  // Subtle glossy inner frame
  ctx.strokeStyle = '#4c1114';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Order left-to-right: DIS3, DIS2, DIS1, DIS0
  const order = [3, 2, 1, 0];
  const cellW = w / 4;

  order.forEach((digitIdx, slot) => {
    const val = digits[digitIdx];
    const mask = val !== null && val !== undefined ? (SEG_MASKS[val & 15] ?? 0) : 0;
    const cx = slot * cellW + cellW * 0.5;
    const cy = h * 0.5;
    const sw = cellW * 0.46;
    const sh = h * 0.32;
    const t = 11;

    const drawSeg = (x: number, y: number, len: number, horiz: boolean, on: boolean) => {
      ctx.save();
      ctx.fillStyle = on ? '#ff2d20' : '#3d0f12';
      if (on) {
        ctx.shadowColor = '#ff3b30';
        ctx.shadowBlur = 18;
      }
      ctx.beginPath();
      if (horiz) {
        ctx.moveTo(x - len / 2, y);
        ctx.lineTo(x - len / 2 + t * 0.6, y - t / 2);
        ctx.lineTo(x + len / 2 - t * 0.6, y - t / 2);
        ctx.lineTo(x + len / 2, y);
        ctx.lineTo(x + len / 2 - t * 0.6, y + t / 2);
        ctx.lineTo(x - len / 2 + t * 0.6, y + t / 2);
      } else {
        ctx.moveTo(x, y - len / 2);
        ctx.lineTo(x + t / 2, y - len / 2 + t * 0.6);
        ctx.lineTo(x + t / 2, y + len / 2 - t * 0.6);
        ctx.lineTo(x, y + len / 2);
        ctx.lineTo(x - t / 2, y + len / 2 - t * 0.6);
        ctx.lineTo(x - t / 2, y - len / 2 + t * 0.6);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // a, b, c, d, e, f, g
    drawSeg(cx, cy - sh, sw, true, Boolean(mask & 1));
    drawSeg(cx + sw / 2, cy - sh / 2, sh - 6, false, Boolean(mask & 2));
    drawSeg(cx + sw / 2, cy + sh / 2, sh - 6, false, Boolean(mask & 4));
    drawSeg(cx, cy + sh, sw, true, Boolean(mask & 8));
    drawSeg(cx - sw / 2, cy + sh / 2, sh - 6, false, Boolean(mask & 16));
    drawSeg(cx - sw / 2, cy - sh / 2, sh - 6, false, Boolean(mask & 32));
    drawSeg(cx, cy, sw, true, Boolean(mask & 64));
  });
}

/**
 * Procedural radial glow sprite texture for illuminated LEDs.
 */
export function createGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.42)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Procedural engineering workbench surface texture for all 5 desk themes.
 */
export function createLabDeskTexture(
  maxAniso: number,
  theme: BenchThemeId = 'oak'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  if (theme === 'graph') {
    ctx.fillStyle = '#123e38';
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
    for (let i = 0; i < 600; i++) {
      ctx.fillRect((i * 97) % 512, (i * 53) % 512, 2, 2);
    }

    ctx.strokeStyle = 'rgba(153, 246, 228, 0.12)';
    ctx.lineWidth = 1;
    for (let p = 0; p <= 512; p += 16) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(153, 246, 228, 0.34)';
    ctx.lineWidth = 1.6;
    for (let p = 0; p <= 512; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(94, 234, 212, 0.14)';
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.lineTo(512, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(204, 251, 241, 0.38)';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    for (let i = 1; i < 8; i++) {
      ctx.fillText(`${i * 10}`, i * 64 + 4, 14);
      ctx.fillText(`${i * 10}`, 4, i * 64 + 13);
    }
  } else if (theme === 'esd') {
    ctx.fillStyle = '#173b64';
    ctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 4) {
      for (let x = 0; x < 512; x += 4) {
        const v = Math.sin(x * 0.37 + y * 0.21) * Math.cos(x * 0.19 - y * 0.43);
        ctx.fillStyle = v > 0 ? 'rgba(186, 230, 253, 0.045)' : 'rgba(7, 19, 36, 0.07)';
        ctx.fillRect(x, y, 3, 3);
      }
    }

    ctx.strokeStyle = 'rgba(147, 197, 253, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, 12, 488, 488);
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.09)';
    ctx.lineWidth = 1;
    for (let p = 128; p < 512; p += 128) {
      ctx.beginPath();
      ctx.moveTo(p, 12);
      ctx.lineTo(p, 500);
      ctx.moveTo(12, p);
      ctx.lineTo(500, p);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
    ctx.font = '700 13px "IBM Plex Mono", monospace';
    ctx.fillText('ESD SAFE · 10^9 Ω', 24, 34);
  } else if (theme === 'carbon') {
    ctx.fillStyle = '#181c23';
    ctx.fillRect(0, 0, 512, 512);

    const cell = 16;
    for (let y = 0; y < 512; y += cell) {
      for (let x = 0; x < 512; x += cell) {
        const even = ((x / cell + y / cell) & 1) === 0;
        const g = ctx.createLinearGradient(x, y, x + cell, y + cell);
        if (even) {
          g.addColorStop(0, '#232934');
          g.addColorStop(1, '#151920');
        } else {
          g.addColorStop(0, '#14181f');
          g.addColorStop(1, '#202630');
        }
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cell - 1, cell - 1);
      }
    }

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let p = 0; p <= 512; p += 128) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }
  } else if (theme === 'blueprint') {
    ctx.fillStyle = '#0e2859';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
    ctx.lineWidth = 1;
    for (let p = 0; p <= 512; p += 16) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
    ctx.lineWidth = 1.6;
    for (let p = 0; p <= 512; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.5)';
    ctx.lineWidth = 1.4;
    for (let y = 64; y < 512; y += 128) {
      for (let x = 64; x < 512; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x, y + 6);
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = '#3a2c22';
    ctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 2) {
      const shade = Math.sin(y * 0.045) * 8 + Math.cos(y * 0.17) * 4;
      ctx.fillStyle = `rgb(${Math.round(58 + shade)}, ${Math.round(44 + shade * 0.75)}, ${Math.round(33 + shade * 0.55)})`;
      ctx.fillRect(0, y, 512, 2);
    }
    ctx.strokeStyle = 'rgba(20, 12, 6, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * 512;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + ((i % 3) - 1) * 5, 340, y - ((i % 2) * 4), 512, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(theme === 'oak' ? 6 : 8, theme === 'oak' ? 6 : 8);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Adaptive desk signature engraving/silkscreen texture: "made by importanmol".
 */
export function createDeskEngravingTexture(
  maxAniso: number,
  theme: BenchThemeId = 'oak'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const isWood = theme === 'oak';

  const rulePrimary = isWood
    ? 'rgba(22, 13, 7, 0.52)'
    : theme === 'graph'
      ? 'rgba(153, 246, 228, 0.55)'
      : theme === 'blueprint' || theme === 'esd'
        ? 'rgba(186, 230, 253, 0.58)'
        : 'rgba(203, 213, 225, 0.48)';

  const textFill = isWood
    ? 'rgba(18, 10, 5, 0.84)'
    : theme === 'graph'
      ? 'rgba(204, 251, 241, 0.82)'
      : theme === 'blueprint' || theme === 'esd'
        ? 'rgba(224, 242, 254, 0.85)'
        : 'rgba(226, 232, 240, 0.72)';

  const bevelFill = isWood ? 'rgba(240, 206, 166, 0.24)' : 'rgba(4, 8, 16, 0.45)';

  ctx.strokeStyle = rulePrimary;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, cy);
  ctx.lineTo(175, cy);
  ctx.moveTo(canvas.width - 175, cy);
  ctx.lineTo(canvas.width - 64, cy);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 66px "Barlow Condensed", "IBM Plex Mono", sans-serif';

  ctx.fillStyle = bevelFill;
  ctx.fillText('made by importanmol', cx, cy + 3.5);

  ctx.fillStyle = textFill;
  ctx.fillText('made by importanmol', cx, cy);

  if (isWood) {
    ctx.strokeStyle = 'rgba(12, 6, 2, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.strokeText('made by importanmol', cx, cy);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}
