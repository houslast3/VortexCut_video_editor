export default {
  id: 'face3d-cabecao',
  name: 'Cabeção 3D',
  category: 'video',
  icon: '🗿',
  description: 'Aumenta a cabeça inteira com warp radial suave e leve perspectiva conforme a cabeça gira (pose 3D).',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 14 },
  audioFx: { preset: 'drive', mix: 0.4 },
  params: [
    { key: 'amount', label: 'Tamanho', min: 0.05, max: 1.2, step: 0.01, default: 0.45 },
    { key: 'vertical', label: 'Altura', min: 0.5, max: 2, step: 0.01, default: 1.05 },
    { key: 'feather', label: 'Suavidade', min: 0.2, max: 1, step: 0.01, default: 0.85 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const fs = FX.faceSize(env, w, h);
    const hd = FX.head3d(env);
    const r = FX.rectOf(env);
    const cx = (r.x + r.w / 2) * w + hd.yaw * fs.w * 0.06;
    const cy = (r.y + r.h * 0.52) * h + hd.pitch * fs.h * 0.05;
    const rx = fs.w * 0.62;
    const ry = fs.h * 0.68 * Number(p.vertical);
    FX.warpEllipse(ctx, cx, cy, rx, ry, { k: 1 + Number(p.amount), soft: Number(p.feather) });
  },
};
