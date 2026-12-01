const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-flip',
  name: 'Espelho Bagunçado',
  category: 'video',
  icon: '🔁',
  description: 'O quadro vira de cabeça para baixo e espelhado, com uma emenda torta no meio e glitches de cor. Nada mais faz sentido.',
  audioFx: { preset: 'echo', mix: 0.35, time: 0.16, feedback: 0.3 },
  params: [
    { key: 'flipX', label: 'Espelhar', min: 0, max: 1, step: 1, default: 1 },
    { key: 'flipY', label: 'Inverter', min: 0, max: 1, step: 1, default: 1 },
    { key: 'seam', label: 'Emenda', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const fx = n(p.flipX, 1) ? -1 : 1;
    const fy = n(p.flipY, 1) ? -1 : 1;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.scale(fx, fy);
    ctx.translate(-w / 2, -h / 2);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.restore();
    const seam = n(p.seam, 0.5) * w;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#000';
    ctx.fillRect(seam - w * 0.004, 0, w * 0.008, h);
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#9df';
    ctx.fillRect(seam + w * 0.006 + Math.sin(t * 4) * w * 0.01, 0, w * 0.01, h);
    ctx.restore();
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.01, angle: t * 2.4, alpha: 0.28 });
    x.glitch(ctx, w, h, src, { amount: 0.5, time: t, seed: 9, slices: 4, alpha: 0.35 });
    x.scanlines(ctx, w, h, { alpha: 0.1, gap: 4 });
  },
};
