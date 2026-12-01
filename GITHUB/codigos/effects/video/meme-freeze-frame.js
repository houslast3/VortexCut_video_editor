const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const X = () => window.VortexChaos;

export default {
  id: 'meme-freeze-frame',
  name: 'Congelou! (Foto)',
  category: 'video',
  icon: '📸',
  description: 'O vídeo congela num quadro, ganha moldura de foto instantânea, zoom e um clarão de flash. Aquele momento constrangedor eternizado.',
  audioFx: { preset: 'tinny', mix: 0.5, freq: 1400 },
  params: [
    { key: 'zoom', label: 'Zoom', min: 1, max: 2.5, step: 0.01, default: 1.35 },
    { key: 'border', label: 'Moldura', min: 0, max: 0.2, step: 0.005, default: 0.07 },
    { key: 'rotate', label: 'Inclinação', min: -0.3, max: 0.3, step: 0.01, default: 0.04 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const prog = c01(env && env.progress);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const border = Math.min(0.2, Math.max(0, n(p.border, 0.07))) * Math.min(w, h);
    const zoom = Math.max(1, n(p.zoom, 1.35));
    const rot = n(p.rotate, 0.04) * Math.sin(t * 0.8);
    ctx.save();
    ctx.fillStyle = '#0b0b10';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rot);
    ctx.scale(0.94, 0.94);
    ctx.fillStyle = '#fdfaf1';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-w / 2 + border, -h / 2 + border, w - border * 2, h - border * 2 - border * 0.6);
    ctx.clip();
    ctx.filter = 'saturate(1.15) contrast(1.08)';
    ctx.translate(0, -border * 0.3);
    ctx.scale(1 + (zoom - 1) * (0.4 + prog * 0.6), 1 + (zoom - 1) * (0.4 + prog * 0.6));
    x.blit(ctx, src, -w / 2, -h / 2, w, h);
    ctx.filter = 'none';
    ctx.restore();
    ctx.fillStyle = '#2b2b33';
    ctx.font = `600 ${Math.round(Math.min(w, h) * 0.04)}px "Segoe UI", sans-serif`;
    ctx.fillText('instante eternizado', -w / 2 + border, h / 2 - border * 0.35);
    ctx.restore();
    if (prog < 0.18) {
      ctx.save();
      ctx.globalAlpha = (0.18 - prog) * 3;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    x.vignette(ctx, w, h, { strength: 0.45 });
  },
};
