export default {
  id: 'face3d-balao-cabeca',
  name: 'Cabeça Balão (até explodir)',
  category: 'video',
  icon: '🎈',
  description: 'A cabeça da pessoa enche como um balão: cresce, estica e EXPLODE em confete e ar. Exagerado e cômico.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 12 },
  audioFx: { preset: 'tinny', mix: 0.85 },
  params: [
    { key: 'inflate', label: 'Inflar', min: 0.3, max: 2, step: 0.01, default: 1.2 },
    { key: 'boomAt', label: 'Explode em (% do clipe)', min: 0.3, max: 0.95, step: 0.01, default: 0.7 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = Math.max(0, Math.min(1, Number(env.progress) || 0));
    const inflate = Math.max(0.2, Number(p.inflate) || 1.2);
    const boomAt = Math.max(0.1, Math.min(0.98, Number(p.boomAt) || 0.7));
    const grow = Math.min(1, prog / boomAt);
    const boom = Math.max(0, Math.min(1, (prog - boomAt) / 0.2));
    const k = 1 + inflate * grow * grow;
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    const cx = (r.x + r.w / 2) * w;
    const cy = (r.y + r.h * 0.5) * h;
    const rx = fs.w * 0.55;
    const ry = fs.h * 0.62;

    if (boom < 1) {
      FX.warpEllipse(ctx, cx, cy, rx, ry, { k, soft: 0.8 });
    }

    // contorno do balão
    ctx.save();
    ctx.strokeStyle = 'rgba(255,180,160,0.6)';
    ctx.lineWidth = Math.max(1, fs.w * 0.02);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * k * 1.05, ry * k * 1.05, 0, 0, Math.PI * 2);
    ctx.stroke();
    // brilho do balão (antes herdava o strokeStyle e virava uma bolha PRETA)
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx - rx * k * 0.3, cy - ry * k * 0.3, Math.max(2, rx * k * 0.14), Math.max(1.5, ry * k * 0.09), -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // brilho de esticamento
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.25 * grow * (1 - boom);
    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry) * k);
    grd.addColorStop(0, 'rgba(255,220,200,0.8)');
    grd.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * k * 1.1, ry * k * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // explosão
    if (boom > 0.001) {
      ctx.save();
      const ex = cx;
      const ey = cy;
      // flash
      if (boom < 0.5) {
        ctx.globalCompositeOperation = 'lighter';
        const f = ctx.createRadialGradient(ex, ey, 0, ex, ey, fs.w * 1.2 * (0.4 + boom));
        f.addColorStop(0, `rgba(255,250,220,${0.9 * (1 - boom / 0.5)})`);
        f.addColorStop(1, 'rgba(255,80,0,0)');
        ctx.fillStyle = f;
        ctx.beginPath();
        ctx.arc(ex, ey, fs.w * 1.2 * (0.4 + boom), 0, Math.PI * 2);
        ctx.fill();
      }
      // confete
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 70; i++) {
        const a = FX.seeded(env, i * 2.7) * Math.PI * 2;
        const sp = fs.w * (0.3 + FX.seeded(env, i * 4.3) * 1.1);
        const x = ex + Math.cos(a) * sp * boom;
        const y = ey + Math.sin(a) * sp * boom * 0.85 + fs.h * 0.6 * boom * boom;
        const sz = Math.max(1.5, fs.w * 0.025);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a + boom * 8);
        ctx.globalAlpha = Math.max(0, 1 - boom * 0.9);
        ctx.fillStyle = i % 5 === 0 ? '#ffffff' : (i % 5 === 1 ? '#ff4d6d' : (i % 5 === 2 ? '#ffd166' : (i % 5 === 3 ? '#4cc9f0' : '#a0e7e5')));
        ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
        ctx.restore();
      }
      ctx.restore();
    }
  },
};
