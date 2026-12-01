const TAU = Math.PI * 2;
const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

const EMOJIS = ['😂', '🤣', '💀', '🔥', '😭', '👽', '🍕', '💩', '🤡', '👀'];

export default {
  id: 'meme-emoji-rain',
  name: 'Chuva de Emoji',
  category: 'video',
  icon: '😂',
  description: 'O céu desaba em emojis gigantes caindo e girando por cima de tudo. Quanto mais tempo passa, mais ridículo fica.',
  audioFx: { preset: 'tinny', mix: 0.45, freq: 1200 },
  params: [
    { key: 'count', label: 'Emojis', min: 5, max: 90, step: 1, default: 26 },
    { key: 'size', label: 'Tamanho', min: 0.04, max: 0.3, step: 0.005, default: 0.12 },
    { key: 'speed', label: 'Queda', min: 0.2, max: 3, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const count = Math.max(5, Math.round(n(p.count, 26)));
    const size = Math.min(w, h) * Math.max(0.04, n(p.size, 0.12));
    const speed = Math.max(0.2, n(p.speed, 1));
    const src = x.shot(ctx, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < count; i++) {
      const seed = i * 3.7;
      const px = x.hash(seed) * w + Math.sin(t * 1.4 + i) * w * 0.03;
      const life = ((t * speed * (0.25 + x.hash(seed + 1.3) * 0.45) + x.hash(seed + 2.9)) % 1);
      const py = life * (h + size * 2) - size;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((x.hash(seed + 4.1) - 0.5) * 2.2 + t * (x.hash(seed + 5.7) - 0.5) * 3);
      ctx.globalAlpha = 0.85;
      ctx.font = `${Math.round(size * (0.6 + x.hash(seed + 6.3) * 0.8))}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.fillText(EMOJIS[i % EMOJIS.length], 0, 0);
      ctx.restore();
    }
    ctx.restore();
    x.hueFlash(ctx, w, h, { time: t, alpha: 0.08, speed: 140 });
    x.vignette(ctx, w, h, { strength: 0.22 });
  },
};
