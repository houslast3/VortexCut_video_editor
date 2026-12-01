const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-squeeze',
  name: 'Aperta e Estica',
  category: 'video',
  icon: '🫧',
  description: 'A imagem vira borracha: achata, estica, quica e volta, com contorno elástico e um balanço que não combina com nada.',
  audioFx: { preset: 'warp', mix: 0.5, feedback: 0.25 },
  params: [
    { key: 'amount', label: 'Elasticidade', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'speed', label: 'Velocidade', min: 0.2, max: 4, step: 0.01, default: 1.1 },
    { key: 'color', label: 'Cor da borda', type: 'color', default: '#ff4d8d' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const amt = Math.max(0, n(p.amount, 1));
    const speed = Math.max(0.2, n(p.speed, 1.1));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const s = Math.sin(t * speed * Math.PI);
    const sx = 1 + s * 0.35 * amt;
    const sy = 1 - s * 0.3 * amt;
    const rot = Math.cos(t * speed * 0.7) * 0.05 * amt;
    ctx.save();
    ctx.fillStyle = '#0a0508';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2 + Math.sin(t * speed * 3) * h * 0.02 * amt);
    ctx.rotate(rot);
    ctx.scale(sx, sy);
    x.blit(ctx, src, -w / 2, -h / 2, w, h);
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.01);
    ctx.strokeStyle = p.color || '#ff4d8d';
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.stroke();
    ctx.restore();
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.008 * Math.abs(s) * amt, angle: t * 2 });
    x.vignette(ctx, w, h, { strength: 0.3 });
    x.scanlines(ctx, w, h, { alpha: 0.07, gap: 4 });
  },
};
