#!/usr/bin/env node
/*
 * Baixa os modelos abertos do LTX-Video para o ComfyUI.
 *
 * Uso:  node scripts/setup-ltx.mjs --comfy "C:\ComfyUI" --profile quality
 *       node scripts/setup-ltx.mjs --profile fast
 *       node scripts/setup-ltx.mjs --profile all   (2B + 13B)
 *
 * Sem --profile usa a variante ativa em config/video-ai.json (padrão: 13B).
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

// fileURLToPath decodifica acentos (%C3%A1) e o drive do Windows.
const here = path.dirname(fileURLToPath(import.meta.url));
const cfgFile = path.join(here, '..', 'config', 'video-ai.json');
const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));

const arg = process.argv.indexOf('--comfy');
const candidates = [
  arg > 0 ? process.argv[arg + 1] : '',
  path.join(os.homedir(), 'ComfyUI'),
  'C:\\ComfyUI',
  'C:\\ComfyUI_windows_portable\\ComfyUI',
  'D:\\ComfyUI',
].filter(Boolean);
const root = candidates.find((p) => fs.existsSync(path.join(p, 'main.py')));
if (!root) {
  console.error('ComfyUI não encontrado. Baixe em https://www.comfy.org/download');
  console.error('Depois rode: node scripts/setup-ltx.mjs --comfy "C:\\caminho\\ComfyUI"');
  process.exit(1);
}
console.log('ComfyUI:', root);

async function download(url, dest, size) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const part = dest + '.part';
  let start = 0;
  try { start = fs.statSync(part).size; } catch (e) { start = 0; }
  const res = await fetch(url, { headers: start ? { Range: `bytes=${start}-` } : {}, redirect: 'follow' });
  if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status} em ${url}`);
  const total = Number(res.headers.get('content-length')) + start;
  let done = start;
  let last = 0;
  const file = fs.createWriteStream(part, { flags: start ? 'a' : 'w' });
  const body = Readable.fromWeb(res.body);
  body.on('data', (chunk) => {
    done += chunk.length;
    const now = Date.now();
    if (now - last > 800) {
      last = now;
      const pct = total ? ((done / total) * 100).toFixed(1) : '?';
      process.stdout.write(`\r${path.basename(dest)}  ${pct}%  ${(done / 1e9).toFixed(2)}/${(total / 1e9).toFixed(2)} GB   `);
    }
  });
  await pipeline(body, file);
  fs.renameSync(part, dest);
  process.stdout.write('\n');
}

const profileArg = (() => {
  const i = process.argv.indexOf('--profile');
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : '';
})();
const variants = cfg.variants || {};
const wanted = profileArg === 'all' ? Object.keys(variants) : [profileArg || cfg.variant || Object.keys(variants)[0] || ''];
const files = [];
const seen = new Set();
for (const id of wanted) {
  const v = variants[id];
  if (!v) continue;
  console.log(`variante ${id}: ${v.label || ''}`);
  if (v.checkpoint && v.checkpoint.file && !seen.has(v.checkpoint.file)) { seen.add(v.checkpoint.file); files.push(v.checkpoint); }
}
for (const m of Object.values(cfg.models || {})) {
  if (m && m.file && !seen.has(m.file)) { seen.add(m.file); files.push(m); }
}

let failed = 0;
for (const m of files) {
  const dest = path.join(root, 'models', m.dir, m.file);
  if (fs.existsSync(dest)) { console.log('já existe:', m.file); continue; }
  console.log('baixando:', m.file);
  try { await download(m.url, dest, m.size); } catch (e) { failed++; console.error('falhou:', m.file, e.message); }
}

console.log('');
if (failed) console.log(`${failed} arquivo(s) falharam. Rode de novo para retomar.`);
else console.log('Modelos prontos. Abra o ComfyUI e use o botão "✨ IA Vídeo" no editor.');
console.log('Com 8 GB de VRAM rode o ComfyUI com: python main.py --lowvram');
