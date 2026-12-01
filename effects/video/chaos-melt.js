const hash = (n) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => 1 - Math.pow(1 - clamp01(v), 2.2);

let shot = null;
function shotCtx(w, h) {
  if (!shot) shot = document.createElement('canvas');
  if (shot.width !== w || shot.height !== h) {
    shot.width = w;
    shot.height = h;
  }
  const g = shot.getContext('2d', { willReadFrequently: true });
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

export default {
  id: 'chaos-melt',
  name: 'Derretendo Tudo',
  category: 'video',
  icon: '🫠',
  description: 'O vídeo inteiro derrete: o quadro escorre para baixo em fatias com ritmos diferentes, forma pingos compridos na borda e fica com brilho de coisa molhada.',
  audioFx: { preset: 'underwater', mix: 0.9, freq: 300 },
  params: [
    { key: 'amount', label: 'Quanto derrete', min: 0.1, max: 1.6, step: 0.01, default: 1 },
    { key: 'slices', label: 'Fatias', min: 8, max: 140, step: 1, default: 56 },
    { key: 'drips', label: 'Pingos', min: 0, max: 1.5, step: 0.01, default: 1 },
    { key: 'gloss', label: 'Brilho molhado', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = clamp01(Number(env.progress) || 0);
    const amount = clamp01(ease(prog * 1.1) * Math.max(0.1, Number(p.amount) || 1) * 1.25);
    if (amount <= 0.002) return;
    const cols = Math.max(8, Math.min(160, Math.round(Number(p.slices) || 56)));
    const colW = w / cols;
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }
    // guarda a cor de baixo de cada coluna (uma leitura só)
    let bottom = null;
    try {
      const strip = g.getImageData(0, Math.max(0, h - 3), w, 1).data;
      bottom = [];
      for (let i = 0; i < cols; i++) {
        const x = Math.min(w - 1, Math.round((i + 0.5) * colW));
        bottom.push([strip[x * 4], strip[x * 4 + 1], strip[x * 4 + 2]]);
      }
    } catch (e) { bottom = null; }

    ctx.save();
    ctx.fillStyle = '#06070a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < cols; i++) {
      const x = i * colW;
      const n = hash(i * 1.37 + 2.1);
      const sag = amount * h * (0.02 + 0.3 * Math.pow(n, 1.7));
      const wob = Math.sin(t * 2.4 + i * 0.55) * amount * h * 0.006;
      ctx.drawImage(shot, x, 0, colW, h, x, sag + wob, colW, h * 1.02);
    }
    // pingos compridos
    const drip = clamp01(p.drips == null ? 1 : (Number(p.drips) || 0));
    if (drip > 0.01) {
      for (let i = 0; i < cols; i++) {
        const n = hash(i * 2.71 + 5.3);
        if (n < 0.45) continue;
        const len = amount * h * (0.04 + 0.22 * n) * drip;
        if (len < 3) continue;
        const x = (i + 0.5) * colW;
        const top = h * (0.62 + 0.2 * hash(i * 9.1));
        const col = bottom ? bottom[i] : [200, 200, 200];
        const grd = ctx.createLinearGradient(x, top, x, top + len);
        grd.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0.95)`);
        grd.addColorStop(0.75, `rgba(${col[0]},${col[1]},${col[2]},0.65)`);
        grd.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(x - colW * 0.36, top);
        ctx.quadraticCurveTo(x - colW * 0.26, top + len * 0.75, x, top + len);
        ctx.quadraticCurveTo(x + colW * 0.26, top + len * 0.75, x + colW * 0.36, top);
        ctx.closePath();
        ctx.fill();
        // gota na ponta
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.9)`;
        ctx.beginPath();
        ctx.ellipse(x, top + len, colW * 0.22, colW * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // brilho de úmido escorrendo
    const gloss = clamp01(Number(p.gloss) || 0);
    if (gloss > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < cols; i += 3) {
        const n = hash(i * 4.3);
        if (n < 0.5) continue;
        const x = i * colW;
        const y = amount * h * 0.5 + ((t * 0.35 + n) % 1) * h * 0.5;
        const grd = ctx.createLinearGradient(x, y - h * 0.05, x, y + h * 0.05);
        grd.addColorStop(0, 'rgba(255,255,255,0)');
        grd.addColorStop(0.5, `rgba(255,255,255,${0.16 * gloss})`);
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(x, y - h * 0.05, colW * 1.4, h * 0.1);
      }
    }
    ctx.restore();
  },
};
