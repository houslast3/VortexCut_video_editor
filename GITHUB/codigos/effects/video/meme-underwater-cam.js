const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-underwater-cam',
  name: 'Câmera Submarina',
  category: 'video',
  icon: '🐠',
  description: 'Ondulação de água em tiras, bolhas subindo e aquele tom azul esverdeado de fundo do mar.',
  audioFx: { preset: 'underwater', mix: 0.7 },
  params: [
    { key: 'wave', label: 'Ondulação', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'blue', label: 'Azul da água', min: 0, max: 1, step: 0.01, default: 0.45 },
    { key: 'bubbles', label: 'Bolhas', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const wave = Math.max(0, n(p.wave, 0.5));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    ctx.fillStyle = '#062a35';
    ctx.fillRect(0, 0, w, h);
    const strips = 24;
    const sh = h / strips + 1;
    for (let i = 0; i < strips; i++) {
      const sy = (i / strips) * h;
      const off = Math.sin(i * 0.5 + t * 2.2) * w * 0.02 * wave;
      try { ctx.drawImage(src, 0, sy, w, sh, off, sy, w, sh); } catch (e) { /* fatia instável */ }
    }
    ctx.restore();
    x.colorWash(ctx, w, h, { color: '#0ea5e9', alpha: n(p.blue, 0.45) * 0.5, mode: 'multiply' });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = 36;
    for (let i = 0; i < count; i++) {
      const ph = (x.hash(i * 3.7) + t * (0.12 + x.hash(i * 5.3) * 0.2)) % 1;
      const bx = x.hash(i * 8.1) * w + Math.sin(t * 2 + i) * w * 0.012;
      const by = h - ph * h;
      const r = Math.min(w, h) * (0.006 + x.hash(i * 9.7) * 0.012) * (0.6 + n(p.bubbles, 0.6));
      ctx.globalAlpha = (0.25 + 0.35 * Math.sin(ph * Math.PI)) * 0.9;
      ctx.strokeStyle = '#c8f7ff';
      ctx.lineWidth = Math.max(1, r * 0.28);
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.4, color: 'rgba(2,20,28,0.85)' });
  },
};
