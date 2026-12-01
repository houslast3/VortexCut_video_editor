export default {
  id: 'vintage-8mm',
  name: 'Vintage 8mm',
  category: 'lut',
  icon: '🎞️',
  description: 'Filme antigo quente, com granulação, vinheta e leve instabilidade.',
  params: [
    { key: 'strength', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.85 },
    { key: 'grain', label: 'Granulação', min: 0, max: 1, step: 0.01, default: 0.35 },
    { key: 'flicker', label: 'Flicker', min: 0, max: 1, step: 0.01, default: 0.3 },
  ],
  filter(p, env) {
    const s = Number(p.strength);
    const flick = 1 + Math.sin((env.time || 0) * 31) * 0.025 * Number(p.flicker);
    return `sepia(${0.55 * s}) saturate(${1 - 0.18 * s}) contrast(${1 + 0.1 * s}) brightness(${flick})`;
  },
  draw(ctx, w, h, p, env) {
    const s = Number(p.strength);
    const g = Number(p.grain);
    if (g > 0.001) {
      ctx.save();
      ctx.globalAlpha = g * 0.16 * s;
      for (let i = 0; i < 900; i++) {
        const x = env.rand(i * 1.7) * w;
        const y = env.rand(i * 2.9 + 3) * h;
        ctx.fillStyle = env.rand(i * 5.3) > 0.5 ? '#fff' : '#000';
        ctx.fillRect(x, y, 1.5, 1.5);
      }
      ctx.restore();
    }
    ctx.save();
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${0.55 * s})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
