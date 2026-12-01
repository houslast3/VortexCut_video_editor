const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-cartoon',
  name: 'Desenho Animado',
  category: 'video',
  icon: '🎨',
  description: 'Pinta tudo com cores chapadas de desenho: contraste alto, retícula de pontinhos, contorno preto e um balão de fala opcional.',
  audioFx: { preset: 'tinny', mix: 0.5, freq: 1000 },
  params: [
    { key: 'paint', label: 'Tinta', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'dots', label: 'Pontinhos', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'word', label: 'Balão', type: 'text', default: 'UAU!' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const paint = Math.max(0, n(p.paint, 1));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    ctx.fillStyle = '#fdf6e3';
    ctx.fillRect(0, 0, w, h);
    ctx.filter = `saturate(${(1.6 + paint * 0.7).toFixed(2)}) contrast(${(1.5 + paint * 0.6).toFixed(2)}) brightness(${(1.05 + paint * 0.05).toFixed(2)})`;
    x.blit(ctx, src, 0, 0, w, h);
    ctx.filter = 'none';
    ctx.restore();
    const dots = Math.max(0, n(p.dots, 0.4));
    if (dots > 0.01) {
      const step = Math.max(5, Math.min(w, h) / 34);
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      for (let y = 0; y < h; y += step) {
        for (let gx = 0; gx < w; gx += step) {
          const k = 0.5 + 0.5 * Math.sin(gx * 0.04 + t * 2 + y * 0.02);
          ctx.globalAlpha = dots * (0.08 + k * 0.14);
          ctx.fillStyle = '#1a1030';
          ctx.beginPath();
          ctx.arc(gx, y, step * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = '#140a12';
    const lw = Math.max(3, Math.min(w, h) * 0.012);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.rect(lw / 2, lw / 2, w - lw, h - lw);
    ctx.stroke();
    ctx.restore();
    if (p.word) {
      x.comicText(ctx, w, h, p.word, {
        x: 0.72, y: 0.22, size: Math.min(w, h) * 0.1,
        rotate: -0.08, pop: 0.95 + Math.sin(t * 6) * 0.05, color: '#ffef7a',
      });
      ctx.save();
      ctx.fillStyle = '#fffdf0';
      ctx.strokeStyle = '#140a12';
      ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.006);
      ctx.beginPath();
      ctx.ellipse(w * 0.72, h * 0.22, Math.min(w, h) * 0.19, Math.min(w, h) * 0.1, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      x.comicText(ctx, w, h, p.word, {
        x: 0.72, y: 0.22, size: Math.min(w, h) * 0.09,
        rotate: -0.05, pop: 1, color: '#ff4d6d',
      });
    }
    x.colorWash(ctx, w, h, { color: '#ffcf4d', alpha: 0.06 * paint, mode: 'overlay' });
  },
};
