const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-bubbles',
  name: 'Bolhas de Sabão',
  category: 'video',
  icon: '🫧',
  description: 'Bolhas de sabão gigantes sobem pela tela com bordas arco-íris, brilho de vidro e umas estourando no caminho.',
  audioFx: { preset: 'flanger', mix: 0.45, rate: 0.2 },
  params: [
    { key: 'count', label: 'Bolhas', min: 3, max: 60, step: 1, default: 18 },
    { key: 'size', label: 'Tamanho', min: 0.02, max: 0.24, step: 0.005, default: 0.09 },
    { key: 'speed', label: 'Subida', min: 0.1, max: 2, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const count = Math.max(3, Math.round(n(p.count, 18)));
    const size = Math.min(w, h) * Math.max(0.02, n(p.size, 0.09));
    const speed = Math.max(0.1, n(p.speed, 0.6));
    const src = x.shot(ctx, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const seed = i * 2.7;
      const r = size * (0.35 + x.hash(seed) * 0.95);
      const px = (x.hash(seed + 1.3) * w + Math.sin(t * 0.7 + i) * w * 0.03 + w) % w;
      const life = ((t * speed * (0.06 + x.hash(seed + 2.1) * 0.1) + x.hash(seed + 3.7)) % 1);
      const py = h + r - life * (h + r * 2);
      ctx.save();
      ctx.globalAlpha = 0.55;
      const grd = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.05, px, py, r);
      grd.addColorStop(0, 'rgba(255,255,255,0.55)');
      grd.addColorStop(0.55, 'rgba(150,220,255,0.12)');
      grd.addColorStop(0.86, 'rgba(255,150,230,0.3)');
      grd.addColorStop(1, 'rgba(120,255,220,0.55)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `hsla(${(t * 90 + i * 40) % 360}, 90%, 75%, 0.6)`;
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.beginPath();
      ctx.arc(px, py, r * 0.98, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(px - r * 0.3, py - r * 0.38, r * 0.22, r * 0.13, -0.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    x.colorWash(ctx, w, h, { color: '#b6f2ff', alpha: 0.08, mode: 'screen' });
    x.vignette(ctx, w, h, { strength: 0.2 });
  },
};
