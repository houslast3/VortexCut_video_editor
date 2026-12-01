const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-wide',
  name: 'Meme Largo (Achatado)',
  category: 'video',
  icon: '🫓',
  description: 'A imagem é achatada na horizontal como uma panqueca. Todo mundo fica com cara de meme antigo de fórum.',
  audioFx: { preset: 'muffle', mix: 0.8, freq: 700 },
  params: [
    { key: 'amount', label: 'Achatamento', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'jiggle', label: 'Tremidinha', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const amt = Math.max(0, n(p.amount, 1));
    const jig = Math.max(0, n(p.jiggle, 0.4));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const sx = 1 + amt * 0.75;
    const sy = 1 / (1 + amt * 0.18);
    ctx.save();
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2 + Math.sin(t * 5.5) * h * 0.012 * jig);
    ctx.scale(sx, sy);
    ctx.translate(-w / 2, -h / 2);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#ffd36e';
    ctx.fillRect(0, 0, w, (h - h * sy) / 2);
    ctx.fillRect(0, h - (h - h * sy) / 2, w, (h - h * sy) / 2);
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.32 });
    x.scanlines(ctx, w, h, { alpha: 0.06, gap: 4 });
  },
};
