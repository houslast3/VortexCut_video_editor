const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-thermal',
  name: 'Câmera Térmica',
  category: 'video',
  icon: '🌡️',
  description: 'Modo predador: tudo vira manchas de calor, do azul gelado ao branco fervendo, com HUD de mira e temperatura falsa.',
  audioFx: { preset: 'underwater', mix: 0.6, freq: 900 },
  params: [
    { key: 'heat', label: 'Calor', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'hud', label: 'HUD', min: 0, max: 1, step: 0.01, default: 1 },
    { key: 'scan', label: 'Varredura', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const heat = Math.max(0, n(p.heat, 1));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    ctx.save();
    ctx.filter = `grayscale(1) contrast(${(1.8 + heat * 0.9).toFixed(2)}) brightness(${(0.95 + heat * 0.15).toFixed(2)})`;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    x.blit(ctx, src, 0, 0, w, h);
    ctx.filter = 'none';
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    const map = ctx.createLinearGradient(0, h, w, 0);
    map.addColorStop(0, '#001b6b');
    map.addColorStop(0.32, '#7a00b8');
    map.addColorStop(0.58, '#ff2d00');
    map.addColorStop(0.82, '#ffb300');
    map.addColorStop(1, '#fffbd0');
    ctx.fillStyle = map;
    ctx.globalAlpha = 0.95;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#0a0f1f';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    const scan = Math.max(0, n(p.scan, 0.6));
    if (scan > 0.01) {
      const sy = ((t * 0.5) % 1) * h;
      ctx.save();
      ctx.globalAlpha = 0.5 * scan;
      ctx.fillStyle = '#9dffcf';
      ctx.fillRect(0, sy, w, 2);
      ctx.globalAlpha = 0.12 * scan;
      ctx.fillRect(0, sy - h * 0.08, w, h * 0.08);
      ctx.restore();
    }
    if (n(p.hud, 1) > 0.01) {
      ctx.save();
      ctx.strokeStyle = 'rgba(180,255,220,0.7)';
      ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.003);
      const cw = w * 0.16;
      const chh = h * 0.22;
      const cx = w / 2;
      const cy = h / 2;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * cw, cy + sy * chh - sy * chh * 0.3);
        ctx.lineTo(cx + sx * cw, cy + sy * chh);
        ctx.lineTo(cx + sx * cw - sx * cw * 0.3, cy + sy * chh);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(w, h) * 0.06, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(180,255,220,0.85)';
      ctx.font = `700 ${Math.round(Math.min(w, h) * 0.05)}px "Courier New", monospace`;
      ctx.fillText('REC ●', w * 0.04, h * 0.1);
      ctx.fillText('T ' + (30 + Math.sin(t * 2) * 4 + heat * 2).toFixed(1) + '°C', w * 0.04, h * 0.94);
      ctx.restore();
    }
    x.vignette(ctx, w, h, { strength: 0.5 });
  },
};
