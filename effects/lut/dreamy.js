export default {
  id: 'dreamy',
  name: 'Dreamy Soft',
  category: 'lut',
  icon: '☁️',
  description: 'Suave, claro e levemente rosado, com brilho nas altas luzes.',
  params: [
    { key: 'strength', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.75 },
    { key: 'brightness', label: 'Brilho', min: 0.9, max: 1.35, step: 0.01, default: 1.08 },
    { key: 'blur', label: 'Suavidade', min: 0, max: 4, step: 0.1, default: 0.6 },
  ],
  filter(p) {
    const s = Number(p.strength);
    return `brightness(${1 + (Number(p.brightness) - 1) * s}) contrast(${1 - 0.08 * s}) saturate(${1 - 0.1 * s}) sepia(${0.12 * s}) blur(${Number(p.blur) * s}px)`;
  },
  draw(ctx, w, h, p) {
    const s = Number(p.strength);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createRadialGradient(w * 0.3, h * 0.2, 0, w * 0.5, h * 0.5, Math.max(w, h));
    grad.addColorStop(0, `rgba(255,210,230,${0.12 * s})`);
    grad.addColorStop(1, 'rgba(120,80,200,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
