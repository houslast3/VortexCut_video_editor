const hash = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => 1 - Math.pow(1 - clamp01(v), 3);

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
  id: 'chaos-zoom-deep-voice',
  name: 'Zoom + Voz Grossa',
  category: 'video',
  icon: '🔊',
  description: 'ZOOM exagerado no ponto escolhido com tremedeira e clarão; o áudio original fica GROSSO (pitch down).',
  audioFx: { preset: 'muffle', mix: 0.9, freq: 420 },
  params: [
    { key: 'centerX', label: 'Ponto X', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'centerY', label: 'Ponto Y', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'zoom', label: 'Zoom', min: 1, max: 6, step: 0.01, default: 2.6 },
    { key: 'delay', label: 'Começa em (s)', min: 0, max: 5, step: 0.01, default: 0.1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const delay = Math.max(0, Number(p.delay) || 0);
    const k = ease((t - delay) / 0.4);
    if (k <= 0.001) return;
    const zoom = 1 + (Math.max(1, Number(p.zoom) || 2.6) - 1) * k;
    const px = clamp01(p.centerX == null ? 0.5 : Number(p.centerX)) * w;
    const py = clamp01(p.centerY == null ? 0.4 : Number(p.centerY)) * h;
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(px, py);
    ctx.scale(zoom, zoom);
    ctx.translate(-px, -py);
    try { ctx.drawImage(shot, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.restore();
    // vinheta escura pulsando
    ctx.save();
    const vig = ctx.createRadialGradient(px, py, Math.min(w, h) * 0.15, px, py, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${0.4 + 0.25 * k})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    // clarão curto
    if (t - delay < 0.1) {
      const f = 1 - (t - delay) / 0.1;
      ctx.save();
      ctx.globalAlpha = 0.7 * f;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  },
};