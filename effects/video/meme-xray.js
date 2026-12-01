const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-xray',
  name: 'Raio-X do Hospital',
  category: 'video',
  icon: '🦴',
  description: 'A cena vira um exame de raio-X: negativo azulado, ossos brilhando, grade de radiografia e um leve zumbido de máquina.',
  audioFx: { preset: 'radio', mix: 0.6, freq: 2600 },
  params: [
    { key: 'blue', label: 'Azulado', min: 0, max: 1, step: 0.01, default: 0.7 },
    { key: 'glow', label: 'Brilho', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'grid', label: 'Grade', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const blue = Math.max(0, Math.min(1, n(p.blue, 0.7)));
    const glow = Math.max(0, n(p.glow, 0.5));
    ctx.save();
    ctx.fillStyle = '#01040a';
    ctx.fillRect(0, 0, w, h);
    ctx.filter = 'grayscale(1) contrast(1.9) brightness(0.85) invert(1)';
    x.blit(ctx, src, 0, 0, w, h);
    ctx.filter = 'none';
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.globalAlpha = 0.65 + blue * 0.35;
    ctx.fillStyle = '#2b7dff';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    if (glow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.12 * glow;
      const gx = ((t * 0.5) % 1) * w;
      const grd = ctx.createRadialGradient(gx, h / 2, 0, gx, h / 2, Math.min(w, h) * 0.5);
      grd.addColorStop(0, 'rgba(160,225,255,0.8)');
      grd.addColorStop(1, 'rgba(60,140,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      x.blit(ctx, src, 0, 0, w, h);
      ctx.restore();
    }
    const grid = Math.max(0, n(p.grid, 0.4));
    if (grid > 0.01) {
      ctx.save();
      ctx.globalAlpha = grid * 0.25;
      ctx.strokeStyle = '#bfe6ff';
      ctx.lineWidth = 1;
      const step = Math.max(14, Math.min(w, h) / 16);
      for (let gx = 0; gx < w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (let i = 0; i < 3; i++) {
      const yy = h * (0.16 + i * 0.34);
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#cfeaff';
      ctx.fillRect(w * 0.06, yy, w * 0.12, 2);
      ctx.fillRect(w * 0.06, yy, 2, h * 0.16);
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = 'rgba(200,235,255,0.85)';
    ctx.font = `700 ${Math.round(Math.min(w, h) * 0.045)}px "Courier New", monospace`;
    ctx.fillText('RX — VORTEX HOSPITAL', w * 0.055, h * 0.9);
    ctx.fillText('kV 72 · mAs 4.5', w * 0.055, h * 0.95);
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.6, color: 'rgba(0,10,30,0.85)' });
  },
};
