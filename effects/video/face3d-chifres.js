export default {
  id: 'face3d-chifres',
  name: 'Chifres 3D',
  category: 'video',
  icon: '😈',
  description: 'Chifres presos ao topo real da cabeça, com rotação, inclinação e paralaxe 3D (acompanham o rosto).',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 6 },
  params: [
    { key: 'size', label: 'Tamanho', min: 0.5, max: 2, step: 0.01, default: 1 },
    { key: 'color', label: 'Cor', type: 'color', default: '#c1121f' },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    FX.withHeadTransform(ctx, env, w, h, () => {
      const cx = (r.x + r.w / 2) * w;
      const top = (r.y - 0.01) * h;
      const s = Number(p.size) * fs.w * 0.34;
      ctx.save();
      ctx.fillStyle = p.color || '#c1121f';
      ctx.shadowColor = p.color || '#c1121f';
      ctx.shadowBlur = Math.max(0, Number(p.glow)) * fs.w * 0.08;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * fs.w * 0.2, top);
        ctx.quadraticCurveTo(cx + dir * fs.w * 0.36, top - s * 0.7, cx + dir * fs.w * 0.19, top - s * 1.05);
        ctx.quadraticCurveTo(cx + dir * fs.w * 0.22, top - s * 0.45, cx + dir * fs.w * 0.09, top);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    });
  },
};
