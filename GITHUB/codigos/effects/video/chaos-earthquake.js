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
  id: 'chaos-earthquake',
  name: 'Terremoto (Tela Rachando)',
  category: 'video',
  icon: '🌋',
  description: 'O chão treme: tremor forte, rachaduras abrindo na tela, poeira caindo e clarões de impacto. Quanto mais tempo, pior fica.',
  audioFx: { preset: 'reverb', mix: 0.5, decay: 1.6, seconds: 1.8, tone: 2600 },
  params: [
    { key: 'intensity', label: 'Força', min: 0, max: 2.5, step: 0.01, default: 1.1 },
    { key: 'cracks', label: 'Rachaduras', min: 0, max: 1, step: 0.01, default: 0.8 },
    { key: 'dust', label: 'Poeira', min: 0, max: 1, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, num(env && env.localTime));
    const power = clamp01(num(p.intensity, 1.1) / 1.5) + 0.2;
    const src = grab(ctx, w, h);
    if (!src) return;
    const amp = Math.min(w, h) * 0.045 * power;
    const jolt = Math.pow(Math.max(0, Math.sin(t * 7.3)), 18) + (hash(Math.floor(t * 3)) > 0.88 ? 0.6 : 0);
    const sx = (hash(Math.floor(t * 42)) - 0.5) * amp * (1 + jolt * 2.4);
    const sy = (hash(Math.floor(t * 42) + 11) - 0.5) * amp * (1 + jolt * 2.4);

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.rotate((hash(Math.floor(t * 24)) - 0.5) * 0.012 * power);
    ctx.scale(1.07 + jolt * 0.03, 1.07 + jolt * 0.03);
    ctx.translate(-w / 2, -h / 2);
    try { ctx.drawImage(src, 0, 0, w, h); } catch (e) { /* sem snapshot */ }
    ctx.restore();

    // rachaduras descendo pela tela
    const cracks = clamp01(num(p.cracks, 0.8));
    if (cracks > 0.01) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let c = 0; c < 5; c++) {
        let x = w * (0.08 + hash(c * 3.7 + 1) * 0.84);
        let y = hash(c * 5.1) > 0.5 ? 0 : h;
        const dir = y === 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 9; s++) {
          x += (hash(c * 7.1 + s * 2.3) - 0.5) * w * 0.1;
          y += dir * h * (0.06 + hash(c * 3.3 + s) * 0.05);
          ctx.lineTo(Math.max(-w, Math.min(w * 2, x)), Math.max(-h, Math.min(h * 2, y)));
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.lineWidth = Math.max(1.5, w * 0.007 * cracks);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = Math.max(1, w * 0.002);
        ctx.stroke();
      }
      ctx.restore();
    }

    // poeira caindo
    const dust = clamp01(num(p.dust, 1));
    if (dust > 0.01) {
      ctx.save();
      for (let i = 0; i < Math.round(90 * dust); i++) {
        const life = (t * (0.35 + hash(i * 3.1) * 0.5) + hash(i * 7.7)) % 1;
        const x = (hash(i * 9.1) * w + Math.sin(t * 2 + i) * w * 0.01);
        const y = h * (0.15 + life * 0.85);
        const r = Math.max(1, Math.min(w, h) * (0.002 + hash(i * 5.3) * 0.004));
        ctx.globalAlpha = (1 - life) * 0.5 * dust;
        ctx.fillStyle = '#d9c9a8';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (jolt > 0.8) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, 0.25 * power);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  },
};
