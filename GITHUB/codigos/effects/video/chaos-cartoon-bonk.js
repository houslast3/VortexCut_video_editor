const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeIn = (v) => v * v * v;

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
  id: 'chaos-cartoon-bonk',
  name: 'Marreta de Desenho (BONK!)',
  category: 'video',
  icon: '🔨',
  description: 'Uma marreta gigante de desenho animado desce e acerta a tela: tremor, estrelas girando, "BONK!" em letras de gibi e zoom no impacto.',
  audioFx: { preset: 'drive', mix: 0.5 },
  params: [
    { key: 'size', label: 'Tamanho da marreta', min: 0.4, max: 2, step: 0.01, default: 1.2 },
    { key: 'hitAt', label: 'Bate em (% do clipe)', min: 0.15, max: 0.85, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, num(env && env.localTime));
    const prog = clamp01(env && env.progress);
    const hitAt = Math.max(0.1, Math.min(0.9, num(p.hitAt, 0.5)));
    const size = Math.max(0.3, num(p.size, 1.2));
    const before = clamp01(prog / hitAt);
    const after = clamp01((prog - hitAt) / Math.max(0.05, 1 - hitAt));
    const impact = prog >= hitAt ? Math.max(0, 1 - after * 2.6) : 0;
    const cx = w / 2;
    const cy = h / 2;
    const src = grab(ctx, w, h);
    if (!src) return;

    // tela reage ao impacto
    ctx.save();
    const shake = impact * Math.min(w, h) * 0.05;
    const jx = Math.sin(t * 91.7) * shake;
    const jy = Math.cos(t * 77.3) * shake;
    ctx.translate(cx + jx, cy + jy);
    ctx.scale(1 + impact * 0.12, 1 + impact * 0.12);
    ctx.translate(-cx, -cy);
    try { ctx.drawImage(src, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.restore();

    // marreta
    const drop = prog >= hitAt ? Math.max(0, 1 - after * 3) : easeIn(before);
    const hy = cy - h * (1.05 * (1 - drop));
    const rot = prog >= hitAt ? 0 : -0.55 * (1 - drop);
    ctx.save();
    ctx.translate(cx, hy);
    ctx.rotate(rot);
    ctx.scale(size, size);
    // cabo
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(-w * 0.018, -h * 0.34, w * 0.036, h * 0.34);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-w * 0.018, -h * 0.34, w * 0.012, h * 0.34);
    // cabeça da marreta
    ctx.fillStyle = '#4a4f57';
    ctx.fillRect(-w * 0.13, -h * 0.05, w * 0.26, h * 0.14);
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(-w * 0.13, -h * 0.05, w * 0.26, h * 0.05);
    ctx.strokeStyle = '#1f2329';
    ctx.lineWidth = Math.max(1, w * 0.006);
    if (typeof ctx.strokeRect === 'function') ctx.strokeRect(-w * 0.13, -h * 0.05, w * 0.26, h * 0.14);
    ctx.restore();

    // estrelas + BONK
    if (prog >= hitAt && after < 0.9) {
      const k = Math.max(0, 1 - after);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalAlpha = k;
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + after * 3;
        const rr = Math.min(w, h) * (0.2 + after * 0.35);
        const sx = Math.cos(a) * rr;
        const sy = Math.sin(a) * rr * 0.7;
        const s = Math.min(w, h) * 0.035 * k;
        ctx.beginPath();
        ctx.moveTo(sx, sy - s);
        ctx.lineTo(sx + s * 0.35, sy - s * 0.3);
        ctx.lineTo(sx + s, sy);
        ctx.lineTo(sx + s * 0.35, sy + s * 0.3);
        ctx.lineTo(sx, sy + s);
        ctx.lineTo(sx - s * 0.35, sy + s * 0.3);
        ctx.lineTo(sx - s, sy);
        ctx.lineTo(sx - s * 0.35, sy - s * 0.3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.font = `900 ${Math.max(18, w * 0.12)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, w * 0.012);
      ctx.strokeStyle = '#111';
      ctx.strokeText('BONK!', 0, -h * 0.22);
      ctx.fillStyle = '#fff';
      ctx.fillText('BONK!', 0, -h * 0.22);
      ctx.restore();
    }
  },
};
