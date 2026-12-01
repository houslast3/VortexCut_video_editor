export default {
  id: 'noir',
  name: 'Noir P&B',
  category: 'lut',
  icon: '🕵️',
  description: 'Preto e branco dramático com contraste alto e vinheta.',
  params: [
    { key: 'contrast', label: 'Contraste', min: 1, max: 2.2, step: 0.01, default: 1.45 },
    { key: 'grain', label: 'Granulação', min: 0, max: 1, step: 0.01, default: 0.18 },
    { key: 'vignette', label: 'Vinheta', min: 0, max: 1, step: 0.01, default: 0.55 },
  ],
  filter(p) {
    return `grayscale(1) contrast(${p.contrast}) brightness(.98)`;
  },
  draw(ctx, w, h, p, env) {
    const v = Number(p.vignette);
    if (v > 0) {
      ctx.save();
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${v})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    const g = Number(p.grain);
    if (g > 0.001) {
      ctx.save();
      ctx.globalAlpha = g * 0.2;
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = env.rand(i * 3.3) > 0.5 ? '#fff' : '#000';
        ctx.fillRect(env.rand(i * 1.1) * w, env.rand(i * 7.7) * h, 1.5, 1.5);
      }
      ctx.restore();
    }
  },
};
