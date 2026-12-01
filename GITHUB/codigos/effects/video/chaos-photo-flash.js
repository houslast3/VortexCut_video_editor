const hash = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

let shot = null;
function shotCtx(w, h) {
  if (!shot) shot = document.createElement('canvas');
  if (shot.width !== w || shot.height !== h) { shot.width = w; shot.height = h; }
  const g = shot.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

export default {
  id: 'chaos-photo-flash',
  name: 'Flashes Fotográficos',
  category: 'video',
  icon: '📸',
  description: 'Rajada de flashes de câmera fotográfica: estouro de luz branca, vinheta escura, tremedeira e som de obturador.',
  audioFx: { preset: 'tinny', mix: 0.7 },
  params: [
    { key: 'rate', label: 'Flashes por segundo', min: 0.5, max: 6, step: 0.1, default: 2.2 },
    { key: 'intensity', label: 'Intensidade', min: 0.2, max: 2, step: 0.01, default: 1.2 },
    { key: 'shake', label: 'Tremedeira', min: 0, max: 2, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const rate = Math.max(0.2, Number(p.rate) || 2.2);
    const intensity = Math.max(0.1, Number(p.intensity) || 1.2);
    const shake = Math.max(0, Number(p.shake) || 0);
    const period = 1 / rate;
    const phase = (t % period) / period;
    const flash = Math.pow(1 - phase, 6);
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }

    const sx = (hash(Math.floor(t * rate) + 1) - 0.5) * Math.min(w, h) * 0.012 * shake;
    const sy = (hash(Math.floor(t * rate) + 2) - 0.5) * Math.min(w, h) * 0.012 * shake;

    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(sx, sy);
    try { ctx.drawImage(shot, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.restore();

    // flash branco
    if (flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, flash * intensity);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // vinheta de câmera
    ctx.save();
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${0.5 + 0.2 * flash})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // marca de câmera no canto
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#ff3333';
    ctx.beginPath();
    ctx.arc(w * 0.92, h * 0.08, Math.max(3, Math.min(w, h) * 0.012), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};
