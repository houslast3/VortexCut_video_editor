const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-lens-flare',
  name: 'Flare de Lente Exagerado',
  category: 'video',
  icon: '✨',
  description: 'Aquele brilho de lente de filme caro, só que absurdo: raios anamórficos, fantasmas hexagonais e sol nascendo dentro do quadro.',
  audioFx: { preset: 'reverb', mix: 0.35, decay: 2, seconds: 2.2, tone: 6000 },
  params: [
    { key: 'power', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'x', label: 'Posição X', min: 0, max: 1, step: 0.01, default: 0.68 },
    { key: 'y', label: 'Posição Y', min: 0, max: 1, step: 0.01, default: 0.3 },
    { key: 'ghosts', label: 'Fantasmas', min: 0, max: 8, step: 1, default: 4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const power = Math.max(0, n(p.power, 1));
    const sx = (p.x == null ? 0.68 : n(p.x)) * w + Math.sin(t * 0.7) * w * 0.03;
    const sy = (p.y == null ? 0.3 : n(p.y)) * h + Math.cos(t * 0.9) * h * 0.03;
    const src = x.shot(ctx, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    if (power <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.min(w, h) * 0.55 * power);
    sun.addColorStop(0, 'rgba(255,255,245,0.9)');
    sun.addColorStop(0.15, 'rgba(255,240,200,0.45)');
    sun.addColorStop(0.5, 'rgba(255,180,120,0.14)');
    sun.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    const streak = ctx.createLinearGradient(0, sy, w, sy);
    streak.addColorStop(0, 'rgba(120,200,255,0)');
    streak.addColorStop(0.45, 'rgba(170,225,255,0.35)');
    streak.addColorStop(0.5, 'rgba(235,250,255,0.85)');
    streak.addColorStop(0.55, 'rgba(170,225,255,0.35)');
    streak.addColorStop(1, 'rgba(120,200,255,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(0, sy - Math.max(1.5, h * 0.006), w, Math.max(3, h * 0.012));
    const streak2 = ctx.createLinearGradient(0, sy, w, sy);
    streak2.addColorStop(0, 'rgba(255,140,80,0)');
    streak2.addColorStop(0.5, 'rgba(255,190,120,0.5)');
    streak2.addColorStop(1, 'rgba(255,140,80,0)');
    ctx.fillStyle = streak2;
    ctx.fillRect(sx - w * 0.35, sy - 1, w * 0.7, Math.max(2, h * 0.004));
    const ghosts = Math.max(0, Math.round(n(p.ghosts, 4)));
    for (let i = 1; i <= ghosts; i++) {
      const k = i / (ghosts + 1);
      const gx = sx + (w * 0.5 - sx) * k * 1.6;
      const gy = sy + (h * 0.5 - sy) * k * 1.6;
      const r = Math.min(w, h) * (0.02 + x.hash(i * 3.1) * 0.05) * (0.6 + power * 0.4);
      const hue = (i * 57 + t * 40) % 360;
      ctx.fillStyle = `hsla(${hue}, 90%, 72%, 0.22)`;
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * TAU + t * 0.3;
        const px = gx + Math.cos(a) * r;
        const py = gy + Math.sin(a) * r;
        if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `hsla(${hue}, 95%, 80%, 0.4)`;
      ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.stroke();
    }
    ctx.restore();
    x.colorWash(ctx, w, h, { color: '#ffd9a0', alpha: 0.08 * power, mode: 'screen' });
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
