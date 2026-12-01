const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-speed-lines',
  name: 'Linhas de Velocidade (Anime)',
  category: 'video',
  icon: '⚡',
  description: 'Aquele momento de anime: linhas de velocidade explodem do centro, a câmera avança e o quadro treme de tensão.',
  audioFx: { preset: 'warp', mix: 0.75 },
  params: [
    { key: 'count', label: 'Linhas', min: 10, max: 120, step: 1, default: 52 },
    { key: 'zoom', label: 'Avanço', min: 0, max: 1, step: 0.01, default: 0.45 },
    { key: 'focusX', label: 'Foco X', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'focusY', label: 'Foco Y', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const src = x.shot(ctx, w, h);
    const fx = c01(p.focusX == null ? 0.5 : p.focusX);
    const fy = c01(p.focusY == null ? 0.5 : p.focusY);
    x.camera(ctx, w, h, src, {
      zoom: 1 + prog * n(p.zoom, 0.45),
      shake: Math.min(w, h) * 0.006,
      focusX: fx, focusY: fy,
      time: t,
      trail: 2,
    });
    x.speedLines(ctx, w, h, {
      x: fx, y: fy, time: t, seed: 3,
      count: Math.round(n(p.count, 52)),
      intensity: 0.7 + prog * 0.4,
      spin: 0.2,
    });
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.007, angle: t * 4 });
    x.shockRing(ctx, w, h, {
      x: fx, y: fy, progress: (t * 0.9) % 1,
      maxR: Math.max(w, h) * 0.7, color: 'rgba(255,255,255,0.8)', alpha: 0.35,
    });
    if (prog < 0.25) x.flash(ctx, w, h, { alpha: (0.25 - prog) * 0.9 });
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
