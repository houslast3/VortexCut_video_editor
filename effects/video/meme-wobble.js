const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-wobble',
  name: 'Ondulação Líquida',
  category: 'video',
  icon: '🌊',
  description: 'O vídeo derrete em ondas: fatias deslizando, ondulações circulares e a imagem balançando como gelatina na água.',
  audioFx: { preset: 'underwater', mix: 0.85, freq: 520 },
  params: [
    { key: 'amp', label: 'Ondulação', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'speed', label: 'Velocidade', min: 0, max: 4, step: 0.01, default: 1.4 },
    { key: 'slices', label: 'Fatias', min: 8, max: 80, step: 1, default: 34 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const amp = Math.max(0, n(p.amp, 1));
    const speed = Math.max(0, n(p.speed, 1.4));
    const slices = Math.max(8, Math.round(n(p.slices, 34)));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const sh = h / slices;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < slices; i++) {
      const k = i / slices;
      const off = Math.sin(t * speed + k * TAU * 1.6) * w * 0.03 * amp;
      const offY = Math.cos(t * speed * 0.6 + k * 9) * h * 0.006 * amp;
      x.blit(ctx, src, off, i * sh + offY, w, sh + 1);
    }
    ctx.restore();
    for (let r = 0; r < 3; r++) {
      const prog = (t * 0.35 + r / 3) % 1;
      x.shockRing(ctx, w, h, {
        x: 0.3 + r * 0.2, y: 0.5,
        progress: prog, maxR: Math.max(w, h) * 0.45,
        color: 'rgba(120,220,255,0.6)', width: Math.min(w, h) * 0.004, alpha: 0.5,
      });
    }
    x.colorWash(ctx, w, h, { color: '#2f7fd0', alpha: 0.16, mode: 'soft-light' });
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
