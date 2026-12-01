export default {
  id: 'face3d-barata-boca',
  name: 'Barata Saindo da Boca',
  category: 'video',
  icon: '🪳',
  description: 'Quando a pessoa abre a boca, uma barata (exagerada) sai de dentro, com patas, antenas e som de nojo.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 10 },
  params: [
    { key: 'size', label: 'Tamanho', min: 0.4, max: 2, step: 0.01, default: 1.1 },
    { key: 'react', label: 'Reagir à boca', min: 0, max: 1, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const mouth = FX.mouthInfo(env, w, h);
    if (!mouth) return;
    const m = env.metrics || {};
    const open = Math.max(0, Math.min(1, Number(m.mouthOpen) || 0));
    const react = Math.max(0, Math.min(1, Number(p.react) || 0));
    const k = react > 0 ? Math.max(0.3, Math.min(1, open * (1 + react))) : 1;
    const size = Math.max(0.3, Number(p.size) || 1);
    const t = Math.max(0, Number(env.localTime) || 0);
    const cx = mouth.cx;
    // Sai de DENTRO da boca e desce conforme ela abre (antes era um pontinho
    // parado em cima do lábio, que sumia em vídeo com cabeça se mexendo).
    const cy = mouth.cy + mouth.h * (0.15 + 0.75 * k);
    const bw = Math.max(9, mouth.w * 1.35 * size * (0.55 + 0.45 * k));
    const bh = Math.max(8, mouth.h * 2.1 * size * (0.55 + 0.45 * k));
    ctx.save();
    ctx.translate(cx, cy);
    // corpo
    ctx.fillStyle = '#2b1d0e';
    ctx.beginPath();
    ctx.ellipse(0, 0, bw * 0.5, bh * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // cabeça
    ctx.fillStyle = '#3a2612';
    ctx.beginPath();
    ctx.ellipse(0, -bh * 0.35, bw * 0.32, bh * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    // olhos
    ctx.fillStyle = '#ff3333';
    ctx.beginPath();
    ctx.arc(-bw * 0.12, -bh * 0.4, Math.max(1, bw * 0.07), 0, Math.PI * 2);
    ctx.arc(bw * 0.12, -bh * 0.4, Math.max(1, bw * 0.07), 0, Math.PI * 2);
    ctx.fill();
    // antenas
    ctx.strokeStyle = '#1a1008';
    ctx.lineWidth = Math.max(1, bw * 0.04);
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * bw * 0.18, -bh * 0.55);
      ctx.quadraticCurveTo(sx * bw * 0.35, -bh * 0.85 + Math.sin(t * 6) * bh * 0.05, sx * bw * 0.5, -bh * 0.95);
      ctx.stroke();
    }
    // brilho da carapaça (dá volume, senão vira uma bolha escura)
    ctx.fillStyle = 'rgba(120,80,35,0.55)';
    ctx.beginPath();
    ctx.ellipse(-bw * 0.08, -bh * 0.05, bw * 0.2, bh * 0.16, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // divisão das asas
    ctx.strokeStyle = 'rgba(10,6,2,0.8)';
    ctx.lineWidth = Math.max(1, bw * 0.025);
    ctx.beginPath();
    ctx.moveTo(0, -bh * 0.2);
    ctx.lineTo(0, bh * 0.38);
    ctx.stroke();
    // patas
    ctx.strokeStyle = '#1a1008';
    ctx.lineWidth = Math.max(1, bw * 0.03);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const yy = -bh * 0.1 + (i % 3) * bh * 0.18;
      ctx.beginPath();
      ctx.moveTo(side * bw * 0.35, yy);
      ctx.lineTo(side * bw * 0.7, yy + Math.sin(t * 8 + i) * bh * 0.06);
      ctx.stroke();
    }
    ctx.restore();
  },
};
