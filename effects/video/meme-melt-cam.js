const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-melt-cam',
  name: 'Câmera Derretendo',
  category: 'video',
  icon: '🫠',
  description: 'O quadro escorre para baixo em tiras, com pingos pendurados, como tinta derretendo.',
  audioFx: { preset: 'underwater', mix: 0.45 },
  params: [
    { key: 'melt', label: 'Derretimento', min: 0, max: 1, step: 0.01, default: 0.45 },
    { key: 'strips', label: 'Tiras', min: 6, max: 60, step: 1, default: 26 },
    { key: 'drips', label: 'Pingos', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const melt = Math.max(0, n(p.melt, 0.45));
    const strips = Math.max(6, Math.round(n(p.strips, 26)));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    // Base primeiro: as fatias só empurram a imagem, sem deixar vãos pretos.
    try { ctx.drawImage(src, 0, 0, w, h); } catch (e) { /* quadro instável */ }
    const sh = h / strips + 1;
    for (let i = 0; i < strips; i++) {
      const sy = (i / strips) * h;
      const wave = Math.sin(i * 0.45 + t * 1.7) * h * 0.03 * melt;
      const drip = x.hash(i * 2.3) * h * 0.12 * melt;
      const dy = sy + wave + drip;
      try {
        ctx.drawImage(src, 0, sy, w, sh, 0, dy, w, sh * (1 + drip * 0.02));
      } catch (e) { /* fatia instável */ }
    }
    ctx.restore();
    // pingos pendurados
    ctx.save();
    const drips = 16;
    for (let i = 0; i < drips; i++) {
      const dx = x.hash(i * 5.1) * w;
      const len = (0.1 + x.hash(i * 7.3) * 0.4) * h * melt * n(p.drips, 0.6);
      const sway = Math.sin(t * 1.4 + i) * w * 0.008;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = i % 3 === 0 ? '#f8c56b' : '#3b2a1a';
      ctx.beginPath();
      ctx.moveTo(dx, h);
      ctx.quadraticCurveTo(dx + sway, h - len * 0.6, dx + sway * 0.5, h - len);
      ctx.lineTo(dx + w * 0.008, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
