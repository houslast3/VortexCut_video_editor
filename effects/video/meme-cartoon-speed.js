const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-cartoon-speed',
  name: 'Corrida de Desenho',
  category: 'video',
  icon: '🏃',
  description: 'Zoom pulsando, linhas de velocidade explodindo e um grito de gibi: o quadro sai correndo.',
  audioFx: { preset: 'drive', mix: 0.45, tone: 3200 },
  params: [
    { key: 'zoom', label: 'Pulsação do zoom', min: 0, max: 1, step: 0.01, default: 0.28 },
    { key: 'lines', label: 'Linhas de velocidade', min: 0, max: 1, step: 0.01, default: 0.85 },
    { key: 'word', label: 'Palavra', type: 'text', default: 'VRUM!' },
    { key: 'color', label: 'Cor', type: 'color', default: '#7cf7ff' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const src = x.shot(ctx, w, h);
    const pulse = 1 + Math.abs(Math.sin(t * 6)) * n(p.zoom, 0.28);
    x.camera(ctx, w, h, src, { zoom: pulse, focusX: 0.5, focusY: 0.5, trail: 2, time: t });
    x.speedLines(ctx, w, h, {
      count: 60, intensity: n(p.lines, 0.85), time: t, seed: 4,
      color: 'rgba(255,255,255,0.75)',
    });
    x.comicText(ctx, w, h, p.word || 'VRUM!', {
      x: 0.5, y: 0.2, size: Math.min(w, h) * 0.14,
      rotate: -0.12, color: p.color || '#7cf7ff', pop: 1 + Math.abs(Math.sin(t * 5)) * 0.15,
    });
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.004, angle: t * 5, alpha: 0.16 });
    x.vignette(ctx, w, h, { strength: 0.18 + prog * 0.1 });
  },
};
