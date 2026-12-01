const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-disco',
  name: 'Bola de Espelhos',
  category: 'video',
  icon: '🪩',
  description: 'Feixes de luz girando, cores trocando e brilhos de discoteca por cima do vídeo.',
  audioFx: { preset: 'echo', mix: 0.35, feedback: 0.3, time: 0.22 },
  params: [
    { key: 'beams', label: 'Feixes', min: 3, max: 20, step: 1, default: 10 },
    { key: 'spin', label: 'Giro', min: 0, max: 4, step: 0.05, default: 0.9 },
    { key: 'hue', label: 'Cores', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const beams = Math.max(3, Math.round(n(p.beams, 10)));
    const spin = n(p.spin, 0.9);
    const src = x.shot(ctx, w, h);
    x.camera(ctx, w, h, src, { zoom: 1.04, time: t });
    x.hueFlash(ctx, w, h, { time: t, alpha: n(p.hue, 0.4) * 0.5, speed: 240, mode: 'overlay' });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(w / 2, h * 0.1);
    for (let i = 0; i < beams; i++) {
      const a = (i / beams) * Math.PI * 2 + t * spin;
      const reach = Math.hypot(w, h);
      ctx.globalAlpha = 0.1 + 0.05 * Math.sin(t * 3 + i);
      ctx.fillStyle = `hsl(${((i / beams) * 360 + t * 90) % 360}, 100%, 62%)`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * reach * 0.35, Math.sin(a) * reach * 0.35 + reach * 0.4);
      ctx.lineTo(Math.cos(a + 0.12) * reach, Math.sin(a + 0.12) * reach + reach * 0.4);
      ctx.lineTo(Math.cos(a + 0.12) * reach * 0.35, Math.sin(a + 0.12) * reach * 0.35 + reach * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    x.particles(ctx, w, h, { count: 60, x: 0.5, y: 0.2, time: t, seed: 12, shape: 'star', spread: Math.max(w, h) * 0.6, size: Math.min(w, h) * 0.007 });
    x.vignette(ctx, w, h, { strength: 0.35 });
  },
};
