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
  id: 'chaos-explode',
  name: 'Tudo Virando Partículas (Explosão)',
  category: 'video',
  icon: '🌋',
  description: 'O vídeo treme, quebra em pedaços e EXPLODE: cada pedaço voa girando para longe, virando brasa e poeira, até sobrar só o vazio. Explosão exagerada de propósito.',
  audioFx: { preset: 'drive', mix: 0.6, tone: 2000 },
  params: [
    { key: 'at', label: 'Explodir em (% do clipe)', min: 0, max: 0.95, step: 0.01, default: 0.42 },
    { key: 'power', label: 'Força', min: 0.3, max: 2.5, step: 0.01, default: 1 },
    { key: 'tiles', label: 'Pedaços', min: 4, max: 30, step: 1, default: 14 },
    { key: 'sparks', label: 'Brasas', min: 0, max: 300, step: 1, default: 140 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = clamp01(Number(env.progress) || 0);
    const at = clamp01(p.at == null ? 0.42 : (Number(p.at) || 0));
    const power = Math.max(0.3, Number(p.power) || 1);
    const burst = clamp01((prog - at) / 0.5);
    const g = shotCtx(w, h);
    try { g.drawImage(ctx.canvas, 0, 0); } catch (e) { return; }

    if (burst <= 0.001) {
      // tremor de aviso + rachaduras aparecendo
      const warn = clamp01((prog - (at - 0.18)) / 0.18);
      if (warn <= 0.01) return;
      const shake = warn * Math.min(w, h) * 0.012;
      ctx.save();
      ctx.fillStyle = '#05060a';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(shot, (hash(Math.floor(t * 60)) - 0.5) * shake, (hash(Math.floor(t * 60) + 7) - 0.5) * shake);
      ctx.globalAlpha = warn * 0.8;
      ctx.strokeStyle = 'rgba(255,240,210,0.85)';
      ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0022);
      for (let i = 0; i < 14 * warn; i++) {
        const x = hash(i * 3.1) * w;
        const y = hash(i * 7.3) * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        let cx = x;
        let cy = y;
        for (let s = 0; s < 4; s++) {
          cx += (hash(i * 11.1 + s) - 0.5) * w * 0.12;
          cy += (hash(i * 13.7 + s) - 0.5) * h * 0.12;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    const cols = Math.max(3, Math.min(40, Math.round(Number(p.tiles) || 14)));
    const rows = Math.max(2, Math.round(cols * (h / Math.max(1, w)) * 0.9));
    const tw = w / cols;
    const th = h / rows;
    const easeB = 1 - Math.pow(1 - burst, 2.1);
    const cx = w / 2;
    const cy = h / 2;

    ctx.save();
    ctx.fillStyle = '#04050a';
    ctx.fillRect(0, 0, w, h);
    // clarão da explosão
    if (burst < 0.55) {
      const flash = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.7);
      flash.addColorStop(0, `rgba(255,236,190,${0.75 * (1 - burst / 0.55)})`);
      flash.addColorStop(0.4, `rgba(255,140,40,${0.35 * (1 - burst / 0.55)})`);
      flash.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = flash;
      ctx.fillRect(0, 0, w, h);
    }
    for (let ry = 0; ry < rows; ry++) {
      for (let rx = 0; rx < cols; rx++) {
        const i = ry * cols + rx;
        const sx = rx * tw;
        const sy = ry * th;
        const mx = sx + tw / 2;
        const my = sy + th / 2;
        const dx = mx - cx;
        const dy = my - cy;
        const d = Math.max(1, Math.hypot(dx, dy));
        const dist = (Math.min(w, h) * 0.55 + d) * easeB * 2.1 * power;
        const jitter = hash(i * 1.9) * Math.PI * 2;
        const ox = Math.cos(jitter) * dist * 0.35 + (dx / d) * dist;
        const oy = Math.sin(jitter) * dist * 0.35 + (dy / d) * dist + easeB * easeB * h * 0.5;
        const rot = (hash(i * 4.7) - 0.5) * 9 * burst * power;
        const sc = Math.max(0.02, 1 - burst * 0.55);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - burst * 1.05);
        ctx.translate(mx + ox, my + oy);
        ctx.rotate(rot);
        ctx.scale(sc, sc);
        try { ctx.drawImage(shot, sx, sy, tw, th, -tw / 2, -th / 2, tw * 0.98, th * 0.98); } catch (e) { /* pedaço perdido */ }
        ctx.restore();
      }
    }
    // brasas e poeira voando
    const nSparks = Math.max(0, Math.min(400, Math.round(Number(p.sparks) || 140)));
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < nSparks; i++) {
      const a = hash(i * 2.3) * Math.PI * 2;
      const sp = (0.3 + hash(i * 5.1)) * Math.max(w, h) * 0.95;
      const ph = Math.min(1, burst * (0.8 + hash(i * 7.7) * 0.9));
      const x = cx + Math.cos(a) * sp * ph;
      const y = cy + Math.sin(a) * sp * ph * 0.8 + h * 0.35 * ph * ph;
      const r = Math.max(0.7, Math.min(w, h) * (0.002 + hash(i * 9.3) * 0.006) * (1 - burst * 0.6));
      const trail = Math.max(1, Math.min(w, h) * 0.03 * (1 - ph));
      ctx.globalAlpha = Math.max(0, (1 - burst * 0.85)) * (0.35 + hash(i) * 0.65);
      ctx.strokeStyle = i % 5 === 0 ? '#fff8d8' : (i % 5 < 3 ? '#ffab3d' : '#ff5b2e');
      ctx.lineWidth = r * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.cos(a) * trail, y - Math.sin(a) * trail);
      ctx.stroke();
    }
    // onda de choque
    if (burst < 0.42) {
      const k = burst / 0.42;
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.006 * (1 - k));
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(w, h) * 0.62 * easeB, Math.max(w, h) * 0.42 * easeB, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },
};
