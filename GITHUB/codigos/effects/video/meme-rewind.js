const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-rewind',
  name: 'Rebobinando a Fita',
  category: 'video',
  icon: '⏪',
  description: 'O clássico REW: a fita rebobina com chiado, faixas subindo, imagem pulando e o letreiro REW piscando no canto.',
  audioFx: { preset: 'radio', mix: 0.7, freq: 3000 },
  params: [
    { key: 'speed', label: 'Rebobinada', min: 0.2, max: 3, step: 0.01, default: 1.2 },
    { key: 'tear', label: 'Rasgos', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'noise', label: 'Chiado', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const speed = Math.max(0.2, n(p.speed, 1.2));
    const tear = Math.max(0, n(p.tear, 1));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(0, Math.sin(t * 9) * h * 0.01 * tear);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.restore();
    x.glitch(ctx, w, h, src, { amount: 0.7 * tear, time: t * speed * 2, seed: 33, slices: 7, alpha: 0.5 });
    for (let i = 0; i < Math.round(5 * tear); i++) {
      const y = x.hash(i * 4.3 + Math.floor(t * 10 * speed)) * h;
      const hh = Math.max(2, h * 0.012);
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = i % 2 ? '#d8e8ff' : '#000';
      ctx.fillRect(0, y, w, hh);
      ctx.restore();
    }
    const noise = Math.max(0, n(p.noise, 1));
    for (let i = 0; i < Math.round(140 * noise); i++) {
      ctx.save();
      ctx.globalAlpha = 0.08 + x.hash(i * 8.1) * 0.25;
      ctx.fillStyle = i % 3 ? '#fff' : '#6fa8ff';
      ctx.fillRect(x.hash(i * 2.9) * w, x.hash(i * 6.7 + Math.floor(t * 30)) * h, 2, 1);
      ctx.restore();
    }
    const band = ((t * speed * 1.4) % 1) * h;
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, band, w, h * 0.07);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#7ad7ff';
    ctx.font = `900 ${Math.round(Math.min(w, h) * 0.075)}px "Courier New", monospace`;
    ctx.fillText('◀◀ REW', w * 0.05, h * 0.14);
    ctx.restore();
    x.scanlines(ctx, w, h, { alpha: 0.2, gap: 3 });
    x.vignette(ctx, w, h, { strength: 0.4 });
  },
};
