import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.join(process.cwd(), 'public');
const ICONS_DIR = path.join(PUBLIC_DIR, 'icons');
fs.mkdirSync(ICONS_DIR, { recursive: true });

// Minimal pure-Node PNG encoder (RGBA)
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexToRgba(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function inRoundedRect(x, y, rx, ry, rw, rh, rad) {
  const cx = Math.max(rx + rad, Math.min(rx + rw - rad, x));
  const cy = Math.max(ry + rad, Math.min(ry + rh - rad, y));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= rad * rad;
}

function renderChipIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const bg = hexToRgba('#0c0f13');
  const card = hexToRgba('#141922');
  const chip = hexToRgba('#1e2530');
  const orange = hexToRgba('#f97316');
  const orangeLight = hexToRgba('#fb923c');

  // Scale factor: maskable uses 0.72 inner scale for safe-zone padding
  const scale = maskable ? 0.72 : 1.0;
  const mapCoord = (v) => (v - size / 2) / (size * scale) + 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = mapCoord(x + 0.5);
      const v = mapCoord(y + 0.5);
      let color = bg;

      // Outer card border & fill (0.11..0.89)
      const inOuter = inRoundedRect(u, v, 0.11, 0.11, 0.78, 0.78, 0.16);
      const inInnerCard = inRoundedRect(u, v, 0.14, 0.14, 0.72, 0.72, 0.13);
      if (inOuter && !inInnerCard) {
        color = orange;
      } else if (inInnerCard) {
        color = card;
      }

      // Pins on left & right (3 pins each side)
      const pinYs = [0.36, 0.5, 0.64];
      for (const py of pinYs) {
        if (Math.abs(v - py) <= 0.022 && ((u >= 0.2 && u <= 0.31) || (u >= 0.69 && u <= 0.8))) {
          color = orange;
        }
      }

      // Center IC body (0.30..0.70, 0.26..0.74)
      const inChipOuter = inRoundedRect(u, v, 0.30, 0.26, 0.40, 0.48, 0.05);
      const inChipInner = inRoundedRect(u, v, 0.325, 0.285, 0.35, 0.43, 0.035);
      if (inChipOuter && !inChipInner) {
        color = orangeLight;
      } else if (inChipInner) {
        color = chip;
      }

      // Pin 1 orientation dot
      const dx = u - 0.5;
      const dy = v - 0.36;
      if (dx * dx + dy * dy <= 0.033 * 0.033) {
        color = orange;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = color[0];
      rgba[idx + 1] = color[1];
      rgba[idx + 2] = color[2];
      rgba[idx + 3] = color[3];
    }
  }

  return encodePng(size, size, rgba);
}

fs.writeFileSync(path.join(ICONS_DIR, 'icon-192.png'), renderChipIcon(192, false));
fs.writeFileSync(path.join(ICONS_DIR, 'icon-512.png'), renderChipIcon(512, false));
fs.writeFileSync(path.join(ICONS_DIR, 'icon-maskable-512.png'), renderChipIcon(512, true));
fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), renderChipIcon(180, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-32x32.png'), renderChipIcon(32, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-16x16.png'), renderChipIcon(16, false));

console.log('Generated PWA icons in public/icons/ and public/.');
