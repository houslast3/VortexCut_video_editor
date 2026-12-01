const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-double-vision',
  name: 'Visão Dupla (Bêbado)',
  category: 'video',
  icon: '🥴',
  description: 'Tudo duplica e balança como se a câmera tivesse tomado uma dose a mais: duas imagens desalinhadas, tremendo fora de sincronia.',
  audioFx: { preset: 'echo', mix: 0.6, time: 0.12, feedback: 0.3 },
  params: [
    { key: 'offset', label: 'Desalinhamento', min: 0, max: 2, step: 0.01, default: 0.7 },
    { key: 'blur', label: 'Embaçado', min: 0, max: 8, step: 0.1, default: 2 },
    { key: 'wobble', label: 'Balanço', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const off = Math.max(0, n(p.offset, 0.7));
    const blur = Math.max(0, n(p.blur, 2));
    const wob = Math.max(0, n(p.wobble, 0.5));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const dx = Math.sin(t * 2.1) * w * 0.02 * off + w * 0.035 * off;
    const dy = Math.cos(t * 1.6) * h * 0.02 * off;
    ctx.save();
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, w, h);
    ctx.filter = `blur(${blur.toFixed(1)}px)`;
    ctx.globalAlpha = 0.7;
    x.blit(ctx, src, -dx, -dy, w, h);
    ctx.globalAlpha = 0.85;
    x.blit(ctx, src, dx + Math.sin(t * 3) * w * 0.006 * wob, dy, w, h);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    x.blit(ctx, src, 0, 0, w, h);
    ctx.restore();
    x.colorWash(ctx, w, h, { color: '#ffcf6a', alpha: 0.08 + off * 0.05, mode: 'overlay' });
    x.vignette(ctx, w, h, { strength: 0.38 });
    x.scanlines(ctx, w, h, { alpha: 0.05, gap: 4 });
  },
};
