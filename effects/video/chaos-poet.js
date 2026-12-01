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
  id: 'chaos-poet',
  name: 'Calado é um Poeta (cores antigas)',
  category: 'video',
  icon: '📜',
  description: 'Visual de poeta: sépia, grão de filme, vinheta pesada, zoom lento de novela e reverb no áudio original. Quem cala é poeta.',
  audioFx: { preset: 'reverb', mix: 0.5, decay: 3, seconds: 3.2, tone: 4500 },
  params: [
    { key: 'sepia', label: 'Sépia', min: 0, max: 1, step: 0.01, default: 0.75 },
    { key: 'grain', label: 'Grão', min: 0, max: 1, step: 0.01, default: 0.45 },
    { key: 'zoom', label: 'Zoom lento', min: 0, max: 0.4, step: 0.005, default: 0.12 },
    { key: 'vignette', label: 'Vinheta', min: 0, max: 1, step: 0.01, default: 0.7 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = clamp01(Number(env.progress) || 0);
    const sepia = clamp01(Number(p.sepia) || 0);
    const grain = clamp01(Number(p.grain) || 0);
    const zoom = 1 + Math.max(0, Number(p.zoom) || 0) * prog;
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }

    ctx.save();
    ctx.fillStyle = '#1a140c';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);
    ctx.filter = `sepia(${sepia}) contrast(1.05) brightness(0.95)`;
    try { ctx.drawImage(shot, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.filter = 'none';
    ctx.restore();

    // grão
    if (grain > 0.01) {
      ctx.save();
      const n = Math.round(Math.min(w * h * 0.02, 1800) * grain);
      for (let i = 0; i < n; i++) {
        const x = hash(i * 1.7 + t * 3) * w;
        const y = hash(i * 3.1 + t * 5) * h;
        const a = hash(i * 5.9) * 0.35 * grain;
        ctx.globalAlpha = a;
        ctx.fillStyle = hash(i * 7.3) > 0.5 ? '#fff' : '#000';
        ctx.fillRect(x, y, 1, 1);
      }
      ctx.restore();
    }

    // vinheta
    const vig = clamp01(Number(p.vignette) || 0);
    if (vig > 0.01) {
      ctx.save();
      const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.78);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, `rgba(20,12,4,${0.75 * vig})`);
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  },
};
