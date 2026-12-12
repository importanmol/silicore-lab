import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const W = 1200;
const H = 630;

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
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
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

const rgba = Buffer.alloc(W * H * 4);

function setPixel(x, y, r, g, b, a = 255) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const idx = (y * W + x) * 4;
  rgba[idx] = r;
  rgba[idx + 1] = g;
  rgba[idx + 2] = b;
  rgba[idx + 3] = a;
}

function fillRect(x0, y0, w, h, r, g, b) {
  const x1 = Math.min(W, Math.round(x0 + w));
  const y1 = Math.min(H, Math.round(y0 + h));
  for (let y = Math.max(0, Math.round(y0)); y < y1; y++) {
    for (let x = Math.max(0, Math.round(x0)); x < x1; x++) {
      setPixel(x, y, r, g, b);
    }
  }
}

// Dark background (#0a0d12) + subtle grid (#18202c)
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const isGrid = x % 56 === 0 || y % 56 === 0;
    const dx = x - 840;
    const dy = y - 280;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const glow = Math.max(0, 1 - dist / 460);
    const r = Math.min(255, (isGrid ? 20 : 10) + Math.round(glow * 36));
    const g = Math.min(255, (isGrid ? 26 : 13) + Math.round(glow * 18));
    const b = Math.min(255, (isGrid ? 36 : 18) + Math.round(glow * 6));
    setPixel(x, y, r, g, b);
  }
}

// Breadboard card on right
fillRect(620, 120, 480, 390, 20, 26, 36);
fillRect(646, 146, 428, 220, 233, 229, 216);
// Power rails
fillRect(664, 158, 392, 4, 239, 68, 68);
fillRect(664, 348, 392, 4, 59, 130, 246);
// Trench
fillRect(664, 242, 392, 28, 216, 211, 195);
// 74LS32 DIP-14 IC
fillRect(775, 224, 170, 64, 20, 23, 28);
for (let i = 0; i < 7; i++) {
  fillRect(788 + i * 22, 210, 8, 14, 184, 192, 204);
  fillRect(788 + i * 22, 288, 8, 14, 184, 192, 204);
}
// Orange accent badge on left
fillRect(96, 170, 84, 84, 249, 115, 22);
fillRect(114, 188, 48, 48, 20, 23, 28);
fillRect(124, 198, 28, 28, 249, 115, 22);
// Accent bars representing title/copy
fillRect(96, 290, 420, 26, 232, 237, 245);
fillRect(96, 334, 340, 26, 251, 146, 60);
fillRect(96, 390, 390, 14, 147, 160, 179);
fillRect(96, 416, 310, 14, 147, 160, 179);

fs.writeFileSync(path.join(process.cwd(), 'public', 'og-image.png'), encodePng(W, H, rgba));
console.log('Generated public/og-image.png (1200x630).');
