const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-jumpscare',
  name: 'Susto Repentino',
  category: 'video',
  icon: '😱',
  description: 'Do nada a câmera avança na sua cara, tudo fica vermelho, chiado explode e um grito de gibi aparece. Prepare o coração.',
  audioFx: { preset: 'drive', mix: 0.7, tone: 2400 },
  params: [
    { key: 'zoom', label: 'Avanço', min: 0, max: 4, step: 0.01, default: 2.2 },
    { key: 'word', label: 'Grito', type: 'text', default: 'BOO!' },
    { key: 'at', label: 'Acontece em (%)', min: 0.05, max: 0.9, step: 0.01, default: 0.35 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const at = c01(p.at == null ? 0.35 : p.at);
    const hit = c01((prog - at) / 0.18);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    x.camera(ctx, w, h, src, {
      zoom: 1 + hit * hit * Math.max(0, n(p.zoom, 2.2)),
      shake: Math.min(w, h) * 0.05 * hit,
      rotate: (x.hash(Math.floor(t * 30)) - 0.5) * 0.08 * hit,
      time: t,
      bg: '#000',
    });
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.02 * hit, angle: t * 7, alpha: 0.55 });
    x.colorWash(ctx, w, h, { color: '#ff0018', alpha: 0.4 * hit, mode: 'multiply' });
    for (let i = 0; i < Math.round(160 * hit); i++) {
      ctx.save();
      ctx.globalAlpha = 0.12 + x.hash(i * 3.3) * 0.4;
      ctx.fillStyle = i % 2 ? '#ffffff' : '#000000';
      ctx.fillRect(x.hash(i * 7.1 + Math.floor(t * 40)) * w, x.hash(i * 2.9 + Math.floor(t * 40)) * h, 2, 2);
      ctx.restore();
    }
    if (hit > 0.05) {
      x.comicText(ctx, w, h, p.word || 'BOO!', {
        x: 0.5, y: 0.28, size: Math.min(w, h) * 0.2,
        rotate: -0.1, pop: 0.8 + hit * 0.6, color: '#ff2b2b', stroke: '#000',
      });
      x.shockRing(ctx, w, h, { progress: hit, maxR: Math.max(w, h) * 0.8, color: '#ff2b2b' });
    }
    x.vignette(ctx, w, h, { strength: 0.4 + hit * 0.3 });
  },
};
