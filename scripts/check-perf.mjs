import { execSync } from 'node:child_process';

console.log('Running performance & static guardrails...');
execSync('node scripts/check-static.mjs', { stdio: 'inherit' });
execSync('node scripts/report-size.mjs --enforce', { stdio: 'inherit' });
console.log('check:perf PASSED: all static, secret, and bundle size budgets met.');
