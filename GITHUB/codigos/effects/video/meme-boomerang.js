const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-boomerang',
  name: 'Bumerangue',
  category: 'video',
  icon: '🪃',
  description: 'O quadro inteiro estica e volta como borracha, num vai-e-vem de desenho animado.',
  audioFx: { preset: 'warp', mix: 0.5 },
  params: [
    { key: 'amount', label: 'Elasticidade', min: 0, max: 1, step: 0.01, default: 0.22 },
    { key: 'speed', label: 'Velocidade', min: 0.5, max: 6, step: 0.1, default: 2.4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const amt = Math.max(0, n(p.amount, 0.22));
    const spd = Math.max(0.2, n(p.speed, 2.4));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const k = Math.sin(t * spd);
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(k * amt * 0.12);
    ctx.scale(1 + k * amt, 1 - k * amt * 0.55);
    try { ctx.drawImage(src, -w / 2, -h / 2, w, h); } catch (e) { /* quadro instável */ }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.2 });
  },
};
