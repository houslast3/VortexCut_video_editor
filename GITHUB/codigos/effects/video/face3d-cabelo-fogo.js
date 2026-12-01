export default {
  id: 'face3d-cabelo-fogo',
  name: 'Cabelo em Chamas',
  category: 'video',
  icon: '🔥',
  description: 'O cabelo da pessoa pega fogo de verdade: labaredas presas ao topo da cabeça (giram junto com o rosto), brasas subindo e fumaça. Cresce com a intensidade.',
  tracking: { detector: 'face', mode: 'full', feather: 12 },
  audioFx: { preset: 'drive', mix: 0.35, tone: 1800 },
  params: [
    { key: 'intensity', label: 'Fogo', min: 0.2, max: 2.5, step: 0.01, default: 1 },
    { key: 'height', label: 'Altura das labaredas', min: 0.2, max: 2.5, step: 0.01, default: 1 },
    { key: 'spread', label: 'Largura (cabelo)', min: 0.3, max: 1.8, step: 0.01, default: 1 },
    { key: 'embers', label: 'Brasas', min: 0, max: 90, step: 1, default: 34 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const power = env.power == null ? 1 : Math.max(0, Math.min(1, env.power));
    const grow = Math.min(1, 0.3 + t * 0.9);
    const intensity = Math.max(0.1, Number(p.intensity) || 1) * grow * (0.45 + 0.55 * power);
    const height = Math.max(0.2, Number(p.height) || 1);
    const spread = Math.max(0.3, Number(p.spread) || 1);
    const rnd = (i) => FX.seeded(env, i);

    FX.withHeadTransform(ctx, env, w, h, ({ cx, r, fs }) => {
      const baseY = (r.y + r.h * 0.02) * h;
      // Pouco espaço acima da cabeça = chamas mais baixas. Antes elas subiam
      // 100 px de um rosto colado no topo e eram cortadas pela borda.
      const roomK = Math.max(0.5, Math.min(1, (baseY - 6) / Math.max(1, fs.h * 0.7)));
      const width = fs.w * spread * 0.88;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // brilho difuso na raiz (sem virar faixa branca)
      const glow = ctx.createRadialGradient(cx, baseY - fs.h * 0.12, 0, cx, baseY - fs.h * 0.06, width * 0.85);
      glow.addColorStop(0, `rgba(255,130,35,${0.14 * Math.min(1, intensity)})`);
      glow.addColorStop(0.6, `rgba(255,80,10,${0.08 * Math.min(1, intensity)})`);
      glow.addColorStop(1, 'rgba(255,50,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(cx, baseY - fs.h * 0.08, width * 0.8, fs.h * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();

      // corpo de chama: gota curva que afina na ponta
      const flame = (bx, by, bw, fh, a, tilt) => {
        if (!(fh > 1) || !(bw > 0.3) || !Number.isFinite(bx + by + bw + fh + tilt)) return;
        const grd = ctx.createLinearGradient(bx, by, bx + tilt, by - fh);
        grd.addColorStop(0, `rgba(255,150,30,${0.6 * a})`);
        grd.addColorStop(0.32, `rgba(255,195,70,${0.55 * a})`);
        grd.addColorStop(0.7, `rgba(255,105,20,${0.38 * a})`);
        grd.addColorStop(1, 'rgba(255,60,0,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(bx - bw, by);
        ctx.bezierCurveTo(bx - bw * 0.95, by - fh * 0.42, bx + tilt - bw * 0.34, by - fh * 0.7, bx + tilt, by - fh);
        ctx.bezierCurveTo(bx + tilt + bw * 0.28, by - fh * 0.62, bx + bw * 0.9, by - fh * 0.38, bx + bw, by);
        ctx.quadraticCurveTo(bx, by + bw * 0.3, bx - bw, by);
        ctx.closePath();
        ctx.fill();
      };

      // 5 corpos grandes formando a massa do fogo
      for (let j = 0; j < 7; j++) {
        const bx = cx + (j - 2) * width * 0.24 + Math.sin(t * 2.2 + j * 1.3) * width * 0.03;
        const fh = fs.h * (0.32 + rnd(j * 2.3) * 0.3) * height * intensity * roomK;
        const bw = width * (0.15 + rnd(j * 3.1) * 0.08);
        flame(bx, baseY + fs.h * 0.01, bw, fh, 1, Math.sin(t * 3.1 + j * 1.7) * width * 0.12);
      }
      // línguas finas que escapam da massa
      for (let i = 0; i < 14; i++) {
        const side = rnd(i * 5.7) - 0.5;
        const bx = cx + side * width * 0.92;
        const by = baseY - rnd(i * 7.3) * fs.h * 0.12;
        const fh = fs.h * (0.24 + rnd(i * 1.9) * 0.45) * height * intensity * roomK;
        const bw = width * (0.026 + rnd(i * 3.3) * 0.03);
        flame(bx, by, bw, fh, 0.7, Math.sin(t * 5.5 + i * 1.1) * width * 0.16);
      }

      // brasas subindo
      const embers = Math.max(0, Math.min(120, Math.round(Number(p.embers) || 0)));
      for (let i = 0; i < embers; i++) {
        const life = (t * (0.5 + rnd(i * 7.3) * 0.9) + rnd(i * 3.1)) % 1;
        const ex = cx + (rnd(i * 9.7) - 0.5) * width * 1.35 + Math.sin(t * 2 + i) * fs.w * 0.05;
        const ey = baseY - life * fs.h * 1.7 * height;
        const rr = Math.max(0.7, fs.w * 0.011 * (1 - life) * (0.6 + rnd(i) * 0.8));
        ctx.globalAlpha = (1 - life) * 0.85;
        ctx.fillStyle = life < 0.4 ? '#fff3b0' : (life < 0.75 ? '#ffb347' : '#ff5b2e');
        ctx.beginPath();
        ctx.arc(ex, ey, rr, 0, Math.PI * 2);
        ctx.fill();
      }

      // fumaça
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 6; i++) {
        const life = (t * 0.35 + i / 6) % 1;
        const sx = cx + Math.sin(t * 0.9 + i * 1.4) * width * 0.35 + (i - 3) * width * 0.16;
        const sy = baseY - fs.h * 1.15 * height - life * fs.h * 0.7;
        const rr = fs.w * (0.12 + life * 0.2);
        const smoke = ctx.createRadialGradient(sx, sy, 0, sx, sy, rr);
        smoke.addColorStop(0, `rgba(90,90,95,${0.15 * (1 - life)})`);
        smoke.addColorStop(1, 'rgba(60,60,65,0)');
        ctx.fillStyle = smoke;
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  },
};
