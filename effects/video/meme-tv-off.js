const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-tv-off',
  name: 'Desligando a TV',
  category: 'video',
  icon: '📴',
  description: 'Fim de transmissão: a imagem colapsa numa linha branca, a linha vira um pontinho e o quarto fica no escuro. Clássico absoluto.',
  audioFx: { preset: 'tinny', mix: 0.9, freq: 1600 },
  params: [
    { key: 'at', label: 'Desliga em (%)', min: 0.1, max: 0.9, step: 0.01, default: 0.5 },
    { key: 'speed', label: 'Velocidade', min: 0.5, max: 3, step: 0.01, default: 1.2 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const at = c01(p.at == null ? 0.5 : p.at);
    const speed = Math.max(0.5, n(p.speed, 1.2));
    const src = x.shot(ctx, w, h);
    const k = c01((prog - at) * speed * 4);
    const open = 1 - x.easeOut(k);
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    if (open > 0.02 && src) {
      const hh = Math.max(2, h * open);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, (h - hh) / 2, w, hh);
      ctx.clip();
      x.blit(ctx, src, 0, 0, w, h);
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 * (1 - open);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, (h - hh) / 2, w, Math.max(1, hh * 0.06));
      ctx.restore();
    }
    if (open <= 0.05) {
      const dotK = c01((k - 0.75) / 0.25);
      const r = Math.max(1, Math.min(w, h) * 0.22 * (1 - dotK));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(2, r * 3));
      grd.addColorStop(0, 'rgba(255,255,255,0.95)');
      grd.addColorStop(0.4, 'rgba(160,220,255,0.4)');
      grd.addColorStop(1, 'rgba(120,200,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (k > 0 && k < 0.55) x.scanlines(ctx, w, h, { alpha: 0.25 * (1 - k), gap: 3 });
    x.vignette(ctx, w, h, { strength: 0.5 });
    if (open > 0.1) x.flash(ctx, w, h, { alpha: 0.04 + 0.03 * Math.sin(t * 30) });
  },
};
