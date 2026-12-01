const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const X = () => window.VortexChaos;

export default {
  id: 'meme-pulse',
  name: 'Batimento Cardíaco',
  category: 'video',
  icon: '❤️',
  description: 'O vídeo pulsa como um coração acelerado: zoom no compasso, vermelho invadindo as bordas e a imagem tremendo de emoção.',
  audioFx: { preset: 'tremolo', mix: 0.55, rate: 2.4, depth: 0.5 },
  params: [
    { key: 'bpm', label: 'Batidas (BPM)', min: 40, max: 200, step: 1, default: 96 },
    { key: 'power', label: 'Força', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'red', label: 'Vermelho', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const x = X();
    if (!x) return;
    const t = n(env && env.localTime);
    const bpm = Math.max(40, n(p.bpm, 96));
    const beat = Math.pow(Math.max(0, Math.sin(t * (bpm / 60) * Math.PI)), 6);
    const power = Math.max(0, n(p.power, 0.5));
    const src = x.shot(ctx, w, h);
    x.camera(ctx, w, h, src, {
      zoom: 1 + power * 0.12 * beat,
      shake: Math.min(w, h) * 0.006 * power * beat,
      time: t,
    });
    const red = Math.max(0, n(p.red, 0.5));
    if (red > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.15 + red * 0.35 * beat;
      const grd = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(1, 'rgba(255,20,30,1)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    x.shockRing(ctx, w, h, {
      progress: 1 - beat,
      maxR: Math.max(w, h) * 0.6,
      color: `rgba(255,60,60,${0.25 + beat * 0.3})`,
      width: Math.min(w, h) * 0.01,
    });
    x.vignette(ctx, w, h, { strength: 0.35 + beat * 0.15 });
    x.rgbSplit(ctx, w, h, src, { amount: Math.min(w, h) * 0.004 * beat, angle: t, alpha: 0.25 });
  },
};
