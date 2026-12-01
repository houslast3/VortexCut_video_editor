const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-star-wipe',
  name: 'Cortina de Estrela',
  category: 'video',
  icon: '⭐',
  description: 'Uma estrela gigante gira e abre a cena como uma cortina de desenho animado, com estalos de brilho nas pontas.',
  audioFx: { preset: 'echo', mix: 0.35, time: 0.2, feedback: 0.3 },
  params: [
    { key: 'points', label: 'Pontas', min: 4, max: 12, step: 1, default: 5 },
    { key: 'spin', label: 'Giro', min: -3, max: 3, step: 0.01, default: 0.7 },
    { key: 'color', label: 'Cor de fundo', type: 'color', default: '#1b0f2e' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const points = Math.max(4, Math.round(n(p.points, 5)));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const grow = x.easeOut(prog);
    const r = Math.max(w, h) * (0.16 + grow * 0.95);
    ctx.save();
    ctx.fillStyle = p.color || '#1b0f2e';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(t * n(p.spin, 0.7));
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * TAU - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.52;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.clip();
    ctx.rotate(-t * n(p.spin, 0.7));
    x.blit(ctx, src, -w / 2, -h / 2, w, h);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(w / 2, h / 2, r * 0.75, w / 2, h / 2, r * 1.05);
    glow.addColorStop(0, 'rgba(255,240,180,0)');
    glow.addColorStop(0.7, 'rgba(255,225,120,0.35)');
    glow.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    for (let i = 0; i < points; i++) {
      const a = (i / points) * TAU + t * n(p.spin, 0.7) - Math.PI / 2;
      const px = w / 2 + Math.cos(a) * r;
      const py = h / 2 + Math.sin(a) * r;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,245,190,0.85)';
      ctx.beginPath();
      x.starPath(ctx, px, py, Math.min(w, h) * 0.035 * (0.7 + Math.sin(t * 6 + i) * 0.3));
      ctx.fill();
      ctx.restore();
    }
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
