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
  id: 'chaos-disco',
  name: 'Balada (Bola de Espelhos)',
  category: 'video',
  icon: '🪩',
  description: 'Bola de espelhos girando, feixes de luz coloridos varrendo a cena e o vídeo pulsando no ritmo. Pista de dança total, sem confete.',
  audioFx: { preset: 'tremolo', mix: 1, rate: 9, depth: 0.7 },
  params: [
    { key: 'lights', label: 'Feixes de luz', min: 0, max: 2, step: 0.01, default: 1.1 },
    { key: 'pulse', label: 'Pulsar no ritmo', min: 0, max: 1.5, step: 0.01, default: 0.8 },
    { key: 'bpm', label: 'Ritmo (BPM)', min: 60, max: 200, step: 1, default: 120 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, num(env && env.localTime));
    const bpm = Math.max(40, num(p.bpm, 120));
    const beat = (t * bpm) / 60;
    const phase = beat - Math.floor(beat);
    const hit = Math.pow(1 - phase, 3);
    const pulseAmt = Math.max(0, num(p.pulse, 0.8));
    const zoom = 1 + 0.06 * hit * pulseAmt;
    const src = grab(ctx, w, h);
    if (!src) return;
    const cx = w / 2;
    const cy = h / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);
    try { ctx.drawImage(src, 0, 0, w, h); } catch (e) { /* noop */ }
    ctx.restore();

    // feixes varrendo
    const lights = Math.max(0, num(p.lights, 1.1));
    if (lights > 0.01) {
      const bx = w / 2;
      const by = h * 0.16;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const ang = t * 0.7 + i * (Math.PI / 3) + Math.sin(t * 0.9 + i) * 0.3;
        const len = Math.max(w, h) * 1.2;
        ctx.globalAlpha = (0.07 + 0.1 * hit) * Math.min(1.5, lights);
        ctx.fillStyle = `hsl(${(i * 60 + t * 40) % 360}, 90%, 60%)`;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ang - 0.12) * len, by + Math.sin(ang - 0.12) * len);
        ctx.lineTo(bx + Math.cos(ang + 0.12) * len, by + Math.sin(ang + 0.12) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // bola de espelhos
      const r = Math.min(w, h) * 0.1;
      ctx.save();
      ctx.translate(bx, by);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(0.6, '#94a3b8');
      g.addColorStop(1, '#334155');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      // ladrilhos
      ctx.strokeStyle = 'rgba(20,24,32,0.55)';
      ctx.lineWidth = Math.max(1, r * 0.04);
      for (let i = -3; i <= 3; i++) {
        const yy = (i / 3.4) * r;
        const half = Math.sqrt(Math.max(0, r * r - yy * yy));
        ctx.beginPath();
        ctx.moveTo(-half, yy);
        ctx.lineTo(half, yy);
        ctx.stroke();
        const xx = (i / 3.4) * r;
        const hh = Math.sqrt(Math.max(0, r * r - xx * xx));
        ctx.beginPath();
        ctx.moveTo(xx, -hh);
        ctx.lineTo(xx, hh);
        ctx.stroke();
      }
      // brilho girando
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 + 0.3 * hit;
      const sh = ctx.createRadialGradient(Math.cos(t) * r * 0.4, Math.sin(t) * r * 0.4, 0, 0, 0, r * 0.8);
      sh.addColorStop(0, 'rgba(255,255,255,0.9)');
      sh.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // lavagem de cor pulsando
    ctx.save();
    ctx.globalAlpha = 0.1 + 0.12 * hit;
    ctx.fillStyle = `hsl(${(t * 70) % 360}, 90%, 55%)`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },
};
