const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-deep-fried',
  name: 'Meme Frito (Deep Fried)',
  category: 'video',
  icon: '🍟',
  description: 'Saturação no talo, contraste estourado, manchas coloridas e bordas vermelhas: o clássico meme frito em óleo bem quente.',
  audioFx: { preset: 'drive', mix: 0.6, tone: 3200 },
  params: [
    { key: 'heat', label: 'Fritura', min: 0.2, max: 2, step: 0.01, default: 1.1 },
    { key: 'noise', label: 'Manchas', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const heat = Math.max(0.2, n(p.heat, 1.1));
    const noise = Math.max(0, n(p.noise, 1));
    const src = x.shot(ctx, w, h);
    ctx.save();
    ctx.filter = `saturate(${(1.9 + heat * 1.4).toFixed(2)}) contrast(${(1.35 + heat * 0.45).toFixed(2)}) brightness(${(1.04 + heat * 0.1).toFixed(2)})`;
    x.blit(ctx, src, 0, 0, w, h);
    ctx.filter = 'none';
    ctx.restore();
    const spots = Math.round(90 * noise);
    for (let i = 0; i < spots; i++) {
      const px = x.hash(i * 3.7 + Math.floor(t * 24) * 0.13) * w;
      const py = x.hash(i * 7.9 + Math.floor(t * 24) * 0.31) * h;
      const r = Math.min(w, h) * (0.004 + x.hash(i * 2.3) * 0.02);
      ctx.save();
      ctx.globalAlpha = 0.16 + x.hash(i * 5.1) * 0.32;
      ctx.fillStyle = ['#ff2d00', '#00e5ff', '#ffe600', '#ff00c8', '#000000'][i % 5];
      ctx.fillRect(px, py, r * 2, r * (1 + x.hash(i) * 2));
      ctx.restore();
    }
    x.colorWash(ctx, w, h, { color: '#ff2a00', alpha: 0.1 + heat * 0.08, mode: 'overlay' });
    x.vignette(ctx, w, h, { strength: 0.26 + heat * 0.16 });
    x.scanlines(ctx, w, h, { alpha: 0.05 + heat * 0.04, gap: 3 });
  },
};
