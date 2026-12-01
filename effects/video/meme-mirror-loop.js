const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-mirror-loop',
  name: 'Espelho Infinito',
  category: 'video',
  icon: '🪞',
  description: 'Dois espelhos um de frente para o outro: o quadro se repete para dentro, cada vez menor, formando um túnel infinito.',
  audioFx: { preset: 'space', mix: 0.55, time: 0.22, feedback: 0.45 },
  params: [
    { key: 'depth', label: 'Repetições', min: 2, max: 9, step: 1, default: 6 },
    { key: 'shrink', label: 'Encolhimento', min: 0.4, max: 0.85, step: 0.01, default: 0.64 },
    { key: 'drift', label: 'Deriva', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const depth = Math.max(2, Math.round(n(p.depth, 6)));
    const shrink = Math.max(0.4, Math.min(0.85, n(p.shrink, 0.64)));
    const drift = Math.max(0, n(p.drift, 0.4));
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    for (let i = 1; i <= depth; i++) {
      const s = Math.pow(shrink, i);
      const dw = w * s;
      const dh = h * s;
      const ox = Math.sin(t * 1.3 + i) * w * 0.03 * drift;
      const oy = Math.cos(t * 1.1 + i) * h * 0.03 * drift;
      const dx = (w - dw) / 2 + ox;
      const dy = (h - dh) / 2 + oy;
      ctx.save();
      ctx.globalAlpha = Math.max(0.35, 1 - i * 0.07);
      x.blit(ctx, src, dx, dy, dw, dh);
      ctx.strokeStyle = `rgba(180,230,255,${0.25 - i * 0.02})`;
      ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.004);
      ctx.beginPath();
      ctx.rect(dx, dy, dw, dh);
      ctx.stroke();
      ctx.restore();
    }
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.004, angle: t });
    x.vignette(ctx, w, h, { strength: 0.4 });
  },
};
