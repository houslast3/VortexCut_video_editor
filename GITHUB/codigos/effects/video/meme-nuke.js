const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-nuke',
  name: 'Explosão Nuclear',
  category: 'video',
  icon: '☢️',
  description: 'Uma bomba atômica de desenho animado: clarão branco, cogumelo subindo, anéis de choque e detritos voando em câmera lenta.',
  audioFx: { preset: 'reverb', mix: 0.5, decay: 2, seconds: 2.4, tone: 2400 },
  params: [
    { key: 'power', label: 'Potência', min: 0.2, max: 2, step: 0.01, default: 1 },
    { key: 'smoke', label: 'Fumaça', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'centerY', label: 'Altura do cogumelo', min: 0.2, max: 0.9, step: 0.01, default: 0.55 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const power = Math.max(0.2, n(p.power, 1));
    const smoke = Math.max(0, n(p.smoke, 1));
    const src = x.shot(ctx, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    const cx = w / 2;
    const cy = h * c01(p.centerY == null ? 0.55 : p.centerY);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * (0.25 + prog * 0.5) * power);
    glow.addColorStop(0, 'rgba(255,255,230,0.95)');
    glow.addColorStop(0.35, 'rgba(255,170,40,0.5)');
    glow.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    const scale = Math.min(w, h) * (0.12 + prog * 0.5) * power;
    ctx.save();
    ctx.globalAlpha = 0.45 * Math.min(1, smoke + 0.2);
    ctx.fillStyle = '#3a2a26';
    ctx.beginPath();
    ctx.ellipse(cx, cy + scale * 0.5, scale * 1.7, scale * 0.9, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy - scale * 0.55, scale * 0.9, scale * 0.75, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - scale * 0.7, cy - scale * 0.2, scale * 0.55, scale * 0.5, 0, 0, TAU);
    ctx.ellipse(cx + scale * 0.7, cy - scale * 0.2, scale * 0.55, scale * 0.5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    x.shockRing(ctx, w, h, { x: 0.5, y: cy / h, progress: (prog * 1.3) % 1, maxR: Math.max(w, h) * 0.8, color: '#ffd28a', width: Math.min(w, h) * 0.018 });
    x.shockRing(ctx, w, h, { x: 0.5, y: cy / h, progress: (prog * 1.3 + 0.35) % 1, maxR: Math.max(w, h) * 0.65, color: '#ffffff', width: Math.min(w, h) * 0.008 });
    x.particles(ctx, w, h, {
      count: Math.round(90 * power), x: 0.5, y: cy / h,
      spread: Math.max(w, h) * 0.6, size: Math.min(w, h) * 0.006,
      colors: ['#ffcf6a', '#ff7a1a', '#fff2c4', '#6b4a3a'],
      gravity: h * 0.3, time: t, progress: prog, seed: 21, speed: 0.8,
    });
    x.vignette(ctx, w, h, { strength: 0.42 });
    const flash = Math.max(0, 1 - prog * 3.2);
    if (flash > 0.01) x.flash(ctx, w, h, { alpha: flash * 0.9 });
  },
};
