const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-rainbow-strobe',
  name: 'Estrobo Arco-Íris',
  category: 'video',
  icon: '🌈',
  description: 'Festa epilética: o quadro pisca em cores saturadas, com reflexos coloridos e faixas de arco-íris atravessando a tela.',
  audioFx: { preset: 'tremolo', mix: 0.8, rate: 11, depth: 0.8 },
  params: [
    { key: 'rate', label: 'Velocidade', min: 1, max: 24, step: 0.5, default: 9 },
    { key: 'power', label: 'Força', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const power = Math.max(0, n(p.power, 1));
    const rate = Math.max(1, n(p.rate, 9));
    const phase = Math.floor(t * rate);
    const on = phase % 2 === 0;
    const src = x.shot(ctx, w, h);
    if (!src) return;
    x.blit(ctx, src, 0, 0, w, h);
    x.hueFlash(ctx, w, h, { time: t, speed: 260, alpha: (on ? 0.36 : 0.14) * Math.min(1, power), mode: 'overlay' });
    if (on) x.colorWash(ctx, w, h, { color: `hsl(${(phase * 47) % 360}, 100%, 60%)`, alpha: 0.22 * Math.min(1, power), mode: 'screen' });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const y = ((t * 0.6 + i / 3) % 1) * h;
      const grd = ctx.createLinearGradient(0, y, w, y + h * 0.06);
      grd.addColorStop(0, `hsla(${(t * 120 + i * 90) % 360}, 100%, 62%, 0)`);
      grd.addColorStop(0.5, `hsla(${(t * 120 + i * 90) % 360}, 100%, 62%, ${0.22 + power * 0.12})`);
      grd.addColorStop(1, `hsla(${(t * 120 + i * 90) % 360}, 100%, 62%, 0)`);
      ctx.fillStyle = grd;
      ctx.fillRect(0, y, w, Math.max(2, h * 0.05));
    }
    ctx.restore();
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.01 * power, angle: t * 6, alpha: 0.3 });
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
