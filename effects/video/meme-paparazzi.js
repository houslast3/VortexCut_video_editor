const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-paparazzi',
  name: 'Paparazzi',
  category: 'video',
  icon: '📸',
  description: 'Flashes de fotógrafo estourando em cantos aleatórios, com o quadro tremendo de leve.',
  audioFx: { preset: 'bitcrush', mix: 0.35 },
  params: [
    { key: 'flashes', label: 'Flashes por segundo', min: 0.5, max: 10, step: 0.1, default: 3.5 },
    { key: 'power', label: 'Força do flash', min: 0, max: 1, step: 0.01, default: 0.7 },
    { key: 'shake', label: 'Tremida', min: 0, max: 1, step: 0.01, default: 0.3 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const rate = Math.max(0.2, n(p.flashes, 3.5));
    const power = Math.max(0, Math.min(1, n(p.power, 0.7)));
    const src = x.shot(ctx, w, h);
    const step = Math.floor(t * rate);
    x.camera(ctx, w, h, src, {
      zoom: 1 + (step % 3 === 0 ? 0.04 * power : 0),
      shake: Math.min(w, h) * 0.012 * n(p.shake, 0.3),
      time: t,
    });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
      const seed = step - k;
      if (seed < 0) continue;
      const fade = 1 - k * 0.28;
      const fx = x.hash(seed * 3.1) * w;
      const fy = x.hash(seed * 7.7) * h;
      try {
        const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, Math.min(w, h) * 0.5);
        g.addColorStop(0, `rgba(255,255,255,${(0.85 * power * fade).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } catch (e) { /* gradiente opcional */ }
    }
    ctx.restore();
    if (step > 0) x.flash(ctx, w, h, { alpha: power * 0.18 * (1 - ((t * rate) % 1)) });
    x.vignette(ctx, w, h, { strength: 0.25 });
  },
};
