const COLORS = {
  verde: '#3dff8a',
  azul: '#38bdf8',
  amarelo: '#ffe066',
  roxo: '#b388ff',
  rosa: '#ff6ec7',
  laranja: '#ff9f1c',
  vermelho: '#ff2d2d',
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

export default {
  id: 'face3d-olho-cor',
  name: 'Mudar Cor do Olho',
  category: 'video',
  icon: '🎨',
  description: 'Troca a cor dos OLHOS de verdade (íris e brilho), mantendo a pupila escura. Escolhe a cor e a intensidade; acompanha o rosto.',
  tracking: { detector: 'face', mode: 'full', feather: 8 },
  params: [
    { key: 'eyeColor', label: 'Cor do olho', type: 'select', default: 'roxo', options: [
      { value: 'verde', label: 'Verde' },
      { value: 'azul', label: 'Azul' },
      { value: 'amarelo', label: 'Amarelo' },
      { value: 'roxo', label: 'Roxo' },
      { value: 'rosa', label: 'Rosa' },
      { value: 'laranja', label: 'Laranja' },
      { value: 'vermelho', label: 'Vermelho' },
    ] },
    { key: 'intensity', label: 'Intensidade', min: 0.1, max: 1, step: 0.01, default: 0.9 },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.8 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env || !env.rect) return;
    const eyes = FX.eyeInfo(env, w, h);
    if (!eyes || !eyes.length) return;
    const color = COLORS[p.eyeColor] || COLORS.roxo;
    const intensity = clamp01(num(p.intensity, 0.9));
    const glow = Math.max(0, num(p.glow, 0.8));
    const t = Math.max(0, num(env.localTime));
    const pulse = 1 + Math.sin(t * 3.4) * 0.05;

    for (const e of eyes.slice(0, 2)) {
      const rx = Math.max(4, Math.abs(num(e.w, 8)) * 0.62 * pulse);
      const ry = Math.max(3, Math.abs(num(e.h, 6)) * 0.78 * pulse);
      const r = Math.max(rx, ry);
      ctx.save();
      // 1) pinta o olho inteiro (esclera + íris): só a íris quase não aparece
      // em vídeo pequeno, e o efeito ficava invisível.
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.35 + 0.55 * intensity;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(e.cx, e.cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = 0.3 + 0.4 * intensity;
      ctx.beginPath();
      ctx.ellipse(e.cx, e.cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) íris colorida e viva
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 + 0.35 * intensity;
      const iris = ctx.createRadialGradient(e.cx, e.cy, 0, e.cx, e.cy, r * 0.85);
      iris.addColorStop(0, '#ffffff');
      iris.addColorStop(0.35, color);
      iris.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.ellipse(e.cx, e.cy, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3) halo/anel de brilho
      if (glow > 0.01) {
        ctx.globalAlpha = Math.min(1, 0.35 + glow * 0.5);
        const halo = ctx.createRadialGradient(e.cx, e.cy, 0, e.cx, e.cy, r * 1.5);
        halo.addColorStop(0, color);
        halo.addColorStop(0.5, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(e.cx, e.cy, r * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, r * 0.1);
        ctx.beginPath();
        ctx.ellipse(e.cx, e.cy, rx * 1.05, ry * 1.05, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 4) pupila escura por cima (senão a cor apaga o olhar)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, 0.6 + intensity * 0.35);
      ctx.fillStyle = '#08060a';
      ctx.beginPath();
      ctx.ellipse(e.cx, e.cy + ry * 0.03, rx * 0.3, ry * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      // reflexo
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(e.cx - rx * 0.3, e.cy - ry * 0.28, Math.max(1, r * 0.09), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
};
