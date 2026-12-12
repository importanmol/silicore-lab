import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.join(process.cwd(), 'out');
const BUDGETS_PATH = path.join(process.cwd(), 'config', 'budgets.json');

if (!fs.existsSync(OUT_DIR)) {
  console.error('out/ directory does not exist. Run "npm run build" first.');
  process.exit(1);
}

const budgets = fs.existsSync(BUDGETS_PATH)
  ? JSON.parse(fs.readFileSync(BUDGETS_PATH, 'utf8'))
  : {
      startScreenFirstLoadBrotliKB: 150,
      labChunkBrotliKB: 1500,
      singleImageRawKB: 150,
      totalOutRawMB: 6,
    };

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function fmtKB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function fmtBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

const files = walk(OUT_DIR).map((file) => {
  const buf = fs.readFileSync(file);
  const gz = zlib.gzipSync(buf, { level: 9 });
  const br = zlib.brotliCompressSync(buf, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  return {
    rel: path.relative(OUT_DIR, file).replace(/\\/g, '/'),
    raw: buf.length,
    gzip: gz.length,
    brotli: br.length,
  };
});

files.sort((a, b) => b.raw - a.raw);

const totalRaw = files.reduce((acc, f) => acc + f.raw, 0);
const totalGzip = files.reduce((acc, f) => acc + f.gzip, 0);
const totalBrotli = files.reduce((acc, f) => acc + f.brotli, 0);

console.log(`Static output size report (${files.length} files in out/):\n`);
console.log('Top 20 heaviest files:');
console.log('Raw'.padStart(10), 'Gzip'.padStart(10), 'Brotli'.padStart(10), ' File');
console.log('-'.repeat(84));
for (const f of files.slice(0, 20)) {
  console.log(
    fmtBytes(f.raw).padStart(10),
    fmtBytes(f.gzip).padStart(10),
    fmtBytes(f.brotli).padStart(10),
    ' ' + f.rel
  );
}
console.log('-'.repeat(84));
console.log(
  fmtBytes(totalRaw).padStart(10),
  fmtBytes(totalGzip).padStart(10),
  fmtBytes(totalBrotli).padStart(10),
  ' TOTAL'
);

console.log('\nTop 3 biggest contributors & suggestions:');
const suggestions = [
  'Three.js / WebGL chunk: keep lazy-loaded behind Start Lab gate and use instancing for repeated breadboard holes/pins.',
  'React / Next framework & runtime chunk: keep non-critical drawers (DoubtChat, Markdown, Guide) dynamically imported.',
  'Font / IC library chunk: keep next/font subsets minimal and split IC definitions by family on demand.',
];
files.slice(0, 3).forEach((f, idx) => {
  console.log(`  ${idx + 1}. ${f.rel} (${fmtKB(f.raw)} raw, ${fmtKB(f.brotli)} brotli) -> ${suggestions[idx]}`);
});

// Budget checks
const failures = [];
const totalOutMB = totalRaw / (1024 * 1024);
if (totalOutMB > budgets.totalOutRawMB) {
  failures.push(`Total out/ size ${totalOutMB.toFixed(2)} MB exceeds ${budgets.totalOutRawMB} MB`);
}

const imageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg']);
for (const f of files) {
  const ext = path.extname(f.rel).toLowerCase();
  if (imageExts.has(ext) && f.raw / 1024 > budgets.singleImageRawKB) {
    failures.push(`Image ${f.rel} (${fmtKB(f.raw)}) exceeds ${budgets.singleImageRawKB} KB`);
  }
}

// Measure start screen first-load brotli from out/index.html referenced scripts
const indexHtmlPath = path.join(OUT_DIR, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const scriptSrcs = new Set();
  const re = /src="([^"]*_next\/static\/[^"]+\.js)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    scriptSrcs.add(m[1].replace(/^\//, ''));
  }
  let startBrotli = 0;
  for (const src of scriptSrcs) {
    const match = files.find((f) => f.rel === src);
    if (match) startBrotli += match.brotli;
  }
  const startBrotliKB = startBrotli / 1024;
  console.log(`\nStart screen first-load JS (brotli): ${startBrotliKB.toFixed(1)} KB (budget: ${budgets.startScreenFirstLoadBrotliKB} KB)`);
  if (startBrotliKB > budgets.startScreenFirstLoadBrotliKB) {
    failures.push(
      `Start screen first-load JS ${startBrotliKB.toFixed(1)} KB brotli exceeds ${budgets.startScreenFirstLoadBrotliKB} KB`
    );
  }
}

const heaviestJsBrotliKB = (files.find((f) => f.rel.endsWith('.js'))?.brotli ?? 0) / 1024;
console.log(`Heaviest JS chunk (brotli): ${heaviestJsBrotliKB.toFixed(1)} KB (budget: ${budgets.labChunkBrotliKB} KB)`);
if (heaviestJsBrotliKB > budgets.labChunkBrotliKB) {
  failures.push(
    `Heaviest JS chunk ${heaviestJsBrotliKB.toFixed(1)} KB brotli exceeds ${budgets.labChunkBrotliKB} KB`
  );
}

if (failures.length > 0 && process.argv.includes('--enforce')) {
  console.error('\nBUDGET CHECK FAILED:');
  for (const f of failures) console.error('  -', f);
  process.exit(1);
}
