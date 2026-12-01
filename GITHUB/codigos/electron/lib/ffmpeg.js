'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { getPaths } = require('./paths');

let ffmpegPath = null;
let ffprobePath = null;

function unpack(p) {
  if (!p) return p;
  return p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep).replace(/app\.asar([\\/])/g, 'app.asar.unpacked$1');
}

function resolveFfmpeg() {
  if (ffmpegPath && fs.existsSync(ffmpegPath)) return ffmpegPath;
  const candidates = [];
  try { candidates.push(unpack(require('ffmpeg-static'))); } catch (e) { /* optional */ }
  // Fora do Electron (scripts/testes) getPaths() não existe.
  let binDir = '';
  try { binDir = getPaths().binDir; } catch (e) { binDir = ''; }
  candidates.push(path.join(binDir, 'ffmpeg.exe'), path.join(binDir, 'ffmpeg'));
  candidates.push('ffmpeg');
  for (const c of candidates) {
    if (!c) continue;
    if (c === 'ffmpeg') { ffmpegPath = c; return c; }
    if (fs.existsSync(c)) { ffmpegPath = c; return c; }
  }
  ffmpegPath = 'ffmpeg';
  return ffmpegPath;
}

function resolveFfprobe() {
  if (ffprobePath && fs.existsSync(ffprobePath)) return ffprobePath;
  const candidates = [];
  try { candidates.push(unpack(require('ffprobe-static').path)); } catch (e) { /* optional */ }
  let binDir = '';
  try { binDir = getPaths().binDir; } catch (e) { binDir = ''; }
  candidates.push(path.join(binDir, 'ffprobe.exe'), path.join(binDir, 'ffprobe'));
  candidates.push('ffprobe');
  for (const c of candidates) {
    if (!c) continue;
    if (c === 'ffprobe') { ffprobePath = c; return c; }
    if (fs.existsSync(c)) { ffprobePath = c; return c; }
  }
  ffprobePath = 'ffprobe';
  return ffprobePath;
}

function run(bin, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      windowsHide: true,
      cwd: opts.cwd,
      env: { ...process.env, ...(opts.env || {}) },
    });
    let stdout = [];
    let stderr = '';
    let outLen = 0;
    const maxOut = opts.maxBuffer || 64 * 1024 * 1024;
    if (child.stdout) {
      child.stdout.on('data', (d) => {
        if (opts.onStdout) { try { opts.onStdout(d); } catch (e) { /* noop */ } }
        if (outLen < maxOut) { stdout.push(d); outLen += d.length; }
      });
    }
    if (child.stderr) child.stderr.on('data', (d) => { stderr += d.toString(); if (stderr.length > 200000) stderr = stderr.slice(-100000); });
    if (opts.onSpawn) opts.onSpawn(child);
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve({ code, stdout: Buffer.concat(stdout), stderr });
      else {
        const err = new Error(`ffmpeg/ffprobe falhou (${code}): ${stderr.slice(-4000)}`);
        err.code = code;
        err.stderr = stderr;
        reject(err);
      }
    });
  });
}

async function version() {
  const bin = resolveFfmpeg();
  const r = await run(bin, ['-hide_banner', '-version']);
  return r.stdout.toString().split(/\r?\n/)[0];
}

async function probe(file) {
  const bin = resolveFfprobe();
  const r = await run(bin, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  const json = JSON.parse(r.stdout.toString('utf8'));
  const streams = json.streams || [];
  const v = streams.find((s) => s.codec_type === 'video' && s.disposition && s.disposition.attached_pic !== 1);
  const a = streams.find((s) => s.codec_type === 'audio');
  const fmt = json.format || {};
  const parseRate = (str) => {
    if (!str) return 0;
    const [n, d] = String(str).split('/').map(Number);
    return d ? n / d : Number(str) || 0;
  };
  let duration = parseFloat(fmt.duration || (v && v.duration) || (a && a.duration) || 0);
  if (!Number.isFinite(duration)) duration = 0;
  const kind = v ? (v.codec_name === 'gif' ? 'gif' : 'video') : a ? 'audio' : 'unknown';
  // Vídeo de celular: o ffprobe devolve as dimensões CODIFICADAS (ex.: 1920x1080)
  // e a rotação em side_data/tags. O player aplica a rotação, então tocamos
  // 1080x1920. Guardar 1920x1080 fazia todo rastreio facial mapear errado.
  const rotation = Number((v && v.tags && v.tags.rotate) || 0);
  const displayRotation = rotation || (() => {
    const sd = v && Array.isArray(v.side_data_list)
      ? v.side_data_list.find((s) => s && s.rotation != null)
      : null;
    return sd ? Number(sd.rotation) : 0;
  })();
  const upright = Math.abs(displayRotation) % 180 === 90;
  return {
    duration,
    width: v ? (upright ? v.height : v.width) : 0,
    height: v ? (upright ? v.width : v.height) : 0,
    fps: v ? parseRate(v.avg_frame_rate || v.r_frame_rate) : 0,
    kind,
    hasAudio: !!a,
    videoCodec: v ? v.codec_name : '',
    audioCodec: a ? a.codec_name : '',
    size: parseInt(fmt.size || 0, 10),
    format: fmt.format_name || '',
    rotation: displayRotation,
    streams,
  };
}

async function thumbnail(file, out, opts = {}) {
  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  if (opts.ss) args.push('-ss', String(opts.ss));
  args.push('-i', file, '-frames:v', '1', '-vf', `scale=${opts.width || 480}:-2:force_original_aspect_ratio=decrease`, '-q:v', '3', out);
  await run(resolveFfmpeg(), args);
  return out;
}

async function waveImage(file, out, opts = {}) {
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-filter_complex',
    `showwavespic=s=${opts.width || 480}x${opts.height || 120}:colors=${opts.color || '#8b5cf6'}:split_channels=0`,
    '-frames:v', '1', out];
  await run(resolveFfmpeg(), args);
  return out;
}

