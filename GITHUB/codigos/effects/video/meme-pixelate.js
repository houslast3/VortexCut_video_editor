const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

let low = null;
function lowCanvas(w, h) {
  if (!low) low = document.createElement('canvas');
  low.width = w;
  low.height = h;
  return low;
}

export default {
  id: 'meme-pixelate',
  name: 'Pixelação Vergonhosa',
  category: 'video',
  icon: '🟦',
  description: 'Censura tudo em blocos gigantes: a imagem vira um mosaico de pixels e ainda fica pulsando, como se estivesse escondendo um segredo.',
  audioFx: { preset: 'bitcrush', mix: 0.7, steps: 5 },
  params: [
    { key: 'blocks', label: 'Blocos', min: 4, max: 80, step: 1, default: 22 },
    { key: 'pulse', label: 'Pulsação', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const blocks = Math.max(4, Math.round(n(p.blocks, 22) * (1 + Math.sin(t * 3) * n(p.pulse, 0.4) * 0.35)));
    const bw = Math.max(2, Math.round(w / blocks));
    const bh = Math.max(2, Math.round(h / blocks));
    const small = lowCanvas(Math.max(1, Math.floor(w / bw)), Math.max(1, Math.floor(h / bh)));
    const g = small.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, small.width, small.height);
    try { g.drawImage(src, 0, 0, small.width, small.height); } catch (e) { /* noop */ }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    x.blit(ctx, small, 0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += bw) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += bh) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.25 });
  },
};
