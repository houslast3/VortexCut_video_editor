export default {
  id: 'face3d-fogo-boca',
  name: 'Fogo na Boca (reage à fala)',
  category: 'video',
  icon: '🔥',
  description: 'Só acende quando a boca abre: chamas saem da boca real e crescem com a abertura. Ideal para "quando fala, sai fogo".',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 12 },
  defaultConditions: [{ type: 'mouthOpen', op: '>', value: 0.18, ramp: 0.3, hold: 0.12, not: false }],
  audioFx: { preset: 'drive', mix: 0.4, tone: 1600 },
  params: [
    { key: 'intensity', label: 'Intensidade', min: 0.2, max: 2, step: 0.01, default: 1 },
    { key: 'length', label: 'Comprimento', min: 0.3, max: 2.5, step: 0.01, default: 1.2 },
    { key: 'spread', label: 'Abertura', min: 0.2, max: 2, step: 0.01, default: 0.8 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const mouth = FX.mouthOf(env);
    if (!mouth) return;
    const power = env.power == null ? 1 : Math.max(0, Math.min(1, env.power));
    if (power <= 0.01) return;
    const fs = FX.faceSize(env, w, h);
    const c = FX.facePoint(env, mouth.x, mouth.y, w, h);
    const t = Number(env.localTime) || 0;
    const len = fs.h * 0.9 * Number(p.length) * (0.55 + power * 0.75);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = Math.round(46 + 44 * power);
    for (let i = 0; i < count; i++) {
      const ph = (t * (1.4 + i % 7 * 0.05) + i / count) % 1;
      const side = FX.seeded(env, i * 3.3) - 0.5;
      const x = c.x + side * fs.w * 0.16 * Number(p.spread) * ph + Math.sin(t * 6 + i) * fs.w * 0.025;
      const y = c.y + ph * len;
      const r = (1 - ph) * fs.w * 0.075 * Number(p.intensity) * (0.5 + power * 0.8);
      if (r < 0.5) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
      g.addColorStop(0, 'rgba(255,250,210,0.95)');
      g.addColorStop(0.35, 'rgba(255,150,20,0.8)');
      g.addColorStop(0.7, 'rgba(255,60,0,0.35)');
      g.addColorStop(1, 'rgba(255,20,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};
