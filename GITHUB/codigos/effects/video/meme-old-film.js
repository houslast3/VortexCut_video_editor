const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-old-film',
  name: 'Filme Antigo',
  category: 'video',
  icon: '🎞️',
  description: 'Século passado: sépia, arranhões, poeira, canto queimado e o quadro pulando na janelinha do projetor. Cinema mudo acidental.',
  audioFx: { preset: 'radio', mix: 0.5, freq: 1200 },
  params: [
    { key: 'sepia', label: 'Sépia', min: 0, max: 1, step: 0.01, default: 0.8 },
    { key: 'scratches', label: 'Arranhões', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'flicker', label: 'Piscada', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const sepia = Math.max(0, Math.min(1, n(p.sepia, 0.8)));
    const scratches = Math.max(0, n(p.scratches, 1));
    const flicker = Math.max(0, n(p.flicker, 1));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const jx = (x.hash(Math.floor(t * 16)) - 0.5) * w * 0.006;
    const jy = (x.hash(Math.floor(t * 16) + 5) - 0.5) * h * 0.006;
    ctx.save();
    ctx.fillStyle = '#120d08';
    ctx.fillRect(0, 0, w, h);
    ctx.filter = `sepia(${sepia.toFixed(2)}) contrast(${(1.1 + sepia * 0.25).toFixed(2)}) brightness(${(1.02 + x.hash(Math.floor(t * 30)) * 0.13 * flicker).toFixed(2)})`;
    x.blit(ctx, src, jx - w * 0.02, jy - h * 0.02, w * 1.04, h * 1.04);
    ctx.filter = 'none';
    ctx.restore();
    for (let i = 0; i < Math.round(7 * scratches); i++) {
      const sx = x.hash(i * 3.3 + Math.floor(t * 9)) * w;
      const len = h * (0.2 + x.hash(i * 7.7) * 0.8);
      const sy = x.hash(i * 5.1 + Math.floor(t * 7)) * h;
      ctx.save();
      ctx.globalAlpha = 0.16 + x.hash(i * 9.1) * 0.3;
      ctx.strokeStyle = i % 3 ? '#f4e6cd' : '#000';
      ctx.lineWidth = Math.max(1, x.hash(i * 2.3) * 2);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (x.hash(i * 4.7) - 0.5) * 8, sy + len);
      ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < Math.round(40 * scratches); i++) {
      ctx.save();
      ctx.globalAlpha = 0.15 + x.hash(i * 6.1) * 0.35;
      ctx.fillStyle = '#efdfc2';
      ctx.fillRect(x.hash(i * 2.7) * w, x.hash(i * 8.3 + Math.floor(t * 20)) * h, 2, 2);
      ctx.restore();
    }
    x.vignette(ctx, w, h, { strength: 0.6, color: 'rgba(30,16,4,0.85)' });
    ctx.save();
    ctx.globalAlpha = 0.35 * flicker;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h * 0.02);
    ctx.fillRect(0, h * 0.98, w, h * 0.02);
    ctx.restore();
  },
};
