// Headless render smoke test: loads the game in headless Chrome,
// fails on any console error and on a missing game title.
// Usage: node scripts/smoke.mjs [url]
import { spawnSync } from 'node:child_process';

const url = process.argv[2] || 'http://localhost:8025';
const CHROME = process.env.CHROME || 'google-chrome';

const r = spawnSync(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  '--enable-logging=stderr', '--virtual-time-budget=8000',
  '--dump-dom', url,
], { encoding: 'utf8', timeout: 60000 });

const dom = r.stdout || '';
const stderr = r.stderr || '';
const consoleErrors = stderr
  .split('\n')
  .filter((l) => l.includes('CONSOLE') && /ERROR|Uncaught|ReferenceError|TypeError/.test(l));

let failed = false;
if (consoleErrors.length) {
  failed = true;
  console.error('console errors:');
  consoleErrors.slice(0, 5).forEach((l) => console.error('  ' + l));
}
if (!dom.includes('星垒')) {
  failed = true;
  console.error('game title missing from DOM — page did not load');
}
console.log(failed ? 'smoke: FAIL' : 'smoke: PASS (no console errors, page loaded)');
process.exit(failed ? 1 : 0);