const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-spin',
  name: 'Gira Gira (Tontura)',
  category: 'video',
  icon: '🌀',
  description: 'O quadro inteiro começa a girar sem parar, com rastros fantasma e flash de cor. Dá tontura só de olhar.',
  audioFx: { preset: 'warp', mix: 0.7 },
  params: [
    { key: 'speed', label: 'Velocidade', min: -4, max: 4, step: 0.01, default: 1.6 },
    { key: 'trail', label: 'Rastros', min: 0, max: 6, step: 1, default: 3 },
    { key: 'zoom', label: 'Zoom', min: 1, max: 2.2, step: 0.01, default: 1.45 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const speed = n(p.speed, 1.6);
    const zoom = Math.max(1, n(p.zoom, 1.45));
    const trail = Math.max(0, Math.round(n(p.trail, 3)));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const cx = w / 2;
    const cy = h / 2;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    for (let i = trail; i >= 0; i--) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * speed - i * 0.07 * Math.sign(speed || 1));
      const z = zoom * (1 + i * 0.02);
      ctx.scale(z, z);
      ctx.globalAlpha = i === 0 ? 1 : 0.18;
      x.blit(ctx, src, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.restore();
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.008, angle: t * 3 });
    x.hueFlash(ctx, w, h, { time: t, alpha: 0.08, speed: 220 });
    x.vignette(ctx, w, h, { strength: 0.34 });
  },
};
