#!/usr/bin/env node
/*
 * Teste REAL do LTX-Video 2B via ComfyUI instalado nesta máquina.
 *
 * Usa o mesmo workflow do app (electron/lib/video-ai.js) para gerar um clipe
 * curto e barato, baixa o MP4 e confere com ffprobe. Com --image <arquivo> o
 * teste vira image-to-video (o mesmo caminho do botão "Gerar vídeo").
 *
 * Uso: node scripts/test-ltx.mjs [--prompt "texto"] [--steps 8] [--seconds 2.5] [--image frame.png]
 *                              [--profile quality|fast] [--width 768] [--height 448] [--audio]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { VideoAiService } = require('../electron/lib/video-ai.js');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const service = new VideoAiService(null, null, null);
const cfg = service.config();
const base = String(cfg.comfyUrl || 'http://127.0.0.1:8188').replace(/\/+$/, '');

async function alive() {
  try {
    const res = await fetch(`${base}/system_stats`, { signal: AbortSignal.timeout(2500) });
    return res.ok ? await res.json() : null;
  } catch (e) { return null; }
}

const stats = await alive();
if (!stats) {
  console.error(`ComfyUI não respondeu em ${base}. Abra/instale o ComfyUI (python main.py --lowvram).`);
  process.exit(1);
}
const dev = (stats.devices && stats.devices[0]) || {};
console.log(`ComfyUI OK · ${dev.name || 'CPU'} · VRAM livre ${(Number(dev.vram_free) / 1e9).toFixed(1)} GB`);

const profile = arg('profile', service.variantId());
const variant = service.variant(profile);
console.log(`Modelo: ${variant.label} (${variant.model})`);
const missing = service.missingModels(profile);
if (missing.length) {
  console.error('Modelos faltando: ' + missing.map((m) => m.file).join(', '));
  console.error('Rode: node scripts/setup-ltx.mjs --comfy "' + service.comfyRoot() + '" --profile ' + profile);
  process.exit(1);
}

let startImage = '';
const imageFile = arg('image', '');
if (imageFile) {
  const buf = fs.readFileSync(imageFile);
  const ext = path.extname(imageFile).slice(1).toLowerCase() || 'png';
  startImage = await service.uploadImage(base, `data:image/${ext};base64,${buf.toString('base64')}`);
  if (!startImage) {
    console.error('Falha ao enviar a imagem inicial ao ComfyUI.');
    process.exit(1);
  }
  console.log('imagem inicial:', startImage);
}

const job = {
  prompt: arg('prompt', 'a red fox walking in a snowy forest, cinematic light'),
  negative: cfg.negative,
  duration: Number(arg('seconds', 2.5)),
  steps: Number(arg('steps', variant.steps || 8)),
  width: Number(arg('width', 768)),
  height: Number(arg('height', 448)),
  seed: 12345,
  profile,
  audio: process.argv.includes('--audio'),
};
const { workflow, frames, seed } = service.workflow(job, startImage);
console.log(`Enviando trabalho: ${job.width}x${job.height} · ${frames} quadros · ${job.steps} passos · seed ${seed}`);

const res = await fetch(`${base}/prompt`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ prompt: workflow, client_id: 'vcut_test' }),
});
const data = await res.json().catch(() => ({}));
if (!res.ok || !data.prompt_id) {
  console.error('ComfyUI recusou: ' + JSON.stringify(data).slice(0, 800));
  process.exit(1);
}
const promptId = data.prompt_id;
console.log('prompt_id', promptId);

const started = Date.now();
let output = null;
while (Date.now() - started < 45 * 60 * 1000) {
  await new Promise((r) => setTimeout(r, 3000));
  const hist = await fetch(`${base}/history/${encodeURIComponent(promptId)}`).then((r) => r.json()).catch(() => null);
  const item = hist && hist[promptId];
  if (item) {
    if (item.status && item.status.status_str === 'error') {
      console.error('Falhou no ComfyUI: ' + JSON.stringify(item.status).slice(0, 1200));
      process.exit(1);
    }
    output = service.pickOutput(item);
    if (output) break;
  }
  const secs = Math.round((Date.now() - started) / 1000);
  if (secs % 15 < 3) console.log(`aguardando… ${secs}s`);
}
if (!output) {
  console.error('Tempo esgotado esperando o vídeo.');
  process.exit(1);
}

const url = `${base}/view?filename=${encodeURIComponent(output.filename)}&subfolder=${encodeURIComponent(output.subfolder || '')}&type=${encodeURIComponent(output.type || 'output')}`;
const outDir = path.join(process.cwd(), 'cache', 'ltx-test');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'ltx-test.mp4');
const vid = await fetch(url);
if (!vid.ok) {
  console.error('Falha ao baixar o vídeo: HTTP ' + vid.status);
  process.exit(1);
}
fs.writeFileSync(outFile, Buffer.from(await vid.arrayBuffer()));
console.log(`Vídeo salvo: ${outFile} (${(fs.statSync(outFile).size / 1e6).toFixed(2)} MB) em ${Math.round((Date.now() - started) / 1000)}s`);

try {
  const ffprobe = require('ffprobe-static').path;
  const probe = spawnSync(ffprobe, ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', outFile], { encoding: 'utf8' });
  const info = JSON.parse(probe.stdout);
  const v = (info.streams || []).find((s) => s.codec_type === 'video');
  const a = (info.streams || []).find((s) => s.codec_type === 'audio');
  console.log(`ffprobe: ${v ? `${v.codec_name} ${v.width}x${v.height} ${Number(info.format.duration).toFixed(2)}s` : 'sem vídeo'}`);
  console.log(a ? `áudio: SIM · ${a.codec_name} ${a.sample_rate} Hz · ${a.channels} canal(is)` : 'áudio: não');
} catch (e) {
  console.warn('ffprobe indisponível:', e.message);
}
