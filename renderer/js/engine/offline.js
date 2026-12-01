/*
 * Render offline (fora do tempo real).
 *
 * Em vez de gravar a tela enquanto o vídeo toca, este módulo percorre a
 * timeline quadro a quadro: faz seek no clipe, espera o frame decodificar,
 * desenha no compositor e entrega o canvas. Um vídeo de 40 min não espera
 * 40 min — o tempo é o de decodificar/codificar, normalmente muito menor.
 *
 * Tudo é determinístico: os efeitos recebem o tempo do clipe, nunca o relógio.
 */

export function timelineEnd(state) {
  let max = 0;
  for (const track of state.project.tracks) {
    for (const clip of track.clips) max = Math.max(max, Number(clip.start) + Number(clip.duration));
  }
  return Math.max(0.1, max);
}

/**
 * Percorre a timeline em passos de 1/fps.
 * @param {object} ctx  contexto do app (state, compositor, pool, player)
 * @param {object} opts { fps, firstFrame, lastFrame, onFrame(canvas, time, index), onProgress(pct, time), isCancelled() }
 *
 * `firstFrame`/`lastFrame` (exclusivo) permitem renderizar apenas um trecho —
 * é assim que o render paralelo divide a timeline entre processos.
 */
export async function renderFrames(ctx, opts = {}) {
  const { state, compositor, pool, player } = ctx;
  const fps = Math.max(1, Number(opts.fps) || Number(state.fps) || 30);
  const total = Number(opts.duration) > 0 ? Number(opts.duration) : timelineEnd(state);
  const all = Math.max(1, Math.ceil(total * fps));
  const first = Math.max(0, Math.min(all - 1, Math.floor(Number(opts.firstFrame) || 0)));
  const last = Math.max(first + 1, Math.min(all, Math.floor(Number(opts.lastFrame) || all)));
  const frames = last - first;
  const prevPlayhead = state.playhead;
  // Sem detecção AO VIVO durante o render: as posições vêm do catálogo já
  // calculado quando a cena entrou na timeline. Rodar MediaPipe por quadro
  // era o que deixava o render com rastreio lento.
  const tracking = ctx.tracking;
  const prevTrackingOffline = tracking ? tracking.offline : false;
  try {
    player.pause();
    pool.setOffline(true);
    if (tracking) tracking.offline = true;
    const started = performance.now();
    let lastProgress = 0;
    for (let i = first; i < last; i++) {
      if (opts.isCancelled && opts.isCancelled()) break;
      const t = i / fps;
      state.playhead = t;
      await pool.syncAsync(t);
      compositor.render(t, { playing: false, offline: true });
      await opts.onFrame(compositor.canvas, t, i);
      const pct = Math.round(((i - first + 1) / frames) * 100);
      if (opts.onProgress && pct !== lastProgress) {
        lastProgress = pct;
        opts.onProgress(pct, t, performance.now() - started);
      }
      // Devolve o controle ao navegador para o encoder drenar.
      if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
    }
    return { frames, duration: total, fps, first, last, ms: performance.now() - started };
  } finally {
    pool.setOffline(false);
    if (tracking) tracking.offline = prevTrackingOffline;
    state.playhead = prevPlayhead;
    try { pool.sync(prevPlayhead, false); } catch (e) { /* noop */ }
  }
}

/** Codifica um AudioBuffer como WAV PCM 16 bits (o FFmpeg lê direto). */
export function encodeWav(buffer) {
  const channels = Math.min(2, buffer.numberOfChannels || 1);
  const length = buffer.length;
  const sampleRate = buffer.sampleRate;
  const bytes = 44 + length * channels * 2;
  const out = new ArrayBuffer(bytes);
  const view = new DataView(out);
  const str = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  str(0, 'RIFF');
  view.setUint32(4, bytes - 8, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  str(36, 'data');
  view.setUint32(40, length * channels * 2, true);
  const chans = [];
  for (let c = 0; c < channels; c++) chans.push(buffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < channels; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i] || 0));
      view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      off += 2;
    }
  }
  return new Uint8Array(out);
}
