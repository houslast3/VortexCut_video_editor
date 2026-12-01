export default {
  id: 'face3d-puppet',
  name: 'Bochechas 3D',
  category: 'video',
  icon: '😆',
  description: 'Infla as bochechas e estica a mandíbula conforme o sorriso e a abertura da boca — o rosto reage de verdade.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 10 },
  params: [
    { key: 'amount', label: 'Inflar', min: 0.05, max: 1.2, step: 0.01, default: 0.45 },
    { key: 'jaw', label: 'Esticar mandíbula', min: 0, max: 0.8, step: 0.01, default: 0.3 },
    { key: 'feather', label: 'Suavidade', min: 0.2, max: 1, step: 0.01, default: 0.75 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    const m = env.metrics || {};
    const smile = Math.max(0, Number(m.smile) || 0);
    const open = Math.max(0, Number(m.mouthOpen) || 0);
    const amt = Number(p.amount) * (0.5 + smile);
    for (const dir of [-1, 1]) {
      const c = FX.facePoint(env, 0.5 + dir * 0.28, 0.62, w, h);
      FX.warpEllipse(ctx, c.x, c.y, fs.w * 0.16, fs.h * 0.13, { k: 1 + amt, soft: Number(p.feather) });
    }
    if (Number(p.jaw) > 0.01 && open > 0.02) {
      const c = FX.facePoint(env, 0.5, 0.78, w, h);
      FX.warpEllipse(ctx, c.x, c.y, fs.w * 0.3, fs.h * 0.2, {
        k: 1 + Number(p.jaw) * open, soft: Number(p.feather),
      });
    }
    void r;
  },
};
