const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-impact',
  name: 'Impacto de Gibi',
  category: 'video',
  icon: '💥',
  description: 'Socorro! O quadro leva um soco: zoom de impacto, clarão, anel de choque, linhas de velocidade e um balão de gibi escrito na cara.',
  audioFx: { preset: 'drive', mix: 0.55, tone: 2200 },
  params: [
    { key: 'zoom', label: 'Zoom do soco', min: 0, max: 1.5, step: 0.01, default: 0.55 },
    { key: 'word', label: 'Palavra', type: 'text', default: 'POW!' },
    { key: 'color', label: 'Cor do balão', type: 'color', default: '#ffe14d' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const hit = Math.max(0, 1 - prog * 5);
    const src = x.shot(ctx, w, h);
    x.camera(ctx, w, h, src, {
      zoom: 1 + x.easeOut(prog) * n(p.zoom, 0.55),
      shake: Math.min(w, h) * 0.012 * (1 - prog * 0.7),
      rotate: Math.sin(t * 21) * 0.012,
      time: t,
    });
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.006 * (0.4 + hit), angle: t * 4 });
    x.speedLines(ctx, w, h, { count: 46, intensity: 0.5 + hit * 0.6, time: t, seed: 2 });
    x.shockRing(ctx, w, h, { progress: c01(prog * 1.5), maxR: Math.max(w, h) * 0.62, color: p.color || '#ffe14d' });
    x.comicText(ctx, w, h, p.word || 'POW!', {
      x: 0.5, y: 0.26, size: Math.min(w, h) * (0.13 + hit * 0.05),
      rotate: -0.13, pop: 1 + hit * 0.5, color: p.color || '#ffe14d',
    });
    if (hit > 0.01) x.flash(ctx, w, h, { alpha: hit * 0.65 });
    x.vignette(ctx, w, h, { strength: 0.22 });
  },
};
