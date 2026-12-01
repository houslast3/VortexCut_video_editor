const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-glitch',
  name: 'Glitch Total',
  category: 'video',
  icon: '📡',
  description: 'O arquivo corrompeu: blocos pulando, cores separadas, fatias fora do lugar e rasgos de estática. Vai piorando conforme o tempo passa.',
  audioFx: { preset: 'bitcrush', mix: 0.65, steps: 4 },
  params: [
    { key: 'power', label: 'Corrupção', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'blocks', label: 'Blocos', min: 2, max: 20, step: 1, default: 7 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const power = Math.max(0, n(p.power, 1));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.restore();
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.016 * power, angle: t * 5, alpha: 0.45 });
    const blocks = Math.max(2, Math.round(n(p.blocks, 7)));
    for (let i = 0; i < blocks; i++) {
      const seed = i * 3.1 + Math.floor(t * 9);
      const bx = x.hash(seed) * w;
      const by = x.hash(seed + 1.7) * h;
      const bw = w * (0.08 + x.hash(seed + 3.3) * 0.3);
      const bh = h * (0.02 + x.hash(seed + 5.1) * 0.1);
      const dx = (x.hash(seed + 7.7) - 0.5) * w * 0.14 * power;
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, by, bw, bh);
      ctx.clip();
      x.blit(ctx, src, dx, by, w, bh);
      ctx.restore();
    }
    for (let i = 0; i < Math.round(60 * power); i++) {
      ctx.save();
      ctx.globalAlpha = 0.1 + x.hash(i * 4.1) * 0.3;
      ctx.fillStyle = i % 2 ? '#ffffff' : '#00e5ff';
      ctx.fillRect(x.hash(i * 2.7) * w, x.hash(i * 8.3 + Math.floor(t * 20)) * h, w * 0.06 * x.hash(i), 2);
      ctx.restore();
    }
    x.scanlines(ctx, w, h, { alpha: 0.14, gap: 3 });
    x.shockRing(ctx, w, h, { progress: (t * 0.7) % 1, color: '#00e5ff', alpha: 0.25, maxR: Math.max(w, h) * 0.7 });
  },
};
