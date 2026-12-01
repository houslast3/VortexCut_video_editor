const hash = (n) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => 1 - Math.pow(1 - clamp01(v), 3);

let shot = null;
function shotCtx(w, h) {
  if (!shot) shot = document.createElement('canvas');
  if (shot.width !== w || shot.height !== h) {
    shot.width = w;
    shot.height = h;
  }
  const g = shot.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

export default {
  id: 'chaos-zoom-punch',
  name: 'Zoom Punch (estoura o som)',
  category: 'video',
  icon: '🔎',
  description: 'Dá um ZOOM exagerado no ponto que você escolher, com tremedeira de câmera, rastro de zoom, linhas de velocidade e clarão. O som de impacto entra junto.',
  audioFx: { preset: 'drive', mix: 0.55 },
  params: [
    { key: 'centerX', label: 'Ponto X', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'centerY', label: 'Ponto Y', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'zoom', label: 'Zoom', min: 0.5, max: 6, step: 0.01, default: 2.2 },
    { key: 'shake', label: 'Tremedeira', min: 0, max: 3, step: 0.01, default: 1 },
    { key: 'delay', label: 'Começa em (s)', min: 0, max: 5, step: 0.01, default: 0.15 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const delay = Math.max(0, Number(p.delay) || 0);
    const k = ease((t - delay) / 0.45);
    if (k <= 0.001) return;
    const zoom = 1 + (Math.max(0.2, Number(p.zoom) || 2.2) - 1) * k;
    const px = clamp01(p.centerX == null ? 0.5 : (Number(p.centerX) || 0)) * w;
    const py = clamp01(p.centerY == null ? 0.4 : (Number(p.centerY) || 0)) * h;
    const shakeAmt = Math.max(0, Number(p.shake) || 0);
    const shake = (1 - k) * Math.min(w, h) * 0.02 * shakeAmt + Math.sin(t * 31) * Math.min(w, h) * 0.0022 * shakeAmt * k;
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }

    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.translate(px, py);
    ctx.rotate(Math.sin(t * 6.2) * 0.008 * shakeAmt * k);
    ctx.scale(zoom, zoom);
    ctx.translate(-px + (hash(Math.floor(t * 60)) - 0.5) * shake, -py + (hash(Math.floor(t * 60) + 3) - 0.5) * shake);
    // 4 passadas = rastro de zoom (motion blur barato)
    for (let i = 3; i >= 0; i--) {
      const s = 1 + i * 0.018 * (zoom - 1);
      ctx.globalAlpha = i === 0 ? 1 : 0.22;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(s, s);
      ctx.translate(-px, -py);
      try { ctx.drawImage(shot, 0, 0, w, h); } catch (e) { /* noop */ }
      ctx.restore();
    }
    ctx.restore();

    // linhas de velocidade saindo do ponto
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 34; i++) {
      const a = hash(i * 3.7) * Math.PI * 2 + t * 0.15;
      const r0 = Math.min(w, h) * (0.2 + hash(i * 5.1) * 0.5);
      const r1 = Math.min(w, h) * (0.7 + hash(i * 9.3) * 0.7);
      ctx.globalAlpha = 0.1 + 0.25 * k;
      ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0022);
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(a) * r0, py + Math.sin(a) * r0);
      ctx.lineTo(px + Math.cos(a) * r1, py + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();

    // clarão do impacto (bem curto)
    if (t - delay < 0.12) {
      const f = 1 - Math.max(0, t - delay) / 0.12;
      ctx.save();
      ctx.globalAlpha = 0.85 * f;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    // borda escura pulsando
    ctx.save();
    const vig = ctx.createRadialGradient(px, py, Math.min(w, h) * 0.15, px, py, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${0.35 + 0.25 * k})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
