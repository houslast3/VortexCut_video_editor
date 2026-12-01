const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-3d-tilt',
  name: 'Quadro Inclinado 3D',
  category: 'video',
  icon: '📐',
  description: 'A tela ganha perspectiva e tomba no espaço, como um cartaz voando, com sombra, moldura e brilho passando por cima.',
  audioFx: { preset: 'flanger', mix: 0.35 },
  params: [
    { key: 'tilt', label: 'Inclinação', min: 0, max: 40, step: 1, default: 22 },
    { key: 'skew', label: 'Torção', min: -0.4, max: 0.4, step: 0.01, default: 0.16 },
    { key: 'light', label: 'Brilho', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const tilt = Math.min(0.7, (n(p.tilt, 22) * Math.PI) / 180) + Math.sin(t * 0.9) * 0.03;
    const skew = n(p.skew, 0.16);
    const scale = 0.84;
    ctx.save();
    ctx.fillStyle = '#08070c';
    ctx.fillRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
    bg.addColorStop(0, 'rgba(60,55,90,0.9)');
    bg.addColorStop(1, 'rgba(4,4,8,0.95)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2 + Math.sin(t * 1.6) * h * 0.02);
    ctx.rotate(tilt * 0.32);
    ctx.transform(scale, 0, scale * (skew + Math.sin(tilt) * 0.18), scale * 0.94, 0, 0);
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = Math.min(w, h) * 0.06;
    ctx.fillStyle = '#000';
    ctx.fillRect(-w / 2 + 4, -h / 2 + 6, w - 8, h - 12);
    x.blit(ctx, src, -w / 2, -h / 2, w, h);
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(3, Math.min(w, h) * 0.012);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.rect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
    ctx.stroke();
    const light = Math.max(0, n(p.light, 0.5));
    if (light > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      const lx = ((t * 0.45) % 1.4 - 0.2) * w;
      const grd = ctx.createLinearGradient(lx, 0, lx + w * 0.25, h);
      grd.addColorStop(0, 'rgba(255,255,255,0)');
      grd.addColorStop(0.5, `rgba(255,255,255,${0.16 * light})`);
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.4 });
  },
};
