export default {
  id: 'demo-title-card',
  name: 'Título de demonstração',
  category: 'text',
  params: [
    { key: 'title', label: 'Título', type: 'text', default: 'LIGHT IN MOTION' },
    { key: 'subtitle', label: 'Subtítulo', type: 'text', default: 'COLOR / RHYTHM / MOTION' },
    { key: 'color', label: 'Cor', type: 'color', default: '#ffffff' },
  ],
  text: {
    render(ctx, w, h, p, env) {
      const clamp = (value) => Math.max(0, Math.min(1, value));
      const enter = clamp(env.localTime / 0.45);
      const leave = clamp((env.duration - env.localTime) / 0.35);
      const alpha = Math.min(enter, leave);
      const eased = 1 - Math.pow(1 - enter, 3);
      const x = w * 0.09 + (1 - eased) * w * 0.06;
      const y = h * 0.74;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(4, 10, 22, 0.68)';
      ctx.fillRect(x - 24, y - h * 0.1, w * 0.72, h * 0.19);
      ctx.fillStyle = p.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 12;
      ctx.font = `700 ${Math.round(h * 0.075)}px sans-serif`;
      ctx.fillText(p.title, x, y);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = alpha * 0.78;
      ctx.font = `500 ${Math.round(h * 0.027)}px sans-serif`;
      ctx.fillText(p.subtitle, x, y + h * 0.065);
      ctx.restore();
    },
  },
};
