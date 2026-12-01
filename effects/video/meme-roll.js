const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-roll',
  name: 'Câmera Rolando (Scan)',
  category: 'video',
  icon: '📼',
  description: 'A imagem rola em fatias horizontais como uma câmera velha com defeito: ondas, atrasos e linhas que sobem pela tela.',
  audioFx: { preset: 'flanger', mix: 0.45, rate: 0.9 },
  params: [
    { key: 'wave', label: 'Onda', min: 0, max: 2, step: 0.01, default: 0.8 },
    { key: 'speed', label: 'Velocidade', min: 0, max: 4, step: 0.01, default: 1.4 },
    { key: 'slices', label: 'Fatias', min: 6, max: 60, step: 1, default: 26 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const wave = Math.max(0, n(p.wave, 0.8));
    const speed = Math.max(0, n(p.speed, 1.4));
    const slices = Math.max(6, Math.round(n(p.slices, 26)));
    const src = x.shot(ctx, w, h);
    if (!src) return;
    const sh = h / slices;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    // Base sem deslocamento: os vãos entre as fatias mostram a imagem, não preto.
    x.blit(ctx, src, 0, 0, w, h);
    for (let i = 0; i < slices; i++) {
      const y = i * sh;
      const k = i / slices;
      const dy = Math.sin(t * speed + k * 6.2) * h * 0.06 * wave
        + Math.sin(t * speed * 2.7 + k * 13) * h * 0.012 * wave;
      const dx = Math.sin(t * speed * 0.7 + k * 4) * w * 0.01 * wave;
      x.blit(ctx, src, dx, y + dy, w, sh + 1);
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const band = ((t * 0.45 * Math.max(0.4, speed)) % 1) * h;
    ctx.fillRect(0, band, w, Math.max(2, h * 0.05));
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, band - h * 0.02, w, Math.max(1, h * 0.012));
    ctx.restore();
    x.scanlines(ctx, w, h, { alpha: 0.16, gap: 3 });
    x.vignette(ctx, w, h, { strength: 0.3 });
  },
};
