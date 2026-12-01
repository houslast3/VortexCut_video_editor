const hash = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

let snap = null;
function grab(ctx, w, h) {
  if (!ctx || !ctx.canvas) return null;
  try {
    if (!snap) snap = document.createElement('canvas');
    if (snap.width !== w || snap.height !== h) { snap.width = w; snap.height = h; }
    const g = snap.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.drawImage(ctx.canvas, 0, 0, w, h);
    return snap;
  } catch (e) { return null; }
}

export default {
  id: 'chaos-warp',
  name: 'Velocidade Máxima (Warp)',
  category: 'video',
  icon: '🚀',
  description: 'A câmera dispara para dentro da cena: zoom contínuo, estrelas passando em velocidade, rastro de cor e túnel escuro. Como entrar em outro universo.',
  audioFx: { preset: 'warp', mix: 0.7 },
  params: [
    { key: 'speed', label: 'Velocidade', min: 0.2, max: 3, step: 0.01, default: 1.3 },
    { key: 'stars', label: 'Estrelas', min: 0, max: 1.5, step: 0.01, default: 1 },
    { key: 'trail', label: 'Rastro de cor', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, num(env && env.localTime));
    const prog = clamp01(env && env.progress);
    const speed = Math.max(0.2, num(p.speed, 1.3));
    const cx = w / 2;
    const cy = h / 2;
    const src = grab(ctx, w, h);
    if (!src) return;

    const zoom = 1 + prog * 1.5 * speed + Math.pow(prog, 3) * 1.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(prog * 0.12);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);
    try { ctx.drawImage(src, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.restore();

    // rastro cromático
    const trail = clamp01(num(p.trail, 0.6));
    if (trail > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16 * trail;
      try {
        ctx.drawImage(src, -w * 0.008 * trail, 0, w, h);
        ctx.drawImage(src, w * 0.008 * trail, 0, w, h);
      } catch (e) { /* noop */ }
      ctx.restore();
    }

    // estrelas voando para fora
    const stars = Math.max(0, num(p.stars, 1));
    if (stars > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < Math.round(120 * stars); i++) {
        const life = (t * (0.8 + hash(i * 3.1) * 1.6) * speed + hash(i * 7.7)) % 1;
        const a = hash(i * 2.7) * Math.PI * 2;
        const rr = Math.pow(life, 2) * Math.max(w, h) * 0.75;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr * 0.7;
        const len = Math.max(2, Math.min(w, h) * 0.03 * life * speed);
        ctx.globalAlpha = 0.25 + life * 0.7;
        ctx.strokeStyle = i % 6 === 0 ? '#9bf6ff' : '#ffffff';
        ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.002);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - Math.cos(a) * len, y - Math.sin(a) * len * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }

    // túnel
    ctx.save();
    const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * (0.1 + prog * 0.1), cx, cy, Math.max(w, h) * 0.7);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${0.35 + prog * 0.35})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
