const hash = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export default {
  id: 'face3d-mosquitos',
  name: 'Rosto Cheio de Mosquito',
  category: 'video',
  icon: '🦟',
  description: 'Uma nuvem de mosquitos invade o rosto: dezenas voando em volta, alguns pousados na pele e outros dando rasantes. Acompanha o rosto em movimento.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 8 },
  audioFx: { preset: 'tinny', mix: 0.8 },
  params: [
    { key: 'count', label: 'Quantidade', min: 4, max: 60, step: 1, default: 26 },
    { key: 'size', label: 'Tamanho', min: 0.4, max: 2.2, step: 0.01, default: 1 },
    { key: 'landed', label: 'Pousados no rosto', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env || !env.rect) return;
    const t = Math.max(0, num(env.localTime));
    const count = Math.max(1, Math.min(80, Math.round(num(p.count, 26))));
    const size = Math.max(0.2, num(p.size, 1));
    const landed = clamp01(num(p.landed, 0.6));
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    const cx = (r.x + r.w / 2) * w;
    const cy = (r.y + r.h * 0.5) * h;
    const base = Math.max(2, Math.min(fs.w, fs.h) * 0.03 * size);

    const drawFly = (x, y, s, wing, ang) => {
      if (!Number.isFinite(x + y + s + wing + ang)) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      // asas
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#e8f4ff';
      ctx.lineWidth = Math.max(1, s * 0.5);
      const flap = Math.sin(wing) * s * 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.2);
      ctx.lineTo(-s * 1.5, -s * 0.9 - flap);
      ctx.moveTo(0, -s * 0.2);
      ctx.lineTo(s * 1.5, -s * 0.9 + flap);
      ctx.stroke();
      // corpo
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#1b1b1b';
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 1.15, s * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      // listras claras (mosquito)
      ctx.strokeStyle = 'rgba(210,210,210,0.65)';
      ctx.lineWidth = Math.max(1, s * 0.22);
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, -s * 0.45);
      ctx.lineTo(-s * 0.2, s * 0.45);
      ctx.moveTo(s * 0.35, -s * 0.35);
      ctx.lineTo(s * 0.35, s * 0.35);
      ctx.stroke();
      // pernas
      ctx.strokeStyle = '#111';
      ctx.lineWidth = Math.max(1, s * 0.18);
      for (let l = -1; l <= 1; l++) {
        ctx.beginPath();
        ctx.moveTo(l * s * 0.3, s * 0.3);
        ctx.lineTo(l * s * 0.7, s * 1.1);
        ctx.stroke();
      }
      ctx.restore();
    };

    // nuvem voando em volta
    for (let i = 0; i < count; i++) {
      const spin = (hash(i * 3.7) > 0.5 ? 1 : -1) * (0.8 + hash(i * 5.1) * 1.6);
      const a = hash(i * 7.3) * Math.PI * 2 + t * spin;
      const orbit = Math.max(fs.w, fs.h) * (0.35 + hash(i * 9.7) * 0.5);
      const x = cx + Math.cos(a) * orbit + Math.sin(t * 3 + i) * base * 2;
      const y = cy + Math.sin(a * 1.4) * orbit * 0.6 + Math.cos(t * 2.3 + i) * base * 2;
      const s = base * (0.7 + hash(i * 2.3) * 0.7);
      drawFly(x, y, s, t * 42 + i, a);
    }

    // pousados na pele (posição presa ao rosto)
    if (landed > 0.01) {
      const n = Math.round(count * 0.4 * landed);
      for (let i = 0; i < n; i++) {
        const fx = 0.18 + hash(i * 4.7) * 0.64;
        const fy = 0.25 + hash(i * 8.1) * 0.55;
        const x = (r.x + fx * r.w) * w;
        const y = (r.y + fy * r.h) * h;
        const s = base * (0.75 + hash(i * 6.1) * 0.5);
        drawFly(x, y, s, t * 30 + i, (hash(i * 9.3) - 0.5) * 0.8);
      }
    }
  },
};
