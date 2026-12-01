const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-static',
  name: 'Sem Sinal (Chuvisco)',
  category: 'video',
  icon: '📺',
  description: 'Perdeu o sinal: a tela vira chuvisco de TV analógica, com faixas rolando, chiado e a imagem original aparecendo de vez em quando.',
  audioFx: { preset: 'radio', mix: 0.85, freq: 2400 },
  params: [
    { key: 'amount', label: 'Chiado', min: 0, max: 1, step: 0.01, default: 0.75 },
    { key: 'keep', label: 'Manter imagem', min: 0, max: 1, step: 0.01, default: 0.3 },
    { key: 'roll', label: 'Rolagem', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const amount = Math.max(0, Math.min(1, n(p.amount, 0.75)));
    const keep = Math.max(0, Math.min(1, n(p.keep, 0.3)));
    const roll = Math.max(0, n(p.roll, 1));
    const src = x.shot(ctx, w, h);
    ctx.save();
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, w, h);
    if (keep > 0.01) {
      ctx.globalAlpha = keep;
      x.blit(ctx, src, 0, Math.sin(t * 1.2) * h * 0.04 * roll, w, h);
      ctx.globalAlpha = 1;
    }
    const cells = Math.round(1100 * amount);
    const cw = Math.max(3, w / 120);
    const ch = Math.max(2, h / 90);
    for (let i = 0; i < cells; i++) {
      const gx = x.hash(i * 1.7 + Math.floor(t * 24) * 0.37) * w;
      const gy = x.hash(i * 3.9 + Math.floor(t * 24) * 0.71) * h;
      const v = Math.round(x.hash(i * 5.3 + Math.floor(t * 24)) * 255);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(gx, gy, cw, ch);
    }
    ctx.save();
    ctx.globalAlpha = 0.45 * amount;
    ctx.fillStyle = '#fff';
    const bandY = ((t * 0.7 * roll) % 1.2) * h - h * 0.1;
    ctx.fillRect(0, bandY, w, h * 0.06);
    ctx.restore();
    ctx.restore();
    x.scanlines(ctx, w, h, { alpha: 0.18, gap: 3 });
    x.vignette(ctx, w, h, { strength: 0.4 });
    if (x.hash(Math.floor(t * 12)) > 0.9) x.hueFlash(ctx, w, h, { time: t, alpha: 0.08, speed: 300 });
  },
};
