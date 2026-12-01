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
  id: 'chaos-tornado',
  name: 'Tornado (Imagem Rodando)',
  category: 'video',
  icon: '🌪️',
  description: 'Um tornado pega o vídeo: a imagem ondula em faixas girando, detritos voam em espiral e a tela inteira é sugada pelo redemoinho.',
  audioFx: { preset: 'flanger', mix: 0.6, rate: 0.8 },
  params: [
    { key: 'power', label: 'Força do vento', min: 0.2, max: 2.5, step: 0.01, default: 1.1 },
    { key: 'debris', label: 'Detritos', min: 0, max: 1.5, step: 0.01, default: 1 },
    { key: 'spin', label: 'Giro', min: 0.2, max: 3, step: 0.01, default: 1.1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, num(env && env.localTime));
    const power = Math.max(0.2, num(p.power, 1.1));
    const spin = Math.max(0.2, num(p.spin, 1.1));
    const src = grab(ctx, w, h);
    if (!src) return;

    // faixas horizontais deslocadas: a imagem "derrete" em espiral
    const bands = 48;
    const bh = h / bands;
    const lean = Math.sin(t * 0.9) * 0.05;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(lean * spin);
    ctx.scale(1.1, 1.1);
    ctx.translate(-w / 2, -h / 2);
    for (let i = 0; i < bands; i++) {
      const y = i * bh;
      const dx = Math.sin(y * 0.03 + t * 5.2 * spin) * w * 0.03 * power
        + Math.sin(t * 2.4 + i * 0.6) * w * 0.006 * power;
      try { ctx.drawImage(src, 0, y, w, bh + 1, dx, y, w, bh + 1); } catch (e) { break; }
    }
    ctx.restore();

    // detritos girando
    const debris = Math.max(0, num(p.debris, 1));
    if (debris > 0.01) {
      ctx.save();
      for (let i = 0; i < Math.round(55 * debris); i++) {
        const a = hash(i * 3.1) * Math.PI * 2 + t * (1.5 + hash(i) * 2.2) * spin;
        const rr = Math.max(w, h) * (0.12 + hash(i * 5.7) * 0.55);
        const x = w / 2 + Math.cos(a) * rr;
        const y = h / 2 + Math.sin(a) * rr * 0.5 + Math.sin(t * 2 + i) * h * 0.06;
        const sz = Math.max(1.5, Math.min(w, h) * (0.006 + hash(i * 7.3) * 0.012));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a * 2 + t);
        ctx.globalAlpha = 0.55 + 0.35 * hash(i * 9.1);
        ctx.fillStyle = i % 3 === 0 ? '#e8dcc0' : (i % 3 === 1 ? '#a89a7a' : '#5c4a2e');
        ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
        ctx.restore();
      }
      ctx.restore();
    }

    // linhas de vento
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = Math.max(1, w * 0.0025);
    for (let i = 0; i < 22; i++) {
      const y = (hash(i * 4.3) * h + t * h * 0.5 * (0.4 + hash(i))) % h;
      const x0 = (hash(i * 7.7) * w - t * w * 0.6) % w;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + w * 0.18, y);
      ctx.stroke();
    }
    ctx.restore();

    // vinheta escura
    ctx.save();
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
