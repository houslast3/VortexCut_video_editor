const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-fire-edges',
  name: 'Moldura em Chamas',
  category: 'video',
  icon: '🔥',
  description: 'As bordas do vídeo pegam fogo: labaredas laranjas sobem tremendo, brasas voam e o calor distorce a imagem por dentro.',
  audioFx: { preset: 'drive', mix: 0.4, tone: 1800 },
  params: [
    { key: 'power', label: 'Fogo', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'embers', label: 'Brasas', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'thickness', label: 'Grossura', min: 0.01, max: 0.25, step: 0.005, default: 0.09 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const power = Math.max(0, n(p.power, 1));
    const thick = Math.min(w, h) * Math.max(0.01, n(p.thickness, 0.09));
    const src = x.shot(ctx, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    if (power <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cols = Math.max(12, Math.round(w / 22));
    for (let i = 0; i < cols; i++) {
      const bx = (i / cols) * w;
      const bw = w / cols + 2;
      const flick = 0.55 + 0.45 * Math.sin(t * 9 + i * 1.7) * Math.sin(t * 4.3 + i * 0.6);
      const height = thick * (0.7 + x.hash(i * 3.1) * 1.7) * power * Math.max(0.3, flick);
      const grd = ctx.createLinearGradient(bx, h, bx, h - height);
      grd.addColorStop(0, 'rgba(255,240,170,0.95)');
      grd.addColorStop(0.35, 'rgba(255,150,30,0.85)');
      grd.addColorStop(0.75, 'rgba(210,40,10,0.45)');
      grd.addColorStop(1, 'rgba(60,0,0,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(bx, h);
      ctx.quadraticCurveTo(bx + bw * 0.5, h - height * 1.35, bx + bw, h);
      ctx.closePath();
      ctx.fill();
      const topH = height * 0.45;
      const grd2 = ctx.createLinearGradient(bx, 0, bx, topH);
      grd2.addColorStop(0, 'rgba(255,235,150,0.8)');
      grd2.addColorStop(1, 'rgba(255,90,10,0)');
      ctx.fillStyle = grd2;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.quadraticCurveTo(bx + bw * 0.5, topH * 1.4, bx + bw, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    x.particles(ctx, w, h, {
      count: Math.round(70 * Math.max(0, n(p.embers, 1))),
      x: 0.5, y: 1.05, time: t, seed: 6,
      spread: Math.max(w, h) * 0.55, size: Math.min(w, h) * 0.004,
      colors: ['#ffd166', '#ff6b1a', '#ffe9a8'], gravity: -h * 0.18, speed: 0.7,
    });
    x.vignette(ctx, w, h, { strength: 0.3, color: 'rgba(40,0,0,0.5)' });
  },
};
