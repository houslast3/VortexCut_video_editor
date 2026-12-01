/**
 * Smoke test do render paralelo: sobe o Electron de verdade, abre um projeto
 * com um clipe, renderiza em 2 partes e confere o MP4 final.
 *
 * Rodar: node scripts/smoke-parallel.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('ffprobe-static').path;
const { _electron } = require('playwright-core');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vcut-par-smoke-'));
const projectDir = path.join(tmp, 'proj');
const userData = path.join(tmp, 'userdata');
fs.mkdirSync(projectDir, { recursive: true });
fs.mkdirSync(userData, { recursive: true });

const clip = path.join(projectDir, 'clip.mp4');
const gen = spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error',
  '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=2.4',
  '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2.4',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-shortest', clip], { encoding: 'utf8' });
if (gen.status !== 0) throw new Error('ffmpeg base falhou: ' + gen.stderr);

const projectFile = path.join(projectDir, 'project.vcut');
fs.writeFileSync(projectFile, JSON.stringify({
  version: 1,
  name: 'smoke',
  fps: 24,
  width: 320,
  height: 180,
  media: [{ id: 'm1', name: 'clip.mp4', file: 'clip.mp4', kind: 'video', duration: 2.4, hasAudio: true, width: 320, height: 180 }],
  tracks: [
    { id: 't1', type: 'video', name: 'V1', clips: [
      { id: 'c1', type: 'video', mediaId: 'm1', start: 0, duration: 2.4, in: 0, out: 2.4, enabled: true },
    ] },
  ],
  markers: [],
  mediaRanges: {},
}, null, 2), 'utf8');

const out = path.join(tmp, 'out.mp4');
let app = null;
const problems = [];
try {
  app = await _electron.launch({
    args: ['.'],
    cwd: root,
    env: { ...process.env, VCUT_USERDATA: userData },
    timeout: 60000,
  });
  const page = await app.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.waitForFunction(() => !!(window.api && window.api.exporter && window.api.exporter.parallel), null, { timeout: 60000 });
  await page.evaluate((file) => window.api.project.openPath(file), projectFile);
  console.log('projeto aberto, renderizando em 2 partes…');
  const res = await page.evaluate((o) => window.api.exporter.parallel(o), {
    filePath: out, parts: 2, crf: 28, encoder: 'auto',
  });
  console.log('resultado:', JSON.stringify(res));
  if (!fs.existsSync(out)) throw new Error('MP4 final não existe');
  const probe = spawnSync(ffprobePath, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', out], { encoding: 'utf8' });
  const info = JSON.parse(probe.stdout);
  const dur = Number(info.format.duration);
  const hasVideo = info.streams.some((s) => s.codec_type === 'video');
  const hasAudio = info.streams.some((s) => s.codec_type === 'audio');
  console.log(`MP4 final: ${dur.toFixed(2)}s, vídeo=${hasVideo}, áudio=${hasAudio}, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
  if (!hasVideo || dur < 2.0 || dur > 3.2) throw new Error('duração/streams do MP4 fora do esperado: ' + dur);
  if (problems.length) console.log('avisos do renderer:\n  ' + problems.slice(0, 6).join('\n  '));
  console.log('\x1b[32mOK — render paralelo funcionando de ponta a ponta.\x1b[0m');
} catch (e) {
  console.log('\x1b[31mFALHOU:\x1b[0m ' + (e && e.message));
  if (problems.length) console.log('avisos do renderer:\n  ' + problems.slice(0, 10).join('\n  '));
  process.exitCode = 1;
} finally {
  try { if (app) await app.close(); } catch (e) { /* noop */ }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* noop */ }
}
