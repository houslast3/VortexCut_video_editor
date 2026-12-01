export default {
  id: 'face3d-sorriso-brilho',
  name: 'Brilho do Sorriso',
  category: 'video',
  icon: '✨',
  description: 'Só aparece quando a pessoa sorri: brilhos e estrelas nascem nos cantos da boca e nas bochechas, mais fortes quanto maior o sorriso.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 14 },
  defaultConditions: [{ type: 'smile', op: '>', value: 0.18, ramp: 0.25, hold: 0.15, not: false }],
  params: [
    { key: 'intensity', label: 'Intensidade', min: 0.2, max: 2, step: 0.01, default: 1 },
    { key: 'count', label: 'Quantidade', min: 6, max: 60, step: 1, default: 22 },
    { key: 'starColor', label: 'Cor das estrelas', type: 'color', default: '#ffe066' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const mouth = FX.mouthOf(env);
    if (!mouth) return;
    const power = env.power == null ? 1 : Math.max(0, Math.min(1, env.power));
    if (power <= 0.01) return;
    const fs = FX.faceSize(env, w, h);
    const c = FX.facePoint(env, mouth.x, mouth.y, w, h);
    const t = Number(env.localTime) || 0;
    const n = Math.round(Number(p.count) * (0.35 + power * 0.9));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const ph = (t * (0.7 + (i % 5) * 0.08) + i / n) % 1;
      const side = FX.seeded(env, i * 5.7) > 0.5 ? 1 : -1;
      const x = c.x + side * fs.w * (0.18 + FX.seeded(env, i * 2.1) * 0.35) * (0.5 + ph);
      const y = c.y - fs.h * 0.05 - ph * fs.h * 0.45;
      const size = (1 - ph) * fs.w * 0.035 * Number(p.intensity) * (0.5 + power);
      if (size < 0.6) continue;
      ctx.globalAlpha = (1 - ph) * (0.35 + power * 0.65);
      ctx.fillStyle = p.starColor || '#ffe066';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const r = k % 2 ? size : size * 0.42;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },
};
