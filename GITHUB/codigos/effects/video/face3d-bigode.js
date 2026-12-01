export default {
  id: 'face3d-bigode',
  name: 'Bigode 3D',
  category: 'video',
  icon: '🥸',
  description: 'Bigode preso ao lábio superior real, com rotação e inclinação 3D da cabeça.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 6 },
  params: [
    { key: 'size', label: 'Tamanho', min: 0.5, max: 2, step: 0.01, default: 1 },
    { key: 'color', label: 'Cor', type: 'color', default: '#241a14' },
    { key: 'style', label: 'Estilo', type: 'select', options: [['classico', 'Clássico'], ['fino', 'Fino'], ['viking', 'Viking']], default: 'classico' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const mouth = FX.mouthOf(env);
    if (!mouth) return;
    const fs = FX.faceSize(env, w, h);
    FX.withHeadTransform(ctx, env, w, h, () => {
      const c = FX.facePoint(env, mouth.x, mouth.y, w, h);
      const mw = mouth.w * fs.w * 1.15 * Number(p.size);
      const mh = Math.max(2, mouth.h * fs.h * 0.5);
      ctx.save();
      ctx.fillStyle = p.color || '#241a14';
      ctx.translate(c.x, c.y - mh * 0.9);
      if (p.style === 'fino') {
        ctx.fillRect(-mw * 0.5, -mh * 0.15, mw, Math.max(2, mh * 0.28));
      } else if (p.style === 'viking') {
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(dir * mw * 0.4, -mh * 0.9, dir * mw * 0.62, -mh * 0.2);
          ctx.quadraticCurveTo(dir * mw * 0.3, mh * 0.15, 0, mh * 0.2);
          ctx.fill();
        }
      } else {
        ctx.beginPath();
        ctx.ellipse(-mw * 0.2, 0, mw * 0.32, mh * 0.42, -0.12, 0, Math.PI * 2);
        ctx.ellipse(mw * 0.2, 0, mw * 0.32, mh * 0.42, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  },
};
