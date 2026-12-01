export default {
  id: 'face3d-beleza',
  name: 'Pele Suave 3D',
  category: 'video',
  icon: '✨',
  description: 'Suaviza a pele apenas dentro do rosto real (sem borrar olhos, boca e cabelo), com brilho suave — visual de beleza do TikTok.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 8 },
  params: [
    { key: 'soften', label: 'Suavização', min: 0.5, max: 12, step: 0.1, default: 4 },
    { key: 'glow', label: 'Brilho', min: 0, max: 1, step: 0.01, default: 0.18 },
    { key: 'warmth', label: 'Calor', min: 0, max: 1, step: 0.01, default: 0.2 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const f = FX.features(env);
    if (!f) return;
    const canvas = ctx.canvas;
    ctx.save();
    if (FX.ovalPath(ctx, env, w, h)) {
      ctx.clip();
      const blur = Math.max(0.5, Number(p.soften));
      ctx.filter = `blur(${blur}px) saturate(1.05)`;
      try { ctx.drawImage(canvas, 0, 0); } catch (e) { /* quadro instável */ }
      ctx.filter = 'none';
      if (Number(p.glow) > 0.01) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle = `rgba(255,235,215,${0.35 * Number(p.glow)})`;
        ctx.fillRect(0, 0, w, h);
      }
      if (Number(p.warmth) > 0.01) {
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = `rgba(255,170,120,${0.18 * Number(p.warmth)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
  },
};
