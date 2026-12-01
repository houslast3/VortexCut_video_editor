const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-confetti',
  name: 'Chuva de Confete',
  category: 'video',
  icon: '🎊',
  description: 'Confete pra todo lado, canhão de festa na cara, tremor de alegria e um grito de PARABÉNS no meio do caos.',
  audioFx: { preset: 'echo', mix: 0.3, time: 0.18, feedback: 0.25 },
  params: [
    { key: 'count', label: 'Confetes', min: 20, max: 400, step: 10, default: 160 },
    { key: 'word', label: 'Grito', type: 'text', default: 'PARABÉNS!' },
    { key: 'shake', label: 'Tremor', min: 0, max: 2, step: 0.01, default: 0.7 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    x.camera(ctx, w, h, src, {
      zoom: 1.02 + prog * 0.06,
      shake: Math.min(w, h) * 0.012 * n(p.shake, 0.7),
      time: t,
    });
    x.particles(ctx, w, h, {
      count: Math.round(n(p.count, 160)),
      x: 0.5, y: 0.45,
      spread: Math.max(w, h) * (0.4 + prog * 0.5),
      size: Math.min(w, h) * 0.009,
      shape: 'confetti',
      time: t, speed: 0.8,
      colors: ['#ff3d81', '#ffd93d', '#4de1ff', '#7dff6e', '#c78bff', '#ffffff'],
      gravity: h * 0.35,
      progress: prog,
      seed: 13,
    });
    x.comicText(ctx, w, h, p.word || 'PARABÉNS!', {
      x: 0.5, y: 0.2, size: Math.min(w, h) * 0.11,
      rotate: -0.08, pop: 0.9 + prog * 0.5, color: '#ffe14d',
    });
    x.hueFlash(ctx, w, h, { time: t, alpha: 0.12, speed: 200 });
    x.vignette(ctx, w, h, { strength: 0.25 });
    if (prog < 0.2) x.flash(ctx, w, h, { alpha: (0.2 - prog) * 2 });
  },
};
