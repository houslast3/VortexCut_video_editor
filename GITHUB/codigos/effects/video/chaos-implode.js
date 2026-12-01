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
  id: 'chaos-implode',
  name: 'Implosão (Suga Tudo e Explode)',
  category: 'video',
  icon: '🌀',
  description: 'O vídeo inteiro é sugado para o centro girando, some num ponto e EXPLODE de volta em detritos e anel de choque.',
  audioFx: { preset: 'underwater', mix: 0.9, freq: 380 },
  params: [
    { key: 'power', label: 'Sucção', min: 0.2, max: 2.5, step: 0.01, default: 1.2 },
    { key: 'debris', label: 'Detritos', min: 0, max: 1.5, step: 0.01, default: 1 },
    { key: 'boomAt', label: 'Explode em (% do clipe)', min: 0.35, max: 0.92, step: 0.01, default: 0.68 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, num(env && env.localTime));
    const prog = clamp01(env && env.progress);
    const power = Math.max(0.2, num(p.power, 1.2));
    const boomAt = Math.max(0.2, Math.min(0.95, num(p.boomAt, 0.68)));
    const pull = clamp01(prog / boomAt);
    const collapse = pull * pull;
    const boom = clamp01((prog - boomAt) / Math.max(0.05, 1 - boomAt));
    const src = grab(ctx, w, h);
    if (!src) return;
    const cx = w / 2;
    const cy = h / 2;

    // vórtice antes de colapsar
    ctx.save();
    ctx.globalAlpha = 0.28 * (1 - collapse);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(150,120,255,0.9)';
    ctx.lineWidth = Math.max(1, w * 0.004);
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      for (let a = 0; a <= 30; a++) {
        const rr = (a / 30) * Math.max(w, h) * 0.55 * (1 - collapse * 0.7);
        const ang = a * 0.42 + t * 3 * power + i * 1.2;
        const x = cx + Math.cos(ang) * rr;
        const y = cy + Math.sin(ang) * rr * 0.72;
        if (a) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    if (boom < 0.99) {
      const scale = Math.max(0.03, 1 - 0.97 * collapse);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(collapse * 2.4 * power);
      ctx.scale(scale, scale);
      ctx.globalAlpha = 1 - 0.25 * collapse;
      try { ctx.drawImage(src, -w / 2, -h / 2, w, h); } catch (e) { /* noop */ }
      ctx.restore();
    }

    if (boom > 0.001) {
      const e = 1 - Math.pow(1 - boom, 2);
      // clarão
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, 0.85 * (1 - boom));
      const flash = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * (0.15 + e * 0.6));
      flash.addColorStop(0, 'rgba(255,255,240,1)');
      flash.addColorStop(0.5, 'rgba(255,160,60,0.7)');
      flash.addColorStop(1, 'rgba(255,40,0,0)');
      ctx.fillStyle = flash;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(w, h) * (0.15 + e * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // anel de choque
      ctx.save();
      ctx.globalAlpha = Math.max(0, 0.8 * (1 - boom));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, w * 0.012 * (1 - boom));
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * 0.55 * e, h * 0.4 * e, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // detritos voltando
      const debris = Math.max(0, num(p.debris, 1));
      ctx.save();
      for (let i = 0; i < Math.round(70 * debris); i++) {
        const a = hash(i * 2.7) * Math.PI * 2;
        const sp = Math.min(w, h) * (0.15 + hash(i * 4.3) * 0.95) * e;
        const x = cx + Math.cos(a) * sp;
        const y = cy + Math.sin(a) * sp * 0.85 + Math.min(w, h) * 0.25 * e * e;
        const sz = Math.max(1.5, Math.min(w, h) * 0.012 * (0.5 + hash(i)));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a + boom * 5);
        ctx.globalAlpha = Math.max(0, 1 - boom * 0.85);
        ctx.fillStyle = i % 4 === 0 ? '#ffffff' : (i % 4 === 1 ? '#ffb347' : (i % 4 === 2 ? '#7c5cff' : '#ff5b2e'));
        ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
        ctx.restore();
      }
      ctx.restore();
    }
  },
};
