export default {
  id: 'face3d-liquify',
  name: 'Liquify Facial 3D',
  category: 'video',
  icon: '🌀',
  description: 'Distorce o rosto com redemoinho e sucção suaves, seguindo o centro real do rosto — sem círculo visível.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 12 },
  params: [
    { key: 'strength', label: 'Força', min: 0.1, max: 2.5, step: 0.01, default: 0.8 },
    { key: 'radius', label: 'Raio', min: 0.4, max: 1.6, step: 0.01, default: 0.85 },
    { key: 'speed', label: 'Velocidade', min: -3, max: 3, step: 0.05, default: 0.9 },
    { key: 'pinch', label: 'Sugar/Achatar', min: -0.8, max: 0.8, step: 0.01, default: 0.18 },
    { key: 'feather', label: 'Suavidade', min: 0.3, max: 1, step: 0.01, default: 0.8 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    const cx = (r.x + r.w / 2) * w;
    const cy = (r.y + r.h / 2) * h;
    const R = Math.max(fs.w, fs.h) * Number(p.radius) * 0.8;
    FX.warpSwirl(ctx, cx, cy, R, {
      strength: Number(p.strength),
      pinch: Number(p.pinch),
      spin: (Number(env.localTime) || 0) * Number(p.speed) * 1.6,
      soft: Number(p.feather),
    });
  },
};
