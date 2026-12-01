export default {
  id: 'face3d-olhos-gigantes',
  name: 'Olhos Gigantes 3D',
  category: 'video',
  icon: '👁️',
  description: 'Infla os olhos reais com warp circular no centro exato de cada olho (landmarks do MediaPipe), sem esticar o rosto.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 10 },
  params: [
    { key: 'amount', label: 'Tamanho', min: 0.1, max: 1.6, step: 0.01, default: 0.9 },
    { key: 'radius', label: 'Área', min: 0.8, max: 2.4, step: 0.01, default: 1.45 },
    { key: 'feather', label: 'Suavidade', min: 0.2, max: 1, step: 0.01, default: 0.7 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const eyes = FX.eyeInfo(env, w, h);
    if (!eyes || !eyes.length) return;
    for (const e of eyes.slice(0, 2)) {
      // Warp CIRCULAR: raio igual nos dois eixos evita o "esticado".
      const r = Math.max(4, Math.max(e.w * 0.55, e.h * 1.1) * Number(p.radius));
      FX.warpEllipse(ctx, e.cx, e.cy, r, r, { k: 1 + Number(p.amount), soft: Number(p.feather) });
    }
  },
};
