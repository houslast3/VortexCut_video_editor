const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-zoom-recursive',
  name: 'Zoom Infinito (Loop)',
  category: 'video',
  icon: '♾️',
  description: 'Mergulho sem fim: o quadro se repete ampliado e girado, criando um túnel hipnótico que parece nunca acabar.',
  audioFx: { preset: 'space', mix: 0.6, time: 0.34, feedback: 0.55 },
  params: [
    { key: 'depth', label: 'Camadas', min: 2, max: 8, step: 1, default: 5 },
    { key: 'speed', label: 'Velocidade', min: 0, max: 2, step: 0.01, default: 0.6 },
    { key: 'twist', label: 'Torção', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const depth = Math.max(2, Math.round(n(p.depth, 5)));
    const speed = Math.max(0, n(p.speed, 0.6));
    const twist = Math.max(0, n(p.twist, 0.5));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const cx = w / 2;
    const cy = h / 2;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    for (let i = depth; i >= 0; i--) {
      const k = i / depth;
      const z = 1 + k * 1.6 * (0.6 + speed * 0.8);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(k * twist * 0.9 + t * speed * 0.12);
      ctx.scale(z, z);
      ctx.globalAlpha = i === 0 ? 1 : 0.35 + (1 - k) * 0.3;
      x.blit(ctx, src, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.5, inner: 0.1 });
    x.speedLines(ctx, w, h, { count: 26, intensity: 0.35, time: t, seed: 8, color: 'rgba(160,240,255,0.5)' });
  },
};
