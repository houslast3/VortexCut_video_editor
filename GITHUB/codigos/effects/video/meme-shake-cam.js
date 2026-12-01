const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-shake-cam',
  name: 'Câmera Tremendo (Terror)',
  category: 'video',
  icon: '📹',
  description: 'Câmera na mão em pânico: tremor constante, balanço, respiração e separação de cor. Parece que o operador está correndo de algo.',
  audioFx: { preset: 'warp', mix: 0.6 },
  params: [
    { key: 'power', label: 'Tremor', min: 0, max: 3, step: 0.01, default: 1.2 },
    { key: 'zoom', label: 'Zoom', min: 1, max: 1.8, step: 0.01, default: 1.14 },
    { key: 'color', label: 'Separação de cor', min: 0, max: 2, step: 0.01, default: 0.8 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const power = Math.max(0, n(p.power, 1.2));
    const src = x.shot(ctx, w, h);
    x.camera(ctx, w, h, src, {
      zoom: n(p.zoom, 1.14),
      shake: Math.min(w, h) * 0.045 * power,
      rotate: Math.sin(t * 9.3) * 0.03 * Math.min(1, power * 0.6) + (x.hash(Math.floor(t * 18)) - 0.5) * 0.02 * power,
      time: t,
      seed: 2,
    });
    x.rgbSplit(ctx, w, h, src, {
      amount: Math.min(w, h) * 0.006 * n(p.color, 0.8),
      angle: t * 2.2,
      alpha: 0.3,
    });
    x.vignette(ctx, w, h, { strength: 0.42 + Math.min(0.3, power * 0.1) });
    if (x.hash(Math.floor(t * 11)) > 0.82) x.flash(ctx, w, h, { alpha: 0.08 * c01(power) });
  },
};
