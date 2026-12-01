export default {
  id: 'face3d-cartoon',
  name: 'Cartoon 3D',
  category: 'video',
  icon: '🎨',
  description: 'Combina olhos e boca maiores com cabeça levemente inflada e paralaxe 3D — o clássico visual de filtro do TikTok.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 10 },
  params: [
    { key: 'amount', label: 'Exagero', min: 0.2, max: 1.6, step: 0.01, default: 0.7 },
    { key: 'head', label: 'Cabeça', min: 0, max: 0.8, step: 0.01, default: 0.25 },
    { key: 'feather', label: 'Suavidade', min: 0.2, max: 1, step: 0.01, default: 0.75 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const fs = FX.faceSize(env, w, h);
    const hd = FX.head3d(env);
    const r = FX.rectOf(env);
    const amt = Number(p.amount);
    if (Number(p.head) > 0.01) {
      FX.warpEllipse(ctx, (r.x + r.w / 2) * w, (r.y + r.h * 0.52) * h, fs.w * 0.6, fs.h * 0.66, {
        k: 1 + Number(p.head), soft: Number(p.feather),
      });
    }
    const eyes = FX.eyesOf(env) || [];
    for (const e of eyes) {
      const c = FX.facePoint(env, e.x, e.y, w, h);
      FX.warpEllipse(ctx, c.x + hd.yaw * fs.w * 0.03, c.y, Math.max(3, e.rx * fs.w * 1.3), Math.max(3, e.ry * fs.h * 1.3), {
        k: 1 + amt * 1.3, soft: Number(p.feather),
      });
    }
    const mouth = FX.mouthOf(env);
    if (mouth) {
      const c = FX.facePoint(env, mouth.x, mouth.y, w, h);
      FX.warpEllipse(ctx, c.x, c.y, Math.max(4, mouth.w * fs.w * 0.8), Math.max(3, mouth.h * fs.h * 1.5), {
        k: 1 + amt * 1.1, soft: Number(p.feather),
      });
    }
  },
};
