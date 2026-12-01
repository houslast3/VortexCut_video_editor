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
  id: 'chaos-sad',
  name: 'Cena Triste de Comédia',
  category: 'video',
  icon: '🌧️',
  description: 'Deixa a cena azulada e dessaturada, empurra um zoom lento de novela, joga chuva e gotas escorrendo pela tela. Melodrama exagerado com musiquinha triste.',
  audioFx: { preset: 'reverb', mix: 0.4, decay: 3.4, seconds: 3.4, tone: 2500 },
  params: [
    { key: 'rain', label: 'Chuva', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'blue', label: 'Azulão triste', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'zoom', label: 'Zoom de novela', min: 0, max: 0.5, step: 0.005, default: 0.08 },
    { key: 'tears', label: 'Gotas escorrendo', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = clamp01(Number(env.progress) || 0);
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }
    const zoom = 1 + Math.max(0, Number(p.zoom) || 0) * prog;
    const bob = Math.sin(t * 1.4) * Math.min(w, h) * 0.002;

    ctx.save();
    ctx.fillStyle = '#0a1018';
    ctx.fillRect(0, 0, w, h);
    ctx.filter = 'grayscale(0.85) brightness(0.9) contrast(1.05)';
    ctx.translate(w / 2, h / 2 + bob);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);
    try { ctx.drawImage(shot, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.filter = 'none';
    ctx.restore();

    // tinta azul melancólica
    const blue = clamp01(Number(p.blue) || 0);
    if (blue > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'color';
      ctx.globalAlpha = blue * 0.75;
      ctx.fillStyle = '#3f6ea8';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = blue * 0.25;
      ctx.fillStyle = '#22364f';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // chuva
    const rain = Math.max(0, Number(p.rain) || 0);
    if (rain > 0.01) {
      ctx.save();
      ctx.strokeStyle = 'rgba(190,215,240,0.55)';
      ctx.lineCap = 'round';
      const drops = Math.round(140 * rain);
      for (let i = 0; i < drops; i++) {
        const sp = 0.7 + hash(i * 3.1) * 0.9;
        const x = hash(i * 1.7) * w + Math.sin(t + i) * w * 0.004;
        const y = ((t * sp * 0.9 + hash(i * 5.3)) % 1.15) * h * 1.2 - h * 0.1;
        const len = h * (0.03 + hash(i * 7.7) * 0.06);
        ctx.globalAlpha = 0.25 + hash(i * 9.1) * 0.5;
        ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0016);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.12, y + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // gotas escorrendo na "lente"
    const tears = Math.max(0, Number(p.tears) || 0);
    if (tears > 0.01) {
      ctx.save();
      const n = Math.round(8 + 12 * tears);
      for (let i = 0; i < n; i++) {
        const x = hash(i * 2.7) * w;
        const sp = 0.12 + hash(i * 4.3) * 0.2;
        const y = ((t * sp + hash(i * 6.1)) % 1.1) * h;
        const r = Math.min(w, h) * (0.008 + hash(i * 8.3) * 0.02) * tears;
        ctx.globalAlpha = 0.32;
        const grd = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r * 2.2);
        grd.addColorStop(0, 'rgba(235,245,255,0.9)');
        grd.addColorStop(0.55, 'rgba(190,220,250,0.35)');
        grd.addColorStop(1, 'rgba(190,220,250,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 0.9, r * 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.ellipse(x - r * 0.3, y - r * 0.7, r * 0.22, r * 0.4, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // vinheta pesada + leve pulso de suspiro
    ctx.save();
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,6,12,0.55)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
