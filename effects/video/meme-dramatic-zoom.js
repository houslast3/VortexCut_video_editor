const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-dramatic-zoom',
  name: 'Zoom Dramático de Novela',
  category: 'video',
  icon: '🎬',
  description: 'Zoom lento e inevitável, faixas de cinema, poeira no ar e vinheta pesada. A câmera se aproxima como se fosse revelar um segredo terrível.',
  audioFx: { preset: 'reverb', mix: 0.4, decay: 2.8, seconds: 3, tone: 4200 },
  params: [
    { key: 'zoom', label: 'Zoom', min: 0, max: 1.2, step: 0.01, default: 0.45 },
    { key: 'bars', label: 'Faixas de cinema', min: 0, max: 0.3, step: 0.005, default: 0.11 },
    { key: 'dust', label: 'Poeira', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const src = x.shot(ctx, w, h);
    x.camera(ctx, w, h, src, {
      zoom: 1 + x.easeOut(prog) * n(p.zoom, 0.45),
      shake: Math.min(w, h) * 0.0016,
      time: t,
      trail: 1,
    });
    x.particles(ctx, w, h, {
      count: Math.round(50 * n(p.dust, 1)), time: t * 0.5, seed: 4,
      spread: Math.max(w, h) * 0.8, size: Math.min(w, h) * 0.0022,
      colors: ['rgba(255,245,220,0.6)'], shape: 'dot', alpha: 0.6, gravity: -h * 0.02,
    });
    x.vignette(ctx, w, h, { strength: 0.55, inner: 0.18 });
    x.scanlines(ctx, w, h, { alpha: 0.045, gap: 4 });
    const bar = Math.max(0, n(p.bars, 0.11)) * h;
    if (bar > 0.5) {
      ctx.save();
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, bar);
      ctx.fillRect(0, h - bar, w, bar);
      ctx.restore();
    }
  },
};
