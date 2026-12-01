const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-spotlight',
  name: 'Holofote Dramático',
  category: 'video',
  icon: '🔦',
  description: 'Tudo escurece e um holofote varre a cena, revelando só um pedaço de cada vez, com poeira flutuando no feixe de luz.',
  audioFx: { preset: 'reverb', mix: 0.45, decay: 2.2, seconds: 2.4, tone: 3600 },
  params: [
    { key: 'size', label: 'Tamanho', min: 0.08, max: 0.6, step: 0.01, default: 0.26 },
    { key: 'speed', label: 'Varredura', min: 0, max: 2, step: 0.01, default: 0.6 },
    { key: 'dark', label: 'Escuridão', min: 0.2, max: 1, step: 0.01, default: 0.85 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const size = Math.max(0.08, n(p.size, 0.26));
    const speed = Math.max(0, n(p.speed, 0.6));
    const dark = Math.max(0.2, Math.min(1, n(p.dark, 0.85)));
    const src = x.shot(ctx, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    const cx = w * (0.5 + Math.sin(t * speed) * 0.32);
    const cy = h * (0.5 + Math.cos(t * speed * 0.7) * 0.22);
    const rad = Math.min(w, h) * size;
    ctx.save();
    ctx.fillStyle = `rgba(2,3,6,${dark})`;
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(cx, cy, rad, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beam = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad * 1.6);
    beam.addColorStop(0, 'rgba(255,248,210,0.22)');
    beam.addColorStop(0.6, 'rgba(255,235,170,0.08)');
    beam.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    x.particles(ctx, w, h, {
      count: 44, x: cx / w, y: cy / h, time: t, seed: 23, speed: 0.25,
      spread: rad * 1.2, size: Math.min(w, h) * 0.0022,
      colors: ['rgba(255,245,200,0.55)'], shape: 'dot', alpha: 0.55, gravity: -h * 0.005,
    });
    ctx.save();
    ctx.strokeStyle = 'rgba(255,240,190,0.18)';
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.003);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.35 });
  },
};
