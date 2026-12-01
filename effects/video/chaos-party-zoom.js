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
  id: 'chaos-party-zoom',
  name: 'Festa: Luz Pisca e Zoom na Cara',
  category: 'video',
  icon: '🪩',
  description: 'Festa exagerada: luz estroboscópica no ritmo, zoom pulsante no centro/cara, confete colorido e troca de cor. Música da festa entra junto.',
  audioFx: { preset: 'flanger', mix: 0.55 },
  params: [
    { key: 'bpm', label: 'Ritmo (BPM)', min: 60, max: 200, step: 1, default: 128 },
    { key: 'zoom', label: 'Zoom no ritmo', min: 0, max: 1.5, step: 0.01, default: 0.7 },
    { key: 'strobe', label: 'Luz pisca', min: 0, max: 1, step: 0.01, default: 0.9 },
    { key: 'confetti', label: 'Confete', min: 0, max: 2, step: 0.01, default: 1.2 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const bpm = Math.max(40, Number(p.bpm) || 128);
    const beat = (t * bpm) / 60;
    const phase = beat - Math.floor(beat);
    const pulse = Math.pow(1 - phase, 2);
    const zoom = 1 + Math.max(0, Number(p.zoom) || 0) * pulse;
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }

    // cor de fundo pulsando
    const hue = (t * 60) % 360;
    ctx.save();
    ctx.fillStyle = `hsla(${hue}, 85%, 50%, ${0.12 + 0.18 * pulse})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // zoom
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);
    ctx.globalAlpha = 0.92;
    try { ctx.drawImage(shot, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.restore();

    // estroboscópio
    const strobe = clamp01(Number(p.strobe) || 0);
    if (strobe > 0.01 && phase < 0.08) {
      ctx.save();
      ctx.globalAlpha = strobe * 0.85;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // confete
    const conf = Math.max(0, Number(p.confetti) || 0);
    if (conf > 0.01) {
      ctx.save();
      const n = Math.round(90 * conf);
      for (let i = 0; i < n; i++) {
        const a = hash(i * 2.7) * Math.PI * 2;
        const sp = Math.min(w, h) * (0.15 + hash(i * 4.3) * 0.7) * (0.3 + pulse * 0.7);
        const x = w / 2 + Math.cos(a + t * 0.6) * sp;
        const y = h / 2 + Math.sin(a + t * 0.6) * sp + t * 30 * (hash(i) - 0.5);
        const sz = Math.max(1.5, Math.min(w, h) * 0.012);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * 4 + i);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = `hsl(${(i * 37) % 360}, 90%, 60%)`;
        ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
        ctx.restore();
      }
      ctx.restore();
    }

    // vinheta colorida
    ctx.save();
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${0.35 + 0.2 * pulse})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
