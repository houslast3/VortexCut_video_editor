const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-hypno',
  name: 'Espiral Hipnótica',
  category: 'video',
  icon: '🌀',
  description: 'Espiral girando na frente do vídeo com pulsação: hipnose de desenho animado.',
  audioFx: { preset: 'flanger', mix: 0.55 },
  params: [
    { key: 'turns', label: 'Voltas', min: 1, max: 12, step: 0.5, default: 6 },
    { key: 'spin', label: 'Giro', min: 0, max: 4, step: 0.05, default: 1.2 },
    { key: 'strength', label: 'Força', min: 0, max: 1, step: 0.01, default: 0.55 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const turns = Math.max(1, n(p.turns, 6));
    const spin = n(p.spin, 1.2);
    const strength = Math.max(0, Math.min(1, n(p.strength, 0.55)));
    const src = x.shot(ctx, w, h);
    const zoom = 1 + Math.sin(t * 2) * 0.04 * strength;
    x.camera(ctx, w, h, src, { zoom, time: t });
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(w, h) * 0.55;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.012);
    const steps = 220;
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? 'rgba(255,255,255,0.5)' : 'rgba(255,45,120,0.5)';
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const a = k * turns * Math.PI * 2 + t * spin + pass * 0.5;
        const r = maxR * k;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.globalAlpha = strength * (pass ? 0.5 : 0.75);
      ctx.stroke();
    }
    ctx.restore();
    x.vignette(ctx, w, h, { strength: 0.4 + strength * 0.2 });
  },
};
