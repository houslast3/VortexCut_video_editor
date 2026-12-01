export default {
  id: 'face3d-olhos-raio',
  name: 'Olhos de Raio (pisca)',
  category: 'video',
  icon: '⚡',
  description: 'Dispara raios dos olhos reais quando a pessoa pisca, no eixo da cabeça. A intensidade acompanha o fechamento.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 10 },
  defaultConditions: [{ type: 'blink', op: '>', value: 0.45, ramp: 0.25, hold: 0.18, not: false }],
  audioFx: { preset: 'tinny', mix: 0.9 },
  params: [
    { key: 'intensity', label: 'Intensidade', min: 0.2, max: 2.5, step: 0.01, default: 1 },
    { key: 'length', label: 'Alcance', min: 0.3, max: 3, step: 0.01, default: 1.4 },
    { key: 'beamColor', label: 'Cor do raio', type: 'color', default: '#7df9ff' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const eyes = FX.eyeInfo(env, w, h);
    if (!eyes || !eyes.length) return;
    const power = env.power == null ? 1 : Math.max(0, Math.min(1, env.power));
    if (power <= 0.01) return;
    const fs = FX.faceSize(env, w, h);
    const hd = FX.head3d(env);
    const axis = FX.eyeAxis(eyes);
    const base = axis - Math.PI / 2 + (hd.yaw || 0) * 0.42;
    const dx = Math.cos(base);
    const dy = Math.sin(base);
    const t = Number(env.localTime) || 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const eye of eyes.slice(0, 2)) {
      const c = { x: eye.cx, y: eye.cy };
      const reach = fs.w * Number(p.length) * (0.5 + power);
      const flick = 0.75 + Math.sin(t * 34 + eye.cx * 0.02) * 0.25;
      const x2 = c.x + dx * reach;
      const y2 = c.y + dy * reach;
      const g = ctx.createLinearGradient(c.x, c.y, x2, y2);
      g.addColorStop(0, 'rgba(255,255,255,.95)');
      g.addColorStop(0.35, p.beamColor || '#7df9ff');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = g;
      ctx.shadowColor = p.beamColor || '#7df9ff';
      ctx.shadowBlur = fs.w * 0.06 * Number(p.intensity);
      ctx.lineWidth = Math.max(2, fs.w * 0.045 * Number(p.intensity) * power * flick);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const g2 = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, fs.w * 0.09);
      g2.addColorStop(0, 'rgba(255,255,255,1)');
      g2.addColorStop(0.5, p.beamColor || '#7df9ff');
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, fs.w * 0.09 * power, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};
