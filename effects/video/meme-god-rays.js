const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-god-rays',
  name: 'Raios de Luz Divinos',
  category: 'video',
  icon: '🌤️',
  description: 'Feixes de luz entrando pelo alto da tela, com poeira brilhando e um leve calor dourado.',
  audioFx: { preset: 'reverb', mix: 0.4, decay: 2.8 },
  params: [
    { key: 'beams', label: 'Feixes', min: 2, max: 14, step: 1, default: 7 },
    { key: 'intensity', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.55 },
    { key: 'dust', label: 'Poeira', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const beams = Math.max(2, Math.round(n(p.beams, 7)));
    const intensity = Math.max(0, Math.min(1, n(p.intensity, 0.55)));
    const src = x.shot(ctx, w, h);
    x.camera(ctx, w, h, src, { zoom: 1.03, time: t });
    x.colorWash(ctx, w, h, { color: '#ffd98a', alpha: intensity * 0.16, mode: 'soft-light' });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const originX = w * 0.32;
    for (let i = 0; i < beams; i++) {
      const spread = (i / Math.max(1, beams - 1) - 0.5);
      const sway = Math.sin(t * 0.6 + i) * 0.02;
      const a = Math.PI / 2 + spread * 0.7 + sway;
      const len = Math.hypot(w, h) * 1.2;
      const width = w * (0.02 + 0.018 * Math.sin(t * 0.8 + i));
      ctx.globalAlpha = intensity * (0.10 + 0.06 * Math.sin(t * 1.3 + i));
      ctx.fillStyle = '#fff6d0';
      ctx.beginPath();
      ctx.moveTo(originX, -h * 0.1);
      ctx.lineTo(originX + Math.cos(a) * len - width, Math.sin(a) * len);
      ctx.lineTo(originX + Math.cos(a) * len + width, Math.sin(a) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    x.particles(ctx, w, h, {
      count: Math.round(80 * Math.max(0, n(p.dust, 0.5))),
      x: 0.5, y: 0.4, time: t, seed: 21, shape: 'dot',
      spread: Math.max(w, h) * 0.7, size: Math.min(w, h) * 0.0035,
      colors: ['#fff8d6', '#ffe6a3'], gravity: -h * 0.03,
    });
    x.vignette(ctx, w, h, { strength: 0.32, color: 'rgba(30,18,0,0.8)' });
  },
};