async function proxy(file, out, opts = {}) {
  const h = opts.height || 540;
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', file,
    '-vf', `scale=-2:${h}:force_original_aspect_ratio=decrease,fps=30`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'fastdecode', '-crf', '27', '-pix_fmt', 'yuv420p',
    '-g', '30', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out];
  await run(resolveFfmpeg(), args);
  return out;
}

async function extractAudio(file, out) {
  await run(resolveFfmpeg(), ['-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-vn', '-c:a', 'aac', '-b:a', '160k', out]);
  return out;
}

async function transcodeMp4(file, out, opts = {}) {
  await run(resolveFfmpeg(), ['-y', '-hide_banner', '-loglevel', 'error', '-i', file,
    '-c:v', 'libx264', '-preset', opts.preset || 'veryfast', '-crf', String(opts.crf || 20),
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]);
  return out;
}

async function peaks(file, opts = {}) {
  const buckets = opts.buckets || 1400;
  const rate = opts.rate || 4000;
  const r = await run(resolveFfmpeg(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-f', 'f32le', 'pipe:1'], { maxBuffer: 512 * 1024 * 1024 });
  const buf = r.stdout;
  const samples = Math.floor(buf.length / 4);
  const out = new Array(buckets).fill(0);
  if (!samples) return out;
  const step = Math.max(1, Math.floor(samples / buckets));
  let max = 1e-6;
  for (let b = 0; b < buckets; b++) {
    let m = 0;
    const start = b * step;
    const end = Math.min(samples, start + step);
    for (let i = start; i < end; i += 4) {
      const v = Math.abs(buf.readFloatLE(i * 4));
      if (v > m) m = v;
    }
    out[b] = m;
    if (m > max) max = m;
  }
  for (let i = 0; i < buckets; i++) out[i] = Math.min(1, out[i] / max);
  return out;
}

/**
 * Extrai frames RGB24 diretamente pela saída do ffmpeg (sem arquivos
 * intermediários). Retorna um Buffer com N blocos de size*size*3 bytes.
 * O método antigo (image2 + .rgb) gerava arquivos vazios em alguns builds do
 * ffmpeg, o que fazia a detecção receber NaN e não encontrar nada.
 */
async function extractFramesRaw(file, opts = {}) {
  const size = opts.size || 640;
  const fps = opts.fps || 6;
  const start = opts.start || 0;
  const duration = opts.duration || 10;
  const args = ['-hide_banner', '-loglevel', 'error', '-ss', String(start), '-t', String(duration), '-i', file,
    '-vf', `fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x000000`,
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'];
  const r = await run(resolveFfmpeg(), args, { maxBuffer: 512 * 1024 * 1024 });
  return r.stdout;
}

async function extractFrameRaw(file, outDir, opts = {}) {
  const { ensureDir } = require('./paths');
  ensureDir(outDir);
  const size = opts.size || 640;
  const fps = opts.fps || 6;
  const start = opts.start || 0;
  const duration = opts.duration || 10;
  const pattern = path.join(outDir, 'f_%06d.rgb');
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(start), '-t', String(duration), '-i', file,
    '-vf', `fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x000000`,
    '-f', 'image2', '-pix_fmt', 'rgb24', pattern];
  await run(resolveFfmpeg(), args);
  const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.rgb')).sort();
  return files.map((f) => path.join(outDir, f));
}

async function makeTestVideo(out, opts = {}) {
  const dur = opts.duration || 4;
  const args = ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `testsrc2=size=1280x720:rate=30:duration=${dur}`,
    '-f', 'lavfi', '-i', `sine=frequency=440:sample_rate=48000:duration=${dur}`,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-shortest', out];
  await run(resolveFfmpeg(), args);
  return out;
}

module.exports = {
  resolveFfmpeg, resolveFfprobe, run, version, probe, thumbnail, waveImage, proxy,
  extractAudio, transcodeMp4, peaks, extractFramesRaw, extractFrameRaw, makeTestVideo,
};
