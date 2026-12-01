const COLORS = {
  verde: '#3ddc84',
  roxo: '#a855f7',
  azul: '#38bdf8',
  rosa: '#ff5ea8',
  laranja: '#ff8a1f',
  cinza: '#9aa6b2',
};

export default {
  id: 'face3d-pele-alien',
  name: 'Pele Alien (cor da pele)',
  category: 'video',
  icon: '👽',
  description: 'Troca a cor da PELE da pessoa (verde, roxo, azul, rosa, laranja...) mantendo olhos e boca intactos, com brilho na borda e veias coloridas. Acompanha o rosto.',
  tracking: { detector: 'face', mode: 'full', feather: 12 },
  audioFx: { preset: 'underwater', mix: 0.9 },
  params: [
    { key: 'skinColor', label: 'Cor da pele', type: 'select', default: 'verde', options: [
      { value: 'verde', label: 'Verde alien' },
      { value: 'roxo', label: 'Roxo' },
      { value: 'azul', label: 'Azul' },
      { value: 'rosa', label: 'Rosa' },
      { value: 'laranja', label: 'Laranja' },
      { value: 'cinza', label: 'Cinza zumbi' },
    ] },
    { key: 'intensity', label: 'Intensidade', min: 0.1, max: 1, step: 0.01, default: 0.8 },
    { key: 'glow', label: 'Borda brilhante', min: 0, max: 2, step: 0.01, default: 0.7 },
    { key: 'veins', label: 'Veias', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const features = FX.features(env);
    if (!features) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const color = COLORS[p.skinColor] || COLORS.verde;
    const intensity = Math.max(0, Math.min(1, Number(p.intensity) || 0.8));
    const r = FX.rectOf(env);
    const fs = FX.faceSize(env, w, h);

    // 1) pinta só a pele (buraco nos olhos e na boca)
    ctx.save();
    if (FX.faceMaskPath(ctx, env, w, h, { pad: 0.02, holes: 'both', holePad: 1.12 })) {
      ctx.clip('evenodd');
      ctx.globalCompositeOperation = 'color';
      ctx.globalAlpha = intensity * 0.95;
      ctx.fillStyle = color;
      ctx.fillRect((r.x - 0.05) * w, (r.y - 0.05) * h, (r.w + 0.1) * w, (r.h + 0.1) * h);
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = intensity * 0.35;
      ctx.fillRect((r.x - 0.05) * w, (r.y - 0.05) * h, (r.w + 0.1) * w, (r.h + 0.1) * h);
    }
    ctx.restore();

    // 2) veias coloridas na pele
    const veins = Math.max(0, Math.min(1, Number(p.veins) || 0));
    if (veins > 0.01) {
      ctx.save();
      if (FX.faceMaskPath(ctx, env, w, h, { pad: 0.0, holes: 'both', holePad: 1.2 })) {
        ctx.clip('evenodd');
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35 * veins;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, fs.w * 0.012);
        for (let i = 0; i < 9; i++) {
          const sx = (r.x + FX.seeded(env, i * 3.1) * r.w) * w;
          const sy = (r.y + FX.seeded(env, i * 5.7) * r.h) * h;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          let cx = sx;
          let cy = sy;
          for (let s = 0; s < 3; s++) {
            cx += (FX.seeded(env, i * 7.3 + s) - 0.5) * fs.w * 0.35;
            cy += (FX.seeded(env, i * 9.1 + s) - 0.4) * fs.h * 0.3;
            ctx.quadraticCurveTo(cx + Math.sin(t + i) * fs.w * 0.04, cy, cx, cy);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3) contorno brilhante
    const glow = Math.max(0, Number(p.glow) || 0);
    if (glow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, glow);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, fs.w * 0.02);
      ctx.shadowColor = color;
      ctx.shadowBlur = fs.w * 0.16 * glow;
      if (FX.ovalPath(ctx, env, w, h)) ctx.stroke();
      ctx.restore();
    }
  },
};
