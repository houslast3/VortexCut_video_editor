export default {
  id: 'face3d-rei-bosta',
  name: 'Rei da Bosta',
  category: 'video',
  icon: '👑',
  description: 'Coroa real na cabeça da pessoa + monte marrom exagerado + moscas. Humor escatológico puro, com som de fanfarra.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 10 },
  audioFx: { preset: 'echo', mix: 0.35 },
  params: [
    { key: 'size', label: 'Tamanho', min: 0.4, max: 2, step: 0.01, default: 1.1 },
    { key: 'flies', label: 'Moscas', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const size = Math.max(0.3, Number(p.size) || 1);
    const flies = Math.max(0, Number(p.flies) || 0);
    const fs = FX.faceSize(env, w, h);
    const r = FX.rectOf(env);
    const cx = (r.x + r.w / 2) * w;
    const topY = (r.y + r.h * 0.02) * h;

    FX.withHeadTransform(ctx, env, w, h, ({ cx: c }) => {
      const originX = c;
      const cw = fs.w * 0.62 * size;
      const ch = Math.min(fs.h * 0.22 * size, h * 0.18);
      // A coroa fica no topo do rosto; encolhe só se faltar espaço de verdade.
      const originY = Math.max(topY, ch + 6);
      // coroa dourada
      ctx.save();
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = Math.max(1, fs.w * 0.02);
      ctx.beginPath();
      ctx.moveTo(originX - cw / 2, originY);
      const peaks = 5;
      for (let i = 0; i <= peaks; i++) {
        const x = originX - cw / 2 + (cw * i) / peaks;
        const y = i % 2 === 0 ? originY - ch : originY - ch * 0.35;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(originX + cw / 2, originY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // joias
      for (let i = 0; i < peaks; i++) {
        const x = originX - cw / 2 + cw * (i + 0.5) / peaks;
        const y = i % 2 === 0 ? originY - ch * 0.55 : originY - ch * 0.2;
        ctx.fillStyle = i % 2 === 0 ? '#ff4d6d' : '#4cc9f0';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.5, cw * 0.035), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // monte marrom (bosta) no topo da coroa
      ctx.save();
      // Monte marrom NA FRENTE da coroa (antes flutuava solto acima da cabeça).
      const pileR = fs.w * 0.13 * size;
      const px = originX;
      const py = originY - ch * 0.42;
      const grd = ctx.createRadialGradient(px, py, 0, px, py, pileR * 1.4);
      grd.addColorStop(0, '#6b4a1b');
      grd.addColorStop(0.7, '#4a3210');
      grd.addColorStop(1, 'rgba(40,25,8,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(px, py, pileR * 1.1, pileR * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      // bolhas
      for (let i = 0; i < 6; i++) {
        const bx = px + (FX.seeded(env, i * 3.1) - 0.5) * pileR * 1.4;
        const by = py + (FX.seeded(env, i * 5.7) - 0.5) * pileR * 0.8;
        ctx.fillStyle = '#5a3d12';
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(1, pileR * (0.08 + FX.seeded(env, i * 7.3) * 0.12)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // moscas
      if (flies > 0.01) {
        ctx.save();
        const n = Math.round(12 * flies);
        for (let i = 0; i < n; i++) {
          const a = FX.seeded(env, i * 2.7) * Math.PI * 2 + t * (1.2 + FX.seeded(env, i) * 0.8);
          const sp = fs.w * (0.25 + FX.seeded(env, i * 4.3) * 0.5);
          const x = originX + Math.cos(a) * sp;
          const y = originY - ch + Math.sin(a) * sp * 0.6;
          ctx.fillStyle = '#111';
          ctx.beginPath();
          ctx.ellipse(x, y, 2, 1.2, a, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.4)';
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a + 1) * 4, y + Math.sin(a + 1) * 4);
          ctx.stroke();
        }
        ctx.restore();
      }
    });
  },
};
