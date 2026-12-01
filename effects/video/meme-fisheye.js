const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-fisheye',
  name: 'Olho de Peixe',
  category: 'video',
  icon: '🐟',
  description: 'Lente olho de peixe exagerada: tudo estufa no centro, bordas entortam e escurecem, com reflexo de vidro e sujeirinha na lente.',
  audioFx: { preset: 'flanger', mix: 0.5 },
  params: [
    { key: 'bulge', label: 'Estufamento', min: 0.2, max: 2, step: 0.01, default: 1 },
    { key: 'dirt', label: 'Sujeira na lente', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const bulge = Math.max(0.2, n(p.bulge, 1));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * (0.54 + bulge * 0.02);
    ctx.save();
    ctx.fillStyle = '#04060a';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    const z = 1.18 + bulge * 0.5;
    x.blit(ctx, src, cx - r * z, cy - r * z, r * 2 * z, r * 2 * z);
    x.colorWash(ctx, w, h, { color: '#8be9ff', alpha: 0.12 + bulge * 0.05, mode: 'screen' });
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(170,235,255,0.55)';
    ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.012);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.004);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.86, -2.4, -1.1);
    ctx.stroke();
    ctx.restore();
    const dirt = Math.max(0, n(p.dirt, 1));
    for (let i = 0; i < Math.round(18 * dirt); i++) {
      const a = x.hash(i * 3.1 + Math.floor(t * 2)) * TAU;
      const rr = r * (0.45 + x.hash(i * 5.7) * 0.55);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      const sz = Math.min(w, h) * (0.004 + x.hash(i * 8.3) * 0.012);
      ctx.save();
      ctx.globalAlpha = 0.18 + x.hash(i * 2.9) * 0.2;
      ctx.fillStyle = '#dfe9ef';
      ctx.beginPath();
      ctx.arc(px, py, sz, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    x.vignette(ctx, w, h, { strength: 0.45, inner: r / Math.max(w, h) * 0.9 });
  },
};
