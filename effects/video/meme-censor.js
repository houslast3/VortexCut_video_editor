const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-censor',
  name: 'Censurado',
  category: 'video',
  icon: '⬛',
  description: 'Blocos de mosaico e tarjas pretas cobrem partes da tela, como um vídeo censurado de zoeira.',
  audioFx: { preset: 'bitcrush', mix: 0.5, steps: 4 },
  params: [
    { key: 'blocks', label: 'Blocos', min: 2, max: 14, step: 1, default: 6 },
    { key: 'size', label: 'Tamanho', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'bars', label: 'Tarjas pretas', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'word', label: 'Palavra', type: 'text', default: 'CENSURADO' },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    x.camera(ctx, w, h, src, { zoom: 1.02, time: t });
    const blocks = Math.max(2, Math.round(n(p.blocks, 6)));
    const size = Math.max(0.05, Math.min(1, n(p.size, 0.4)));
    for (let i = 0; i < blocks; i++) {
      const bx = x.hash(i * 3.7) * w;
      const by = x.hash(i * 5.1) * h;
      const bw = w * size * (0.25 + x.hash(i * 7.9) * 0.6);
      const bh = h * size * (0.2 + x.hash(i * 9.3) * 0.5);
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, by, bw, bh);
      ctx.clip();
      // mosaico: encolhe e estica o quadro na área escolhida
      const cell = Math.max(4, Math.min(w, h) * 0.035);
      for (let yy = by; yy < by + bh; yy += cell) {
        for (let xx = bx; xx < bx + bw; xx += cell) {
          const sx = (xx / w) * w;
          const sy = (yy / h) * h;
          try { ctx.drawImage(src, sx, sy, w / 24, h / 24, xx, yy, cell, cell); } catch (e) { /* célula instável */ }
        }
      }
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.004);
      ctx.beginPath();
      ctx.rect(bx, by, bw, bh);
      ctx.stroke();
      ctx.restore();
    }
    const bars = Math.max(0, Math.min(1, n(p.bars, 0.5)));
    if (bars > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#000';
      const bh = h * 0.09 * bars;
      ctx.fillRect(0, 0, w, bh);
      ctx.fillRect(0, h - bh, w, bh);
      ctx.restore();
      x.comicText(ctx, w, h, p.word || 'CENSURADO', {
        x: 0.5, y: 0.5, size: Math.min(w, h) * 0.09,
        color: '#ff2e2e', stroke: '#ffffff', rotate: -0.04,
        alpha: 0.85 * bars,
      });
    }
  },
};
