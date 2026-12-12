import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const OUT_DIR = path.join(process.cwd(), 'out');
const SW_PATH = path.join(OUT_DIR, 'sw.js');

if (!fs.existsSync(OUT_DIR)) {
  console.error('postbuild-sw: out/ does not exist.');
  process.exit(1);
}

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

const files = walk(OUT_DIR);
const hash = crypto.createHash('sha256');
const precacheUrls = new Set([
  '/',
  '/lab',
  '/settings',
  '/offline.html',
  '/manifest.webmanifest',
  '/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icon.svg',
]);

let precacheBytes = 0;

for (const file of files.sort()) {
  const rel = '/' + path.relative(OUT_DIR, file).replace(/\\/g, '/');
  const size = fs.statSync(file).size;
  if (
    rel.startsWith('/_next/static/') &&
    (rel.endsWith('.js') || rel.endsWith('.css') || rel.endsWith('.woff2'))
  ) {
    precacheUrls.add(rel);
    precacheBytes += size;
  } else if (precacheUrls.has(rel)) {
    precacheBytes += size;
  }
  hash.update(rel);
  hash.update(String(size));
}

const buildId = hash.digest('hex').slice(0, 12);
const versionPayload = {
  buildId,
  builtAt: new Date().toISOString(),
};
fs.writeFileSync(path.join(OUT_DIR, 'version.json'), JSON.stringify(versionPayload, null, 2));

if (fs.existsSync(SW_PATH)) {
  let sw = fs.readFileSync(SW_PATH, 'utf8');
  sw = sw
    .replace('__SILICORE_BUILD_ID__', buildId)
    .replace('__SILICORE_PRECACHE_URLS__', JSON.stringify(Array.from(precacheUrls)));
  fs.writeFileSync(SW_PATH, sw);
}

console.log(
  `postbuild-sw: stamped buildId=${buildId}, precaching ${precacheUrls.size} URLs (${(
    precacheBytes /
    (1024 * 1024)
  ).toFixed(2)} MB raw).`
);
