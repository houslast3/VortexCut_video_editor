const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-strobe',
  name: 'Estrobo de Balada',
  category: 'video',
  icon: '🚨',
  description: 'Luz estroboscópica na cara: quadros alternando entre claro, escuro e invertido, com borda piscando e tremor de caixa de som.',
  audioFx: { preset: 'tremolo', mix: 0.85, rate: 12, depth: 0.9 },
  params: [
    { key: 'rate', label: 'Pisca-pisca', min: 2, max: 30, step: 0.5, default: 10 },
    { key: 'invert', label: 'Inverter', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'shake', label: 'Tremor', min: 0, max: 2, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const rate = Math.max(2, n(p.rate, 10));
    const phase = Math.floor(t * rate) % 3;
    const src = x.shot(ctx, w, h);
    if (!src) return;
    x.camera(ctx, w, h, src, {
      zoom: 1.04 + phase * 0.03,
      shake: Math.min(w, h) * 0.01 * n(p.shake, 0.6),
      time: t,
      bg: '#000',
    });
    if (phase === 1 && n(p.invert, 0.5) > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (phase === 2) x.flash(ctx, w, h, { alpha: 0.18 });
    ctx.save();
    ctx.lineWidth = Math.max(4, Math.min(w, h) * 0.02);
    ctx.strokeStyle = phase === 0 ? '#ff2d75' : phase === 1 ? '#2df2ff' : '#ffe600';
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.rect(2, 2, w - 4, h - 4);
    ctx.stroke();
    ctx.restore();
    x.hueFlash(ctx, w, h, { time: t, alpha: 0.1, speed: 320 });
    x.scanlines(ctx, w, h, { alpha: 0.12, gap: 4 });
    x.vignette(ctx, w, h, { strength: 0.35 });
  },
};
