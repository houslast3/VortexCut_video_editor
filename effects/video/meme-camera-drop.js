const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-camera-drop',
  name: 'Câmera Caindo',
  category: 'video',
  icon: '🎥',
  description: 'Alguém derrubou a câmera: o quadro despenca, quica no chão, tomba de lado e ainda levanta poeira na pancada.',
  audioFx: { preset: 'drive', mix: 0.45, tone: 1900 },
  params: [
    { key: 'power', label: 'Queda', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'bounce', label: 'Quique', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'rotate', label: 'Tombo', min: -1, max: 1, step: 0.01, default: 0.35 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const power = Math.max(0, n(p.power, 1));
    const bounce = Math.max(0, n(p.bounce, 1));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const fall = x.easeOut(prog) * h * 0.16 * power;
    const hop = Math.abs(Math.sin(prog * Math.PI * 3.5)) * h * 0.05 * bounce * (1 - prog);
    const drop = fall - hop;
    x.camera(ctx, w, h, src, {
      zoom: 1.16 + prog * 0.1 * power,
      rotate: Math.sin(t * 6) * 0.02 + prog * n(p.rotate, 0.35) * Math.PI * 0.35,
      offsetY: drop,
      shake: Math.min(w, h) * 0.02 * power * (hop > 1 ? 1 : 0.2),
      time: t,
      bg: '#050505',
    });
    x.particles(ctx, w, h, {
      count: Math.round(50 * power), x: 0.5, y: 0.95,
      spread: Math.max(w, h) * 0.4, size: Math.min(w, h) * 0.006,
      colors: ['rgba(200,190,175,0.6)', 'rgba(255,255,255,0.35)'],
      gravity: -h * 0.02, time: t, seed: 17, alpha: 0.5,
    });
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.006 * power, angle: t * 2, alpha: 0.3 });
    x.vignette(ctx, w, h, { strength: 0.4 });
    if (prog > 0.08 && prog < 0.16) x.flash(ctx, w, h, { alpha: 0.2 });
  },
};
