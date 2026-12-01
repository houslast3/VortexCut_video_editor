const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-halftone',
  name: 'Quadrinho Impresso',
  category: 'video',
  icon: '🗯️',
  description: 'Imprime o vídeo num gibi velho: cores chapadas, retícula de pontinhos, contorno grosso e papel amarelado tremendo na tela.',
  audioFx: { preset: 'radio', mix: 0.4, freq: 2200 },
  params: [
    { key: 'dots', label: 'Retícula', min: 0.2, max: 2, step: 0.01, default: 1 },
    { key: 'paper', label: 'Papel', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'jitter', label: 'Tremida', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const dots = Math.max(0.2, n(p.dots, 1));
    const paper = Math.max(0, Math.min(1, n(p.paper, 0.5)));
    const jit = Math.max(0, n(p.jitter, 0.4));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    ctx.fillStyle = `rgb(${Math.round(245 - paper * 20)},${Math.round(238 - paper * 26)},${Math.round(215 - paper * 40)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(Math.sin(t * 7) * w * 0.004 * jit, Math.cos(t * 5.3) * h * 0.004 * jit);
    ctx.filter = 'saturate(1.5) contrast(1.9) brightness(1.05)';
    x.blit(ctx, src, 0, 0, w, h);
    ctx.filter = 'none';
    ctx.restore();
    const step = Math.max(6, Math.min(w, h) / (26 * dots));
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    for (let y = step / 2; y < h; y += step) {
      for (let gx = step / 2; gx < w; gx += step) {
        const k = 0.5 + 0.5 * Math.sin(gx * 0.05 + t * 3) * Math.cos(y * 0.06 - t * 2);
        ctx.globalAlpha = 0.05 + k * 0.16 * dots;
        ctx.fillStyle = k > 0.5 ? '#1b1030' : '#ff2e6a';
        ctx.beginPath();
        ctx.arc(gx, y, step * (0.16 + k * 0.26), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    const lw = Math.max(3, Math.min(w, h) * 0.014);
    ctx.save();
    ctx.lineWidth = lw;
    ctx.strokeStyle = '#140a12';
    ctx.beginPath();
    ctx.rect(lw / 2, lw / 2, w - lw, h - lw);
    ctx.stroke();
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.28 + paper * 0.2, color: 'rgba(80,50,10,0.7)' });
  },
};
