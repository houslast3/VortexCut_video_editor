const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-kaleido',
  name: 'Caleidoscópio',
  category: 'video',
  icon: '🔮',
  description: 'Fatiou a imagem em espelhos girando: cada fatia reflete o quadro e forma um caleidoscópio colorido que nunca fica parado.',
  audioFx: { preset: 'flanger', mix: 0.6, rate: 0.3 },
  params: [
    { key: 'segments', label: 'Fatias', min: 3, max: 14, step: 1, default: 7 },
    { key: 'speed', label: 'Giro', min: 0, max: 1.5, step: 0.01, default: 0.35 },
    { key: 'hue', label: 'Cor', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const segs = Math.max(3, Math.round(n(p.segments, 7)));
    const rot = t * n(p.speed, 0.35);
    const cx = w / 2;
    const cy = h / 2;
    const rad = Math.max(w, h);
    ctx.save();
    ctx.fillStyle = '#05030a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < segs; i++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot + (i / segs) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rad, -Math.PI / segs, Math.PI / segs);
      ctx.closePath();
      ctx.clip();
      if (i % 2) ctx.scale(1, -1);
      const z = 1.1 + 0.35 * (0.5 + 0.5 * Math.sin(t + i));
      ctx.scale(z, z);
      x.blit(ctx, src, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.restore();
    x.hueFlash(ctx, w, h, { time: t, alpha: 0.1 + n(p.hue, 0.5) * 0.18, speed: 60 });
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
