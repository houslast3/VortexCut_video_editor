const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-crt',
  name: 'TV de Tubo',
  category: 'video',
  icon: '📺',
  description: 'Vira uma televisão velha de tubo: bordas arredondadas e escuras, scanlines grossas, brilho vazando e cores desalinhadas.',
  audioFx: { preset: 'tinny', mix: 0.6, freq: 800, gain: 4 },
  params: [
    { key: 'scan', label: 'Scanlines', min: 0, max: 1, step: 0.01, default: 0.55 },
    { key: 'glow', label: 'Brilho', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'curve', label: 'Bordas', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const curve = Math.max(0, n(p.curve, 0.6));
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const inset = Math.min(w, h) * 0.035 * curve;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w / 2 - inset, h / 2 - inset, 0, 0, Math.PI * 2);
    ctx.clip();
    x.blit(ctx, src, 0, 0, w, h);
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.008, angle: 0, alpha: 0.5 });
    ctx.restore();
    const scan = Math.max(0, n(p.scan, 0.55));
    if (scan > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.15 + scan * 0.4;
      ctx.fillStyle = '#000';
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
      ctx.restore();
    }
    const glow = Math.max(0, n(p.glow, 0.5));
    if (glow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.1 * glow;
      x.blit(ctx, src, -w * 0.006, 0, w, h);
      x.blit(ctx, src, w * 0.006, 0, w, h);
      ctx.restore();
      const band = ((t * 0.35) % 1) * h;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16 * glow;
      ctx.fillStyle = '#9fd8ff';
      ctx.fillRect(0, band, w, h * 0.06);
      ctx.restore();
    }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.6, inner: 0.3 });
    if (x.hash(Math.floor(t * 24)) > 0.94) x.flash(ctx, w, h, { alpha: 0.08 });
  },
};
