/*
 * Processo de render paralelo.
 *
 * Cada janela oculta recebe uma FAIXA de quadros da timeline, monta o mesmo
 * motor do editor (compositor + efeitos + MediaPipe pelo catálogo já salvo +
 * OfflineAudioContext) e devolve:
 *   - H.264 elementar (WebCodecs) da faixa;
 *   - WAV PCM da mesma faixa.
 *
 * O processo principal emenda as faixas com FFmpeg. Nada é gravado da tela e
 * nada roda em tempo real.
 */
import { EditorState } from './state.js';
import { EffectRegistry } from './engine/effects.js';
import { MediaPool } from './engine/mediapool.js';
import { AudioEngine } from './engine/audio.js';
import { TrackingService } from './engine/tracking.js';
import { Compositor } from './engine/compositor.js';
import { installFX3D } from './engine/fx3d.js';
import { installChaosFX } from './engine/chaos-fx.js';
import { installTextEngine } from './engine/text-engine.js';
import { renderFrames, encodeWav } from './engine/offline.js';

const api = window.api;
let index = 0;
let cancelled = false;

function log(message) {
  try { api.render.log({ index, message: String(message) }); } catch (e) { /* noop */ }
}

function pickEncoderConfig(W, H, fps) {
  const bitrate = Math.max(4_000_000, Math.round(W * H * fps * 0.14));
  return [
    { codec: 'avc1.640028', width: W, height: H, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'annexb' } },
    { codec: 'avc1.4d0028', width: W, height: H, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'annexb' } },
    { codec: 'avc1.42E01E', width: W, height: H, bitrate: Math.round(bitrate * 0.7), framerate: fps, latencyMode: 'quality', avc: { format: 'annexb' } },
  ];
}

async function run() {
  const job = await api.render.job();
  if (!job) throw new Error('Sem trabalho de render para este processo.');
  index = Number(job.index) || 0;
  installFX3D();
  installChaosFX();
  installTextEngine();

  const init = await api.init();
  const state = new EditorState(job.project, init.settings || {});
  const registry = new EffectRegistry(api, init);
  await registry.load();
  const pool = new MediaPool(state);
  const audio = new AudioEngine(state, registry);
  const tracking = new TrackingService(api, state, registry, pool, init);
  // Sem detecção ao vivo aqui: o render paralelo usa o catálogo já calculado.
  tracking.offline = true;
  const canvas = document.getElementById('frame');
  const compositor = new Compositor(canvas, null, state, registry, pool, audio, tracking);
  tracking._compositor = compositor;
  compositor.resize(job.width, job.height);

  // Catálogos de rosto/pose salvos pelo app: os efeitos de rosto continuam
  // funcionando no render paralelo sem depender do Chromium visível.
  for (const media of state.project.media || []) {
    if (!media || !media.id) continue;
    try {
      const cat = await api.auto.read('catalog-' + media.id);
      const faces = cat && (cat.faces || (cat.frames ? cat : null));
      if (faces && Array.isArray(faces.frames) && faces.frames.length) {
        tracking.adoptFaceCatalog(media.id, faces);
      }
    } catch (e) { /* sem catálogo para esta mídia */ }
  }

  const fps = Math.max(1, Number(job.fps) || 30);
  const total = Math.max(0.05, Number(job.total) || 0.05);
  const firstFrame = Math.max(0, Number(job.first) || 0);
  const lastFrame = Math.max(firstFrame + 1, Number(job.last) || firstFrame + 1);
  const from = firstFrame / fps;
  const to = lastFrame / fps;
  const count = lastFrame - firstFrame;

  // 1) Áudio da faixa (determinístico, mais rápido que tempo real).
  let audioBytes = null;
  try {
    const buf = await audio.renderOffline(Math.min(total, to), { sampleRate: Number(job.sampleRate) || 48000, from });
    audioBytes = encodeWav(buf);
    await api.exporter.streamAudio(job.streamId, audioBytes);
  } catch (e) {
    log('Áudio da parte ' + (index + 1) + ' falhou: ' + e.message);
  }

  // 2) Vídeo da faixa.
  if (typeof window.VideoEncoder !== 'function') throw new Error('WebCodecs indisponível neste processo.');
  let cfg = null;
  for (const c of pickEncoderConfig(job.width, job.height, fps)) {
    try {
      const s = await VideoEncoder.isConfigSupported(c);
      if (s.supported) { cfg = c; break; }
    } catch (e) { /* tenta o próximo */ }
  }
  if (!cfg) throw new Error('Nenhum codificador H.264 compatível.');

  const pending = [];
  let encError = null;
  const encoder = new VideoEncoder({
    output: (chunk) => {
      const buf = new ArrayBuffer(chunk.byteLength);
      chunk.copyTo(buf);
      pending.push(api.exporter.streamChunk(job.streamId, buf).catch((e) => { encError = e; }));
    },
    error: (e) => { encError = e; },
  });
  encoder.configure(cfg);

  try {
    await renderFrames(
      { state, compositor, pool, player: { pause() {}, setQuality() {}, setAutoQuality() {}, invalidate() {}, quality: '540p', autoQuality: false } },
      {
        fps,
        duration: total,
        firstFrame,
        lastFrame,
        isCancelled: () => cancelled,
        onFrame: async (cv, t, i) => {
          if (encError) throw encError;
          const frame = new VideoFrame(cv, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / fps) });
          encoder.encode(frame, { keyFrame: (i - firstFrame) % Math.max(1, fps * 2) === 0 });
          frame.close();
          if (encoder.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 3));
        },
        onProgress: (pct) => {
          try { api.render.progress({ index, pct, frames: Math.round((pct / 100) * count) }); } catch (e) { /* noop */ }
        },
      }
    );
    await encoder.flush();
  } finally {
    try { encoder.close(); } catch (e) { /* noop */ }
  }
  await Promise.all(pending);
  if (encError) throw encError;
  return { index, frames: count, audio: !!audioBytes };
}

run()
  .then((r) => { try { api.render.done(r); } catch (e) { /* noop */ } })
  .catch((err) => {
    const message = String((err && err.message) || err);
    if (!cancelled) log('Parte ' + (index + 1) + ': ' + message);
    try { api.render.error({ index, message }); } catch (e) { /* noop */ }
  });

window.addEventListener('beforeunload', () => { cancelled = true; });
