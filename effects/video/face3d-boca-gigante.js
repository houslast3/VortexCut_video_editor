export default {
  id: 'face3d-boca-gigante',
  name: 'Boca Gigante 3D',
  category: 'video',
  icon: '👄',
  description: 'Aumenta a boca real (lábios do MediaPipe) com warp circular no centro da boca, acompanhando abertura e sorriso.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 8 },
  params: [
    { key: 'amount', label: 'Tamanho', min: 0.1, max: 1.8, step: 0.01, default: 1 },
    { key: 'width', label: 'Largura', min: 0.6, max: 2.4, step: 0.01, default: 1.2 },
    { key: 'feather', label: 'Suavidade', min: 0.2, max: 1, step: 0.01, default: 0.65 },
    { key: 'react', label: 'Reagir à boca aberta', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const mouth = FX.mouthInfo(env, w, h);
    if (!mouth) return;
    const m = env.metrics || {};
    const react = 1 + (Number(m.mouthOpen) || 0) * Number(p.react);
    // Raio circular em torno do lábio real: cresce sem achatar a boca.
    const r = Math.max(4, (mouth.w * 0.52) * Number(p.width) * react);
    FX.warpEllipse(ctx, mouth.cx, mouth.cy, r, r, { k: 1 + Number(p.amount), soft: Number(p.feather) });
  },
};
