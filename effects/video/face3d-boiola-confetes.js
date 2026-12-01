export default {
  id: 'face3d-boiola-confetes',
  name: 'Boiola com Confetes',
  category: 'video',
  icon: '🌈',
  description: 'Arco-íris, confete e brilho exagerado no rosto. Festa gay com som de sparkle.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 10 },
  params: [
    { key: 'rainbow', label: 'Arco-íris', min: 0, max: 1, step: 0.01, default: 0.8 },
    { key: 'confetti', label: 'Confete', min: 0, max: 2, step: 0.01, default: 1.4 },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const rainbow = Math.max(0, Math.min(1, Number(p.rainbow) || 0));
    const confetti = Math.max(0, Number(p.confetti) || 0);
    const glow = Math.max(0, Number(p.glow) || 0);
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    const cx = (r.x + r.w / 2) * w;
    const cy = (r.y + r.h * 0.5) * h;

    // arco-íris ao redor do rosto
    if (rainbow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const colors = ['#ff4d6d', '#ff9f1c', '#ffd166', '#06d6a0', '#4cc9f0', '#a0e7e5', '#b388ff'];
      const R = Math.max(fs.w, fs.h) * 1.05;
      for (let i = 0; i < colors.length; i++) {
        ctx.globalAlpha = 0.35 * rainbow;
        ctx.strokeStyle = colors[i];
        ctx.lineWidth = Math.max(2, fs.w * 0.04);
        ctx.beginPath();
        ctx.arc(cx, cy, R + i * fs.w * 0.04, Math.PI * 1.1 + t * 0.2, Math.PI * 1.9 + t * 0.2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // brilho
    if (glow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(fs.w, fs.h) * 0.85);
      grd.addColorStop(0, `rgba(255,220,240,${0.4 * glow})`);
      grd.addColorStop(1, 'rgba(180,120,255,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(cx, cy, fs.w * 0.75, fs.h * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // confete
    if (confetti > 0.01) {
      ctx.save();
      const n = Math.round(60 * confetti);
      for (let i = 0; i < n; i++) {
        const a = FX.seeded(env, i * 2.7) * Math.PI * 2;
        const sp = Math.min(w, h) * (0.2 + FX.seeded(env, i * 4.3) * 0.7);
        const x = cx + Math.cos(a + t * 0.9) * sp;
        const y = cy + Math.sin(a + t * 0.9) * sp + Math.sin(t * 2 + i) * 8;
        const sz = Math.max(1.5, Math.min(w, h) * 0.012);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * 3 + i);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = `hsl(${(i * 47) % 360}, 95%, 65%)`;
        ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
        ctx.restore();
      }
      ctx.restore();
    }
  },
};
