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
  id: 'chaos-echo-last-word',
  name: 'Eco da Última Palavra (vida preto)',
  category: 'video',
  icon: '🔇',
  description: 'Dá ZOOM, congela, repete o ECO da última palavra e o vídeo morre em PRETO. Dramático e cômico.',
  audioFx: { preset: 'echo', mix: 0.55, time: 0.24, feedback: 0.45 },
  params: [
    { key: 'centerX', label: 'Ponto X', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'centerY', label: 'Ponto Y', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'zoom', label: 'Zoom', min: 1, max: 5, step: 0.01, default: 2.4 },
    { key: 'blackAt', label: 'Vira preto em (% do clipe)', min: 0.2, max: 0.9, step: 0.01, default: 0.55 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = clamp01(Number(env.progress) || 0);
    const blackAt = clamp01(Number(p.blackAt) || 0.55);
    const zoom = Math.max(1, Number(p.zoom) || 2.4);
    const px = clamp01(p.centerX == null ? 0.5 : Number(p.centerX)) * w;
    const py = clamp01(p.centerY == null ? 0.4 : Number(p.centerY)) * h;
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }

    const k = ease(Math.min(1, prog / Math.max(0.01, blackAt)));
    const z = 1 + (zoom - 1) * k;

    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(px, py);
    ctx.scale(z, z);
    ctx.translate(-px, -py);
    ctx.globalAlpha = prog < blackAt ? 1 : Math.max(0, 1 - (prog - blackAt) / 0.12);
    try { ctx.drawImage(shot, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.restore();

    // anéis de eco
    if (prog >= blackAt * 0.6) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const life = clamp01((prog - blackAt * 0.6) / 0.4);
      for (let i = 0; i < 5; i++) {
        const r = Math.min(w, h) * (0.12 + i * 0.12) * (0.5 + life * 0.7);
        ctx.globalAlpha = (1 - life) * (0.5 - i * 0.08);
        ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : '#9fd4ff';
        ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.004);
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * 0.7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // fade para preto
    if (prog >= blackAt) {
      const f = clamp01((prog - blackAt) / 0.18);
      ctx.save();
      ctx.globalAlpha = f;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  },
};
