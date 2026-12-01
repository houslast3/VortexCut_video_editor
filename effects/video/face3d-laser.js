export default {
  id: 'face3d-laser',
  name: 'Laser nos Olhos 3D',
  category: 'video',
  icon: '🔴',
  description: 'Feixes de laser ancorados nos olhos reais e apontando no eixo da cabeça (giro e inclinação), sem escapar quando ela vira.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 6 },
  audioFx: { preset: 'tinny', mix: 0.9 },
  params: [
    { key: 'length', label: 'Alcance', min: 0.2, max: 1.4, step: 0.01, default: 0.9 },
    { key: 'width', label: 'Espessura', min: 1, max: 24, step: 0.5, default: 8 },
    { key: 'color', label: 'Cor', type: 'color', default: '#ff1744' },
    { key: 'pulse', label: 'Pulsar', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const eyes = FX.eyeInfo(env, w, h);
    if (!eyes || !eyes.length) return;
    const hd = FX.head3d(env);
    const axis = FX.eyeAxis(eyes);
    const t = Number(env.localTime) || 0;
    const pulse = 1 + Math.sin(t * 9) * Number(p.pulse) * 0.25;
    const len = Math.max(20, Number(p.length) * w);
    const lw = Math.max(1, Number(p.width) * pulse);
    // Direção "para cima" do rosto: perpendicular à linha dos olhos (a rolagem
    // da cabeça entra sozinha) + inclinação pelo giro (yaw).
    const base = axis - Math.PI / 2 + (hd.yaw || 0) * 0.42;
    const dx = Math.cos(base);
    const dy = Math.sin(base);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const eye of eyes.slice(0, 2)) {
      const c = { x: eye.cx, y: eye.cy };
      const x2 = c.x + dx * len;
      const y2 = c.y + dy * len;
      const g = ctx.createLinearGradient(c.x, c.y, x2, y2);
      g.addColorStop(0, p.color || '#ff1744');
      g.addColorStop(0.6, 'rgba(255,60,60,0.65)');
      g.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = lw;
      ctx.shadowColor = p.color || '#ff1744';
      ctx.shadowBlur = lw * 3;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const rg = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, lw * 3);
      rg.addColorStop(0, 'rgba(255,255,255,.9)');
      rg.addColorStop(0.4, p.color || '#ff1744');
      rg.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(c.x, c.y, lw * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};
