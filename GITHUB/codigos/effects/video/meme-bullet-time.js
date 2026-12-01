const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-bullet-time',
  name: 'Tempo de Bala',
  category: 'video',
  icon: '🎯',
  description: 'Zoom radial com riscos de velocidade apontando para o centro, tipo cena de ação em câmera lenta.',
  audioFx: { preset: 'space', mix: 0.5, feedback: 0.45 },
  params: [
    { key: 'zoom', label: 'Zoom', min: 0, max: 1.5, step: 0.01, default: 0.45 },
    { key: 'lines', label: 'Riscos', min: 0, max: 1, step: 0.01, default: 0.8 },
    { key: 'focusX', label: 'Foco X', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'focusY', label: 'Foco Y', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const fx = n(p.focusX, 0.5);
    const fy = n(p.focusY, 0.5);
    const src = x.shot(ctx, w, h);
    x.camera(ctx, w, h, src, {
      zoom: 1 + x.easeOut(prog) * n(p.zoom, 0.45),
      focusX: fx, focusY: fy, time: t, trail: 1,
    });
    x.speedLines(ctx, w, h, {
      x: fx, y: fy, count: 90, intensity: n(p.lines, 0.8), time: t, seed: 31,
      color: 'rgba(255,255,255,0.6)',
    });
    const cx = fx * w;
    const cy = fy * h;
    x.shockRing(ctx, w, h, { x: fx, y: fy, progress: c01(prog * 0.8), maxR: Math.min(w, h) * 0.35, color: 'rgba(180,230,255,0.6)' });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    try {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.25);
      g.addColorStop(0, 'rgba(255,255,255,0.25)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } catch (e) { /* gradiente opcional */ }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.35, x: fx, y: fy });
  },
};
