const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-datamosh',
  name: 'Arquivo Corrompido',
  category: 'video',
  icon: '🧟',
  description: 'O vídeo derrete em si mesmo: quadros antigos ficam presos na tela, arrastando borrões coloridos como um arquivo que corrompeu no meio.',
  audioFx: { preset: 'bitcrush', mix: 0.6, steps: 3, tone: 2600 },
  params: [
    { key: 'smear', label: 'Arrasto', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'ghosts', label: 'Fantamas', min: 1, max: 8, step: 1, default: 5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const probe = n(env && env.progress);
    const smear = Math.max(0, n(p.smear, 1));
    const ghosts = Math.max(1, Math.round(n(p.ghosts, 5)));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    ctx.fillStyle = '#07060a';
    ctx.fillRect(0, 0, w, h);
    for (let i = ghosts; i >= 1; i--) {
      const k = i / ghosts;
      const dx = Math.sin(t * 2.3 + i) * w * 0.05 * smear * k;
      const dy = Math.cos(t * 1.7 + i) * h * 0.04 * smear * k;
      ctx.save();
      ctx.globalAlpha = 0.14 + (1 - k) * 0.2;
      ctx.globalCompositeOperation = i % 2 ? 'screen' : 'source-over';
      x.blit(ctx, src, dx, dy, w, h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    x.blit(ctx, src, 0, 0, w, h);
    ctx.restore();
    for (let i = 0; i < Math.round(8 * smear); i++) {
      const y = (x.hash(i * 4.7 + Math.floor(t * 3)) * h);
      const hh = Math.max(2, h * (0.01 + x.hash(i * 6.1) * 0.05));
      const off = Math.sin(t * 3 + i) * w * 0.06 * smear;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, w, hh);
      ctx.clip();
      x.blit(ctx, src, off, y, w, hh);
      ctx.restore();
    }
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.01 * smear, angle: t * 1.3 });
    x.scanlines(ctx, w, h, { alpha: 0.12, gap: 4 });
    x.colorWash(ctx, w, h, { color: '#4dff9e', alpha: 0.05 + probe * 0.04, mode: 'overlay' });
  },
};
