const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-ghost-trails',
  name: 'Rastro Fantasma',
  category: 'video',
  icon: '👻',
  description: 'Cada movimento deixa cópias translúcidas para trás. O vídeo fica assombrado, com fantasmas coloridos repetindo o quadro.',
  audioFx: { preset: 'echo', mix: 0.5, time: 0.3, feedback: 0.5, tone: 3000 },
  params: [
    { key: 'copies', label: 'Fantasmas', min: 1, max: 8, step: 1, default: 5 },
    { key: 'spread', label: 'Distância', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'angle', label: 'Ângulo', min: 0, max: 360, step: 1, default: 25 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const copies = Math.max(1, Math.round(n(p.copies, 5)));
    const spread = Math.max(0, n(p.spread, 0.4));
    const ang = (n(p.angle, 25) * Math.PI) / 180;
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    ctx.fillStyle = '#06040a';
    ctx.fillRect(0, 0, w, h);
    for (let i = copies; i >= 0; i--) {
      const k = i / copies;
      const dx = Math.cos(ang + t * 0.4) * w * 0.09 * spread * k + Math.sin(t * 2 + i) * w * 0.01;
      const dy = Math.sin(ang + t * 0.4) * h * 0.09 * spread * k + Math.cos(t * 1.7 + i) * h * 0.01;
      ctx.save();
      ctx.globalAlpha = i === 0 ? 1 : 0.1 + (1 - k) * 0.18;
      ctx.globalCompositeOperation = i === 0 ? 'source-over' : 'lighter';
      x.blit(ctx, src, dx, dy, w, h);
      ctx.restore();
    }
    ctx.restore();
    x.colorWash(ctx, w, h, { color: '#7b5cff', alpha: 0.1, mode: 'screen' });
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.005, angle: t });
    x.vignette(ctx, w, h, { strength: 0.45 });
  },
};
