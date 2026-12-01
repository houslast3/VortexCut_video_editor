const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-blackout',
  name: 'Caiu a Luz',
  category: 'video',
  icon: '💡',
  description: 'A energia pifa: lâmpada piscando, faíscas, tudo escurece e só sobra uma lanterna tremendo no escuro. Terror de baixo orçamento.',
  audioFx: { preset: 'muffle', mix: 0.9, freq: 380 },
  params: [
    { key: 'dark', label: 'Escuridão', min: 0, max: 1, step: 0.01, default: 0.88 },
    { key: 'flicker', label: 'Pisca-pisca', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'light', label: 'Lanterna', type: 'bool', default: true },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const src = x.shot(ctx, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    const dark = Math.max(0, Math.min(1, n(p.dark, 0.88)));
    const flicker = Math.max(0, n(p.flicker, 1));
    const on = x.hash(Math.floor(t * 18)) > 0.35 * flicker * (1 - prog);
    const level = dark * (on ? 1 : 0.55) * (0.35 + prog * 0.65);
    ctx.save();
    ctx.globalAlpha = level;
    ctx.fillStyle = '#020306';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    if (p.light) {
      const lx = w * (0.35 + Math.sin(t * 1.3) * 0.12);
      const ly = h * (0.5 + Math.cos(t * 0.9) * 0.1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.min(w, h) * 0.42);
      grd.addColorStop(0, 'rgba(255,240,200,0.4)');
      grd.addColorStop(0.5, 'rgba(255,220,150,0.12)');
      grd.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (on && flicker > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.18 * Math.min(1, flicker);
      ctx.fillStyle = '#fff6d8';
      ctx.fillRect(0, 0, w, h * 0.03);
      ctx.restore();
      x.particles(ctx, w, h, {
        count: Math.round(24 * flicker), x: 0.5, y: 0.05,
        spread: Math.max(w, h) * 0.3, size: Math.min(w, h) * 0.003,
        colors: ['#fff2b0', '#ffb347'], time: t, seed: 19, speed: 1.4,
      });
    }
    x.vignette(ctx, w, h, { strength: 0.55 });
  },
};
