const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

function heart(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.75);
  ctx.bezierCurveTo(-r * 1.3, -r * 0.15, -r * 0.6, -r * 1.1, 0, -r * 0.45);
  ctx.bezierCurveTo(r * 0.6, -r * 1.1, r * 1.3, -r * 0.15, 0, r * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export default {
  id: 'meme-hearts',
  name: 'Chuva de Coração',
  category: 'video',
  icon: '💖',
  description: 'Corações enormes sobem pela tela pulsando, com brilho rosa e um clima de romance exagerado de novela mexicana.',
  audioFx: { preset: 'reverb', mix: 0.4, decay: 2.6, seconds: 2.8, tone: 5000 },
  params: [
    { key: 'count', label: 'Corações', min: 3, max: 60, step: 1, default: 16 },
    { key: 'size', label: 'Tamanho', min: 0.02, max: 0.22, step: 0.005, default: 0.08 },
    { key: 'pulse', label: 'Pulsação', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const count = Math.max(3, Math.round(n(p.count, 16)));
    const size = Math.min(w, h) * Math.max(0.02, n(p.size, 0.08));
    const pulse = Math.max(0, n(p.pulse, 0.5));
    const src = x.shot(ctx, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const seed = i * 4.1;
      const r = size * (0.4 + x.hash(seed) * 0.9) * (1 + Math.sin(t * 6 + i) * 0.12 * pulse);
      const life = ((t * (0.08 + x.hash(seed + 1.7) * 0.12) + x.hash(seed + 3.1)) % 1);
      const px = x.hash(seed + 5.3) * w + Math.sin(t * 1.3 + i) * w * 0.04;
      const py = h + r - life * (h + r * 2);
      ctx.globalAlpha = 0.35 + (1 - life) * 0.5;
      ctx.fillStyle = ['#ff4d8d', '#ff7ab8', '#ff2d6f', '#ffa6cf'][i % 4];
      heart(ctx, px, py, r, Math.sin(t * 1.6 + i) * 0.35);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(px - r * 0.35, py - r * 0.4, r * 0.16, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    x.colorWash(ctx, w, h, { color: '#ff4d8d', alpha: 0.12, mode: 'soft-light' });
    x.vignette(ctx, w, h, { strength: 0.28, color: 'rgba(60,0,25,0.6)' });
  },
};
