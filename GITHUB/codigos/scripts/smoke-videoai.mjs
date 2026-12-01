/**
 * Teste do pipeline de geração de vídeo com IA, sem GPU/ComfyUI de verdade:
 * um servidor HTTP local imita os endpoints do ComfyUI e o teste confere que
 * o serviço enfileira, acompanha a fila, baixa o MP4 e importa na mídia.
 *
 * Rodar: node scripts/smoke-videoai.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static');
const { VideoAiService } = require('../electron/lib/video-ai.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vcut-ai-'));
const comfyRoot = path.join(tmp, 'ComfyUI');
const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config/video-ai.json'), 'utf8'));

// "Instalação" falsa do ComfyUI: main.py + modelos com o nome esperado.
fs.mkdirSync(comfyRoot, { recursive: true });
fs.writeFileSync(path.join(comfyRoot, 'main.py'), '# fake\n');
const modelFiles = [
  ...Object.values(cfg.variants || {}).map((v) => v.checkpoint).filter(Boolean),
  ...Object.values(cfg.models || {}),
  // Modelos do áudio (MMAudio): o status lista tudo o que a IA usa.
  ...((cfg.audio && cfg.audio.files) || []),
];
for (const m of modelFiles) {
  const dest = path.join(comfyRoot, 'models', m.dir, m.file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, Buffer.alloc(12000, 1));
}

// MP4 que o "ComfyUI" devolve.
const generated = path.join(tmp, 'generated.mp4');
spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error',
  '-f', 'lavfi', '-i', 'testsrc2=size=160x96:rate=24:duration=1.2',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', generated], { encoding: 'utf8' });
const generatedBytes = fs.readFileSync(generated);

let historyCalls = 0;
const seen = { prompt: null, queue: 0 };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const json = (obj) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (url.pathname === '/system_stats') return json({ system: { os: 'nt' } });
  if (url.pathname === '/prompt' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { seen.prompt = JSON.parse(body || '{}'); json({ prompt_id: 'p1', number: 1 }); });
    return;
  }
  if (url.pathname === '/queue') { seen.queue++; return json({ queue_running: [], queue_pending: [] }); }
  if (url.pathname === '/history/p1') {
    historyCalls++;
    if (historyCalls < 2) return json({});
    return json({ p1: { status: { status_str: 'success' }, outputs: { 11: { images: [{ filename: 'vcut_ai_00001.mp4', subfolder: '', type: 'output' }] } } } });
  }
  if (url.pathname === '/view') {
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': String(generatedBytes.length) });
    return res.end(generatedBytes);
  }
  res.writeHead(404); res.end('{}');
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const imported = [];
const project = {
  current: { name: 'ai', tracks: [], media: [] },
  async importOne(file) {
    imported.push(file);
    return { id: 'm_generated', name: 'LTX-Video.mp4', file, kind: 'video', duration: 1.2, hasAudio: false };
  },
  decorate(m) { return { ...m, src: 'http://127.0.0.1/clip.mp4' }; },
  async save() { return true; },
};
const store = {
  data: { videoAi: { comfyUrl: `http://127.0.0.1:${port}`, comfyPath: comfyRoot, autoStart: false, pollMs: 300 } },
  get(k) { return this.data[k]; },
  set(k, v) { this.data[k] = v; },
};

const svc = new VideoAiService(project, store, null);
const events = [];
svc.onEvent = (type, data) => { events.push({ type, ...data }); };

function fail(msg) {
  console.log('\x1b[31mFALHOU:\x1b[0m ' + msg);
  server.close();
  process.exitCode = 1;
}

const status = await svc.status();
if (!status.comfyAlive) { fail('status não viu o ComfyUI falso'); }
else if (status.modelsMissing.length) { fail('modelos falsos não foram reconhecidos: ' + JSON.stringify(status.modelsMissing)); }

const started = svc.start({ prompt: 'um gato astronauta', duration: 5, width: 832, height: 480, steps: 8 });
if (!started.id) fail('start não devolveu id');

const done = await new Promise((resolve) => {
  const t = setTimeout(() => resolve(null), 30000);
  svc.onEvent = (type, data) => {
    events.push({ type, ...data });
    if (type === 'videoai:done') { clearTimeout(t); resolve(data); }
    if (type === 'videoai:error') { clearTimeout(t); resolve(null); }
  };
});

server.close();

if (!done) {
  fail('nenhum videoai:done; eventos: ' + JSON.stringify(events.slice(-6)));
} else {
  const errs = events.filter((e) => e.type === 'videoai:error');
  const progress = events.filter((e) => e.type === 'videoai:progress');
  const checks = [
    [seen.prompt && seen.prompt.prompt && seen.prompt.prompt['8'], 'workflow do KSampler não foi enviado'],
    [seen.prompt && seen.prompt.prompt['1'].inputs.ckpt_name === cfg.variants[cfg.variant].checkpoint.file, 'checkpoint padrão da variante não foi usado: ' + (seen.prompt && seen.prompt.prompt['1'].inputs.ckpt_name)],
    [seen.prompt && seen.prompt.prompt['7'].class_type === 'ModelSamplingLTXV', 'amostragem do LTX ausente'],
    [seen.prompt && seen.prompt.prompt['11'].inputs.format === 'mp4', 'workflow sem SaveVideo mp4'],
    [seen.queue > 0, 'não consultou a fila do ComfyUI'],
    [progress.some((p) => p.status === 'generating'), 'sem evento de geração'],
    [done.media && done.media.id === 'm_generated', 'mídia gerada não voltou'],
    [imported.length === 1 && fs.existsSync(imported[0]) === false, 'arquivo temporário não foi limpo após importar'],
    [!errs.length, 'erros: ' + JSON.stringify(errs.slice(0, 2))],
  ];
  const bad = checks.filter(([ok]) => !ok).map(([, msg]) => msg);
  if (bad.length) fail(bad.join(' · '));
  else console.log('\x1b[32mOK — pipeline de IA (fila → ComfyUI → download → mídia) funcionando.\x1b[0m');
}

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* noop */ }
