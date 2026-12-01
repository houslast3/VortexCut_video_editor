export default {
  id: 'face3d-fala-ondas',
  name: 'Ondas da Fala (boca aberta)',
  category: 'video',
  icon: '🔊',
  description: 'Anéis de som saem da boca e crescem conforme ela abre. Ótimo para dar energia a falas e gritos.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 12 },
  defaultConditions: [{ type: 'mouthOpen', op: '>', value: 0.14, ramp: 0.28, hold: 0.1, not: false }],
  params: [
    { key: 'intensity', label: 'Intensidade', min: 0.2, max: 2, step: 0.01, default: 1 },
    { key: 'rings', label: 'Anéis', min: 2, max: 12, step: 1, default: 6 },
    { key: 'waveColor', label: 'Cor das ondas', type: 'color', default: '#22d3ee' },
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
    const rings = Math.max(1, Math.round(Number(p.rings)));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = p.waveColor || '#22d3ee';
    ctx.shadowColor = p.waveColor || '#22d3ee';
    ctx.shadowBlur = fs.w * 0.05;
    for (let i = 0; i < rings; i++) {
      const ph = (t * 0.9 + i / rings) % 1;
      const r = (0.06 + ph * 0.55) * fs.w * (0.6 + power * 0.7);
      ctx.globalAlpha = (1 - ph) * (0.25 + power * 0.6);
      ctx.lineWidth = Math.max(1.5, fs.w * 0.02 * (1 - ph) * Number(p.intensity));
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, r, r * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },
};
