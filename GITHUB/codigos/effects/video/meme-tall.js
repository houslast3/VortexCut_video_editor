const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-tall',
  name: 'Meme Alto (Alongado)',
  category: 'video',
  icon: '📏',
  description: 'A imagem é esticada na vertical até ficar desconfortavelmente alta. Clássico meme de celular em formato errado.',
  audioFx: { preset: 'tinny', mix: 0.7, freq: 1100 },
  params: [
    { key: 'amount', label: 'Esticamento', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'wobble', label: 'Balanço', min: 0, max: 1, step: 0.01, default: 0.35 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const amt = Math.max(0, n(p.amount, 1));
    const wob = Math.max(0, n(p.wobble, 0.35));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const sx = 1 / (1 + amt * 0.22);
    const sy = 1 + amt * 0.85;
    ctx.save();
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2 + Math.sin(t * 2.4) * w * 0.02 * wob, h / 2);
    ctx.rotate(Math.sin(t * 1.7) * 0.02 * wob);
    ctx.scale(sx, sy);
    ctx.translate(-w / 2, -h / 2);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#9cf6ff';
    ctx.fillRect(0, 0, (w - w * sx) / 2, h);
    ctx.fillRect(w - (w - w * sx) / 2, 0, (w - w * sx) / 2, h);
    ctx.restore();
    x.scanlines(ctx, w, h, { alpha: 0.08, gap: 3 });
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
