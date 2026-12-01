const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-boom',
  name: 'BOOM de Gibi',
  category: 'video',
  icon: '💣',
  description: 'Uma explosão de desenho animado estoura na tela: bola de fogo, fumaça preta, estilhaços e um BOOM enorme escrito no céu.',
  audioFx: { preset: 'drive', mix: 0.65, tone: 1800 },
  params: [
    { key: 'power', label: 'Potência', min: 0.3, max: 2, step: 0.01, default: 1 },
    { key: 'word', label: 'Palavra', type: 'text', default: 'BOOM!' },
    { key: 'centerX', label: 'Ponto X', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'centerY', label: 'Ponto Y', min: 0, max: 1, step: 0.01, default: 0.55 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const power = Math.max(0.3, n(p.power, 1));
    const cx = c01(p.centerX == null ? 0.5 : p.centerX) * w;
    const cy = c01(p.centerY == null ? 0.55 : p.centerY) * h;
    const src = x.shot(ctx, w, h);
    if (!src) return;
    x.camera(ctx, w, h, src, {
      zoom: 1 + prog * 0.1 * power,
      shake: Math.min(w, h) * 0.035 * power * Math.max(0, 1 - prog * 1.4),
      time: t,
      bg: '#1a0b06',
    });
    const r = Math.min(w, h) * (0.1 + x.easeOut(prog) * 0.42) * power;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fire = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    fire.addColorStop(0, 'rgba(255,255,220,0.95)');
    fire.addColorStop(0.4, 'rgba(255,170,40,0.8)');
    fire.addColorStop(0.8, 'rgba(220,60,10,0.35)');
    fire.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = fire;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + t * 2;
      const rr = r * (0.55 + x.hash(i * 3.1) * 0.5);
      ctx.save();
      ctx.globalAlpha = 0.5 - prog * 0.25;
      ctx.fillStyle = i % 2 ? '#2a2320' : '#4a3a33';
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.7, r * 0.42, r * 0.3, a, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    x.shockRing(ctx, w, h, { x: p.centerX, y: p.centerY, progress: prog, maxR: Math.max(w, h) * 0.75, color: '#ffd166', width: Math.min(w, h) * 0.015 });
    x.particles(ctx, w, h, {
      count: Math.round(110 * power), x: p.centerX, y: p.centerY,
      spread: Math.max(w, h) * 0.55, size: Math.min(w, h) * 0.006,
      colors: ['#ffe9a8', '#ff9a1a', '#ff4d1a', '#3b2b26'],
      gravity: h * 0.3, time: t, progress: prog, seed: 31, speed: 0.9,
    });
    x.comicText(ctx, w, h, p.word || 'BOOM!', {
      x: 0.5, y: 0.22, size: Math.min(w, h) * 0.13,
      rotate: -0.1, pop: 0.7 + prog * 0.6, color: '#ffd23d',
    });
    if (prog < 0.12) x.flash(ctx, w, h, { alpha: (0.12 - prog) * 6 });
    x.vignette(ctx, w, h, { strength: 0.4 });
  },
};
