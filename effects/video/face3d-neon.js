export default {
  id: 'face3d-neon',
  name: 'Contorno Neon 3D',
  category: 'video',
  icon: '💠',
  description: 'Desenha o contorno exato do rosto, olhos e boca (landmarks do MediaPipe) com brilho neon que acompanha a cabeça.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 4 },
  params: [
    { key: 'color', label: 'Cor', type: 'color', default: '#22d3ee' },
    { key: 'glow', label: 'Brilho', min: 0, max: 3, step: 0.01, default: 1.4 },
    { key: 'width', label: 'Espessura', min: 1, max: 14, step: 0.5, default: 4 },
    { key: 'eyes', label: 'Olhos e boca', min: 0, max: 1, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const f = FX.features(env);
    if (!f) return;
    const fs = FX.faceSize(env, w, h);
    const t = Number(env.localTime) || 0;
    const pulse = 1 + Math.sin(t * 4) * 0.12;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = p.color || '#22d3ee';
    ctx.shadowColor = p.color || '#22d3ee';
    ctx.shadowBlur = Number(p.glow) * fs.w * 0.06 * pulse;
    ctx.lineWidth = Math.max(1, Number(p.width));
    if (FX.ovalPath(ctx, env, w, h)) ctx.stroke();
    if (Number(p.eyes) > 0.01) {
      const loops = (f.parts.eyes || []).concat(f.parts.mouth ? [f.parts.mouth] : []);
      for (const loop of loops) {
        if (FX.loopPath(ctx, loop, env, w, h)) ctx.stroke();
      }
    }
    ctx.restore();
  },
};
