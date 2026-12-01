export default {
  id: 'demo-radial-glow',
  name: 'Brilho radial pulsante',
  category: 'video',
  icon: '✦',
  description: 'Sobrepõe um brilho colorido que pulsa com o tempo.',
  params: [
    { key: 'color', label: 'Cor', type: 'color', default: '#49e6d2' },
    { key: 'intensity', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.42 },
    { key: 'speed', label: 'Velocidade', min: 0.1, max: 3, step: 0.1, default: 0.8 },
  ],
  draw(ctx, w, h, p, env) {
    const pulse = 0.72 + 0.28 * Math.sin(env.localTime * p.speed * Math.PI * 2);
    const radius = Math.max(w, h) * 0.62;
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, radius);
    gradient.addColorStop(0, p.color);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = p.intensity * pulse;
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
