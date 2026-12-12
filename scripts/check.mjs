// Syntax-check every JS/MJS module in the project (node --check).
import { readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage']);

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (['.js', '.mjs'].includes(extname(entry.name))) yield full;
  }
}

let failed = 0;
let count = 0;
for await (const file of walk(ROOT)) {
  count++;
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (e) {
    failed++;
    console.error(`FAIL ${file}\n${e.stderr}`);
  }
}
console.log(`check: ${count - failed}/${count} modules pass syntax check`);
process.exit(failed ? 1 : 0);