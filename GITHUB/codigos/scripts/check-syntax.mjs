import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vcut-syntax-'));
let bad = 0;
let count = 0;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (e.name.endsWith('.js')) out.push(full);
  }
  return out;
}

for (const file of [...walk(path.join(root, 'renderer', 'js')), ...walk(path.join(root, 'effects'))]) {
  const dest = path.join(temp, path.basename(file, '.js') + '.mjs');
  fs.copyFileSync(file, dest);
  const r = spawnSync(process.execPath, ['--check', dest], { encoding: 'utf8' });
  count++;
  if (r.status !== 0) {
    bad++;
    console.error(`Sintaxe inválida: ${path.relative(root, file)}\n${r.stderr}`);
  }
}

fs.rmSync(temp, { recursive: true, force: true });
console.log(`Sintaxe: ${count - bad}/${count} arquivos OK.`);
process.exit(bad ? 1 : 0);
