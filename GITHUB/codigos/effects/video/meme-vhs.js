const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-vhs',
  name: 'Fita VHS Gasta',
  category: 'video',
  icon: '📼',
  description: 'Aquele VHS alugado mil vezes: cores vazadas, faixa de tracking subindo, chiado de fita e o PLAY piscando no canto.',
  audioFx: { preset: 'radio', mix: 0.55, freq: 1800 },
  params: [
    { key: 'tracking', label: 'Tracking', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'chroma', label: 'Cores vazadas', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'grain', label: 'Chiado', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const chroma = Math.max(0, n(p.chroma, 1));
    ctx.save();
    ctx.fillStyle = '#0a0406';
    ctx.fillRect(0, 0, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.restore();
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.012 * chroma, angle: 0, alpha: 0.4 });
    const tracking = Math.max(0, n(p.tracking, 1));
    const bandY = ((t * 0.6) % 1.2) * h - h * 0.1;
    ctx.save();
    ctx.globalAlpha = 0.35 * Math.min(1, tracking);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, bandY, w, Math.max(2, h * 0.02));
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, bandY + h * 0.02, w, Math.max(2, h * 0.05));
    ctx.restore();
    if (tracking > 0.01) {
      x.glitch(ctx, w, h, src, { amount: 0.5 * tracking, time: t, seed: 12, slices: 5, alpha: 0.3 });
    }
    const grain = Math.max(0, n(p.grain, 1));
    for (let i = 0; i < Math.round(120 * grain); i++) {
      ctx.save();
      ctx.globalAlpha = 0.05 + x.hash(i * 7.1) * 0.18;
      ctx.fillStyle = i % 3 ? '#ffffff' : '#000000';
      ctx.fillRect(x.hash(i * 3.3) * w, x.hash(i * 9.7 + Math.floor(t * 30)) * h, 2, 1);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#ff3b3b';
    ctx.font = `700 ${Math.round(Math.min(w, h) * 0.055)}px "Courier New", monospace`;
    ctx.fillText('PLAY ▶', w * 0.05, h * 0.12);
    ctx.fillStyle = '#f2f2f2';
    ctx.fillText('SP 0:12:3' + (Math.floor(t) % 10), w * 0.05, h * 0.92);
    ctx.restore();
    x.scanlines(ctx, w, h, { alpha: 0.22, gap: 3 });
    x.vignette(ctx, w, h, { strength: 0.35 });
  },
};
