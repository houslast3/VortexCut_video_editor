export default {
  id: 'face3d-sexy',
  name: 'Sexy (brilho + sparkle)',
  category: 'video',
  icon: '💋',
  description: 'Efeito sexy exagerado: brilho rosado, sparkle, pele iluminada e bokeh de corações. Com som de brilho.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 12 },
  audioFx: { preset: 'flanger', mix: 0.4 },
  params: [
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 1.2 },
    { key: 'pink', label: 'Rosa', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'sparkle', label: 'Sparkle', min: 0, max: 2, step: 0.01, default: 1.2 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const glow = Math.max(0, Number(p.glow) || 0);
    const pink = clamp01(Number(p.pink) || 0);
    const sparkle = Math.max(0, Number(p.sparkle) || 0);
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    const cx = (r.x + r.w / 2) * w;
    const cy = (r.y + r.h * 0.5) * h;

    // tinta rosa na pele
    if (pink > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'color';
      ctx.globalAlpha = pink * 0.35;
      ctx.fillStyle = '#ff7eb6';
      FX.ovalPath(ctx, env, w, h);
      ctx.fill();
      ctx.restore();
    }
    // brilho
    if (glow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createRadialGradient(cx, cy - fs.h * 0.1, 0, cx, cy, Math.max(fs.w, fs.h) * 0.9);
      grd.addColorStop(0, `rgba(255,200,220,${0.5 * glow})`);
      grd.addColorStop(0.6, `rgba(255,120,180,${0.25 * glow})`);
      grd.addColorStop(1, 'rgba(255,80,140,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(cx, cy, fs.w * 0.7, fs.h * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // sparkle
    if (sparkle > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const n = Math.round(24 * sparkle);
      for (let i = 0; i < n; i++) {
        const a = FX.seeded(env, i * 2.7) * Math.PI * 2;
        const sp = Math.min(fs.w, fs.h) * (0.3 + FX.seeded(env, i * 4.3) * 0.6);
        const x = cx + Math.cos(a + t * 0.8) * sp;
        const y = cy + Math.sin(a + t * 0.8) * sp * 0.8;
        const sz = Math.max(1.5, Math.min(w, h) * 0.008) * (0.6 + 0.4 * Math.sin(t * 5 + i));
        ctx.globalAlpha = 0.7 * sparkle;
        ctx.fillStyle = '#fff';
        // cruz de brilho
        ctx.fillRect(x - sz, y - 0.5, sz * 2, 1);
        ctx.fillRect(x - 0.5, y - sz, 1, sz * 2);
      }
      ctx.restore();
    }
    // bokeh de corações
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      const x = (FX.seeded(env, i * 9.1) * w);
      const y = (FX.seeded(env, i * 3.3) * h);
      const r = Math.min(w, h) * (0.012 + FX.seeded(env, i * 5.5) * 0.025);
      const life = (t * 0.3 + FX.seeded(env, i)) % 1;
      ctx.globalAlpha = (1 - life) * 0.4 * pink;
      ctx.fillStyle = '#ff6fa3';
      // coração simples
      ctx.beginPath();
      ctx.moveTo(x, y + r * 0.3);
      ctx.bezierCurveTo(x - r, y - r, x - r * 1.6, y + r * 0.2, x, y + r * 1.2);
      ctx.bezierCurveTo(x + r * 1.6, y + r * 0.2, x + r, y - r, x, y + r * 0.3);
      ctx.fill();
    }
    ctx.restore();
  },
};
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
