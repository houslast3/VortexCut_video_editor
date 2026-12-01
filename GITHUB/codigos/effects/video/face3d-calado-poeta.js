export default {
  id: 'face3d-calado-poeta',
  name: 'Calado é um Poeta',
  category: 'video',
  icon: '🎭',
  description: 'Quando a boca está FECHADA, a pessoa vira poeta: boina, pena, sépia e vinheta. "Quem cala consente... é poeta."',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 10 },
  params: [
    { key: 'size', label: 'Tamanho', min: 0.4, max: 2, step: 0.01, default: 1 },
    { key: 'sepia', label: 'Sépia', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const m = env.metrics || {};
    const open = Math.max(0, Math.min(1, Number(m.mouthOpen) || 0));
    const closed = 1 - open;
    if (closed < 0.2) return;
    const size = Math.max(0.3, Number(p.size) || 1);
    const sepia = Math.max(0, Math.min(1, Number(p.sepia) || 0));
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    const cx = (r.x + r.w / 2) * w;
    const topY = (r.y + r.h * 0.02) * h;

    // sépia leve no rosto
    if (sepia > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'color';
      ctx.globalAlpha = sepia * 0.35 * closed;
      ctx.fillStyle = '#b89a6a';
      FX.ovalPath(ctx, env, w, h);
      ctx.fill();
      ctx.restore();
    }

    FX.withHeadTransform(ctx, env, w, h, ({ cx: c }) => {
      const originX = c;
      const beretW = fs.w * 0.6 * size;
      const beretH = Math.min(fs.h * 0.22 * size, h * 0.14);
      const originY = topY;
      // boina
      ctx.save();
      ctx.globalAlpha = 0.95 * closed;
      const grd = ctx.createRadialGradient(originX, originY - beretH * 0.3, 0, originX, originY, beretW * 0.7);
      grd.addColorStop(0, '#2a2a2a');
      grd.addColorStop(1, '#0a0a0a');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(originX, originY - beretH * 0.4, beretW * 0.62, beretH * 0.85, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // aba
      ctx.beginPath();
      ctx.ellipse(originX + beretW * 0.1, originY - beretH * 0.1, beretW * 0.72, beretH * 0.35, -0.15, 0, Math.PI * 2);
      ctx.fill();
      // pena
      ctx.strokeStyle = '#e8d9a0';
      ctx.lineWidth = Math.max(1, fs.w * 0.015);
      ctx.beginPath();
      ctx.moveTo(originX + beretW * 0.35, originY - beretH * 0.6);
      const feather = Math.min(fs.h * 0.55 * size, Math.max(12, originY - 12));
      ctx.quadraticCurveTo(originX + beretW * 0.6, originY - beretH * 0.9 - feather * 0.4, originX + beretW * 0.5, originY - beretH * 0.9 - feather);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const fx = originX + beretW * (0.4 + i * 0.04);
        const fy = originY - beretH * 0.9 - feather * (0.15 + i * 0.13);
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + (i % 2 === 0 ? 6 : -6), fy + 4);
        ctx.stroke();
      }
      ctx.restore();
    });
  },
};
