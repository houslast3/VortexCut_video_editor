const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

/* Duas cópias tingidas (canais vermelho/ciano) reaproveitadas por quadro. */
const chan = [];
function tinted(src, w, h, color, idx) {
  let c = chan[idx];
  if (!c) {
    c = document.createElement('canvas');
    chan[idx] = c;
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const g = c.getContext('2d');
  if (!g) return null;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.filter = 'grayscale(1) contrast(1.6) brightness(1.08)';
  try { g.drawImage(src, 0, 0, w, h); } catch (e) { return null; }
  g.filter = 'none';
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  return c;
}

export default {
  id: 'meme-prism',
  name: 'Prisma Arco-Íris',
  category: 'video',
  icon: '🔺',
  description: 'A lente virou um prisma: canais vermelho e ciano se separam em franjas coloridas e uma faixa de arco-íris atravessa a cena.',
  audioFx: { preset: 'flanger', mix: 0.5, rate: 0.25 },
  params: [
    { key: 'split', label: 'Separação', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'angle', label: 'Ângulo', min: 0, max: 360, step: 1, default: 30 },
    { key: 'rainbow', label: 'Arco-íris', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const split = Math.max(0, n(p.split, 0.5));
    const ang = ((n(p.angle, 30) + t * 35) * Math.PI) / 180;
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const d = Math.min(w, h) * 0.026 * split;
    x.blit(ctx, src, 0, 0, w, h);
    const red = tinted(src, w, h, '#ff1a3c', 0);
    const cyan = tinted(src, w, h, '#00f0ff', 1);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.5;
    x.blit(ctx, red, Math.cos(ang) * d, Math.sin(ang) * d, w, h);
    ctx.globalAlpha = 0.45;
    x.blit(ctx, cyan, -Math.cos(ang) * d, -Math.sin(ang) * d, w, h);
    ctx.restore();
    const rainbow = Math.max(0, n(p.rainbow, 0.5));
    if (rainbow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const grd = ctx.createLinearGradient(0, (i / 6) * h, w, (i / 6) * h + h * 0.14);
        grd.addColorStop(0, `hsla(${(i * 60 + t * 90) % 360}, 100%, 60%, 0)`);
        grd.addColorStop(0.5, `hsla(${(i * 60 + t * 90) % 360}, 100%, 60%, ${0.16 * rainbow})`);
        grd.addColorStop(1, `hsla(${(i * 60 + t * 90) % 360}, 100%, 60%, 0)`);
        ctx.fillStyle = grd;
        ctx.fillRect(0, (i / 6) * h, w, h * 0.16);
      }
      ctx.restore();
    }
    x.vignette(ctx, w, h, { strength: 0.32 });
  },
};
