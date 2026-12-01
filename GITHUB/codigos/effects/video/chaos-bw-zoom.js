const hash = (n) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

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
  id: 'chaos-bw-zoom',
  name: 'ZZZOM Preto e Branco Distorcido',
  category: 'video',
  icon: '📺',
  description: 'Puxa um zoom forte no rosto/ponto, deixa tudo preto e branco de contraste alto, enfia um tremor de fita VHS, chuvisco e linhas deslocadas — e o som sai distorcido.',
  audioFx: { preset: 'muffle', mix: 0.85, freq: 900 },
  params: [
    { key: 'centerX', label: 'Ponto X', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'centerY', label: 'Ponto Y', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'zoom', label: 'Zoom', min: 0.5, max: 6, step: 0.01, default: 2.4 },
    { key: 'tear', label: 'Distorção', min: 0, max: 1.5, step: 0.01, default: 0.8 },
    { key: 'noise', label: 'Chuvisco', min: 0, max: 1, step: 0.01, default: 0.35 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const k = clamp01((Number(env.progress) || 0) * 2.4);
    const zoom = 1 + (Math.max(0.2, Number(p.zoom) || 2.4) - 1) * k;
    const px = clamp01(p.centerX == null ? 0.5 : (Number(p.centerX) || 0)) * w;
    const py = clamp01(p.centerY == null ? 0.4 : (Number(p.centerY) || 0)) * h;
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }

    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.filter = 'grayscale(1) contrast(1.45) brightness(0.92)';
    ctx.translate(px, py);
    ctx.rotate(Math.sin(t * 3.1) * 0.02);
    ctx.scale(zoom * (1 + Math.sin(t * 21) * 0.004), zoom);
    ctx.translate(-px, -py);
    try { ctx.drawImage(shot, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.filter = 'none';
    ctx.restore();

    // fatias horizontais deslocadas (fita fodida)
    const tear = clamp01(Number(p.tear) || 0);
    if (tear > 0.01) {
      const slices = 9;
      for (let i = 0; i < slices; i++) {
        if (hash(Math.floor(t * 11) + i * 3.3) < 0.45) continue;
        const sy = (i / slices) * h + hash(i * 7.1) * (h / slices) * 0.5;
        const sh = Math.max(2, (h / slices) * (0.25 + hash(i * 2.3) * 0.7));
        const off = (hash(Math.floor(t * 9) + i * 5.7) - 0.5) * w * 0.09 * tear;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, sy, w, sh);
        ctx.clip();
        ctx.filter = 'grayscale(1) contrast(1.5)';
        try { ctx.drawImage(shot, off, sy, w, sh, 0, sy, w, sh); } catch (e) { /* noop */ }
        ctx.filter = 'none';
        ctx.restore();
      }
    }

    // chuvisco de TV
    const noise = clamp01(Number(p.noise) || 0);
    if (noise > 0.01) {
      ctx.save();
      ctx.globalAlpha = noise * 0.22;
      for (let i = 0; i < 500; i++) {
        const x = hash(i * 1.3 + Math.floor(t * 30) * 0.7) * w;
        const y = hash(i * 3.7 + Math.floor(t * 26) * 1.3) * h;
        const v = hash(i * 5.1) > 0.5 ? 255 : 0;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 1.5);
      }
      ctx.restore();
      // bandas de rolagem
      ctx.save();
      const band = ((t * 0.5) % 1.4 - 0.2) * h;
      const grd = ctx.createLinearGradient(0, band - h * 0.1, 0, band + h * 0.1);
      grd.addColorStop(0, 'rgba(255,255,255,0)');
      grd.addColorStop(0.5, `rgba(255,255,255,${0.12 * noise})`);
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, band - h * 0.1, w, h * 0.2);
      ctx.restore();
    }

    // linhas de varredura + vinheta
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#000';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    ctx.restore();
    ctx.save();
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
