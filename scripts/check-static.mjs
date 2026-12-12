import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'out');
const SRC_DIRS = ['app', 'components', 'lib', 'hooks'];
const TEXT_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.html', '.json', '.css']);

function walk(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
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

const errors = [];

// 1. Ensure out/ exists and has no server files
if (!fs.existsSync(OUT_DIR)) {
  errors.push('out/ directory does not exist. Run "npm run build" first.');
} else {
  const outFiles = walk(OUT_DIR);
  if (outFiles.length === 0) {
    errors.push('out/ directory is empty.');
  }
  for (const file of outFiles) {
    const rel = path.relative(OUT_DIR, file).replace(/\\/g, '/');
    if (
      rel.startsWith('server/') ||
      rel.includes('/api/') ||
      rel.startsWith('api/') ||
      rel.endsWith('.nft.json') ||
      rel === 'standalone' ||
      rel.startsWith('standalone/')
    ) {
      errors.push(`Server artifact found in out/: ${rel}`);
    }
    const ext = path.extname(file);
    if (TEXT_EXTS.has(ext)) {
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('GEMINI_API_KEY')) {
        errors.push(`Secret reference "GEMINI_API_KEY" found in out/${rel}`);
      }
      if (/AIza[0-9A-Za-z_-]{20,}/.test(content)) {
        errors.push(`Hardcoded Google API key pattern found in out/${rel}`);
      }
    }
  }
}

// 2. Ensure app/api does not exist
if (fs.existsSync(path.join(ROOT, 'app', 'api'))) {
  errors.push('app/api directory still exists.');
}

// 3. Check source files for /api/ fetches or GEMINI_API_KEY / process.env secrets
for (const dir of SRC_DIRS) {
  const files = walk(path.join(ROOT, dir));
  for (const file of files) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    if (rel.includes('.test.')) continue;
    const ext = path.extname(file);
    if (!TEXT_EXTS.has(ext)) continue;

    const content = fs.readFileSync(file, 'utf8');
    if (/fetch\s*\(\s*['"`]\/api\//.test(content)) {
      errors.push(`Client fetch to "/api/" found in ${rel}`);
    }
    if (content.includes('GEMINI_API_KEY')) {
      errors.push(`"GEMINI_API_KEY" found in source file ${rel}`);
    }
    if (/process\.env\.(?!NODE_ENV\b|DISABLE_HMR\b|NEXT_PUBLIC_SITE_URL\b|VERCEL_PROJECT_PRODUCTION_URL\b|NEXT_PUBLIC_ASSET_PREFIX\b|NEXT_PUBLIC_BASE_PATH\b|ANALYZE\b)[A-Z0-9_]+/.test(content)) {
      errors.push(`Unexpected process.env secret reference in ${rel}`);
    }
  }
}

if (errors.length > 0) {
  console.error('check:static FAILED:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log('check:static PASSED: out/ is 100% static with no /api/ fetches or secrets.');
