export default {
  id: 'face3d-olho-vermelho',
  name: 'Olho Vermelho Gigante',
  category: 'video',
  icon: '👁️',
  description: 'Infla os olhos REAIS da pessoa e acende um vermelho demoníaco com pupila, veias e brilho pulsando. Usa o contorno do olho do MediaPipe, então acompanha o rosto.',
  tracking: { detector: 'face', mode: 'full', feather: 10 },
  audioFx: { preset: 'tremolo', mix: 1, rate: 2.2, depth: 0.6 },
  params: [
    { key: 'size', label: 'Tamanho', min: 0.5, max: 2.2, step: 0.01, default: 1.15 },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'veins', label: 'Veias', min: 0, max: 1, step: 0.01, default: 0.7 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const eyes = FX.eyeInfo(env, w, h);
    if (!eyes || !eyes.length) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const power = env.power == null ? 1 : Math.max(0, Math.min(1, env.power));
    const size = Math.max(0.4, Number(p.size) || 1);
    const glow = Math.max(0, Number(p.glow) || 0);
    const veins = Math.max(0, Math.min(1, Number(p.veins) || 0));
    const pulse = 1 + Math.sin(t * 4.2) * 0.06;

    for (const e of eyes.slice(0, 2)) {
      const r = Math.max(4, Math.max(e.w, e.h) * 0.78 * size * (0.6 + 0.4 * power));
      // olho maior de verdade (warp nos pixels)
      FX.warpEllipse(ctx, e.cx, e.cy, r * 1.15, r * 1.0, { k: 1 + 0.55 * size, soft: 0.75 });
      ctx.save();
      // esclera vermelha
      ctx.globalCompositeOperation = 'multiply';
      const sclera = ctx.createRadialGradient(e.cx, e.cy, r * 0.1, e.cx, e.cy, r * 1.05);
      sclera.addColorStop(0, 'rgba(255,120,120,0.95)');
      sclera.addColorStop(0.65, 'rgba(210,20,25,0.9)');
      sclera.addColorStop(1, 'rgba(120,0,0,0.2)');
      ctx.fillStyle = sclera;
      ctx.beginPath();
      ctx.ellipse(e.cx, e.cy, r * 1.05, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      // brilho/reflexo vermelho
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 + 0.3 * Math.min(1, glow);
      const iris = ctx.createRadialGradient(e.cx, e.cy, 0, e.cx, e.cy, r * 0.85);
      iris.addColorStop(0, 'rgba(255,240,210,0.95)');
      iris.addColorStop(0.28, 'rgba(255,60,40,0.9)');
      iris.addColorStop(1, 'rgba(150,0,0,0)');
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.arc(e.cx, e.cy, r * 0.85 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // pupila
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#070002';
      ctx.beginPath();
      ctx.ellipse(e.cx, e.cy + r * 0.02, r * 0.3 * pulse, r * 0.33 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      // veias
      if (veins > 0.01) {
        ctx.globalAlpha = 0.75 * veins;
        ctx.strokeStyle = 'rgba(255,40,40,0.9)';
        ctx.lineWidth = Math.max(1, r * 0.045);
        for (let i = 0; i < 7; i++) {
          const a = FX.seeded(env, i * 3.7) * Math.PI * 2;
          const ex = e.cx + Math.cos(a) * r * 1.0;
          const ey = e.cy + Math.sin(a) * r * 0.9;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.quadraticCurveTo(
            e.cx + Math.cos(a + 0.5) * r * 0.55,
            e.cy + Math.sin(a + 0.5) * r * 0.5,
            e.cx + Math.cos(a + 0.15) * r * 0.28,
            e.cy + Math.sin(a + 0.15) * r * 0.26,
          );
          ctx.stroke();
        }
      }
      // anel de fogo na borda do olho
      if (glow > 0.01) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, glow);
        ctx.strokeStyle = 'rgba(255,80,40,0.85)';
        ctx.lineWidth = Math.max(1, r * 0.07);
        ctx.shadowColor = 'rgba(255,40,20,0.9)';
        ctx.shadowBlur = r * 0.5 * glow;
        ctx.beginPath();
        ctx.ellipse(e.cx, e.cy, r * 1.08, r * 0.95, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  },
};
