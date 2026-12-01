export default {
  id: 'face3d-chapeu-festa',
  name: 'Chapéu que Pega Fogo e Explode',
  category: 'video',
  icon: '🎉',
  description: 'Coloca um chapéu de festa na cabeça da pessoa (acompanha a rotação do rosto). Ele pega fogo, queima e EXPLODE em confete e brasas no fim do clipe.',
  tracking: { detector: 'face', mode: 'full', feather: 10 },
  params: [
    { key: 'size', label: 'Tamanho', min: 0.4, max: 2, step: 0.01, default: 1 },
    { key: 'hatColor', label: 'Cor do chapéu', type: 'color', default: '#ff2ea6' },
    { key: 'burnAt', label: 'Pega fogo em (% do clipe)', min: 0.05, max: 0.9, step: 0.01, default: 0.35 },
    { key: 'boomAt', label: 'Explode em (% do clipe)', min: 0.15, max: 0.98, step: 0.01, default: 0.68 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = Math.max(0, Math.min(1, Number(env.progress) || 0));
    const size = Math.max(0.3, Number(p.size) || 1);
    const burnAt = Math.max(0.02, Math.min(0.95, p.burnAt == null ? 0.35 : (Number(p.burnAt) || 0)));
    const boomAt = Math.max(burnAt + 0.05, Math.min(0.99, p.boomAt == null ? 0.68 : (Number(p.boomAt) || 0)));
    const burn = Math.max(0, Math.min(1, (prog - burnAt) / Math.max(0.01, boomAt - burnAt)));
    const boom = Math.max(0, Math.min(1, (prog - boomAt) / 0.22));
    const hatColor = p.hatColor || '#ff2ea6';

    FX.withHeadTransform(ctx, env, w, h, ({ cx, r, fs }) => {
      const topY = (r.y + r.h * 0.02) * h;
      const hatW = fs.w * 0.52 * size;
      // Com a cabeça colada no topo do quadro o cone era cortado pela borda e
      // virava uma faixa rosa. Encolhe e desce até caber inteiro na tela.
      const hatH = Math.min(fs.h * 1.05 * size, Math.max(h * 0.18, topY - h * 0.02));
      const originX = cx;
      const originY = Math.max(topY, hatH + h * 0.02);
      ctx.save();
      if (boom < 1) {
        const shrink = 1 - boom * 0.4;
        ctx.translate(originX, originY);
        ctx.scale(shrink, shrink);
        ctx.translate(-originX, -originY);
        ctx.globalAlpha = 1 - boom * 0.85;
        // cone
        const grd = ctx.createLinearGradient(originX - hatW / 2, originY, originX + hatW / 2, originY);
        grd.addColorStop(0, hatColor);
        grd.addColorStop(0.5, '#fff3fb');
        grd.addColorStop(1, hatColor);
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(originX, originY - hatH);
        ctx.lineTo(originX + hatW / 2, originY);
        ctx.quadraticCurveTo(originX, originY + hatH * 0.1, originX - hatW / 2, originY);
        ctx.closePath();
        ctx.fill();
        // listras
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(originX, originY - hatH);
        ctx.lineTo(originX + hatW / 2, originY);
        ctx.quadraticCurveTo(originX, originY + hatH * 0.1, originX - hatW / 2, originY);
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#ffe066';
        for (let i = 1; i < 6; i++) {
          const y = originY - (hatH * i) / 6;
          const ww = hatW * (i / 6);
          ctx.beginPath();
          ctx.moveTo(originX - ww, y);
          ctx.lineTo(originX + ww, y);
          ctx.lineTo(originX + ww, y + hatH * 0.055);
          ctx.lineTo(originX - ww, y + hatH * 0.055);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        // pompom
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(originX, originY - hatH, Math.max(2, hatW * 0.14), 0, Math.PI * 2);
        ctx.fill();
        // fogo no chapéu
        if (burn > 0.01) {
          ctx.globalCompositeOperation = 'lighter';
          const tongues = 22;
          for (let i = 0; i < tongues; i++) {
            const side = FX.seeded(env, i * 3.1) - 0.5;
            const bx = originX + side * hatW * 1.05;
            const by = originY - hatH * (0.35 + FX.seeded(env, i * 1.9) * 0.65);
            const fl = hatH * (0.22 + FX.seeded(env, i * 2.3) * 0.5) * (0.4 + burn);
            const wob = Math.sin(t * 6 + i * 1.3) * hatW * 0.08;
            const grd2 = ctx.createLinearGradient(bx, by, bx + wob, by - fl);
            grd2.addColorStop(0, 'rgba(255,245,200,0.95)');
            grd2.addColorStop(0.4, 'rgba(255,170,40,0.85)');
            grd2.addColorStop(1, 'rgba(230,40,0,0)');
            ctx.fillStyle = grd2;
            ctx.beginPath();
            ctx.moveTo(bx - hatW * 0.06, by);
            ctx.quadraticCurveTo(bx - hatW * 0.03, by - fl * 0.6, bx + wob, by - fl);
            ctx.quadraticCurveTo(bx + hatW * 0.03, by - fl * 0.6, bx + hatW * 0.06, by);
            ctx.closePath();
            ctx.fill();
          }
          // brasas
          for (let i = 0; i < 20; i++) {
            const life = (t * (0.6 + FX.seeded(env, i) * 0.8) + FX.seeded(env, i * 5.1)) % 1;
            const ex = originX + (FX.seeded(env, i * 7.7) - 0.5) * hatW * 1.1;
            const ey = originY - hatH * 0.3 - life * hatH * 0.8;
            ctx.globalAlpha = (1 - life) * burn;
            ctx.fillStyle = life < 0.5 ? '#ffd166' : '#ff5b2e';
            ctx.beginPath();
            ctx.arc(ex, ey, Math.max(0.7, hatW * 0.02), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();

      // EXPLOSÃO
      if (boom > 0.001) {
        const ex = cx;
        const ey = topY - hatH * 0.9;
        ctx.save();
        if (boom < 0.6) {
          ctx.globalCompositeOperation = 'lighter';
          const flash = ctx.createRadialGradient(ex, ey, 0, ex, ey, fs.w * 0.9 * (0.4 + boom));
          flash.addColorStop(0, `rgba(255,250,220,${0.9 * (1 - boom / 0.6)})`);
          flash.addColorStop(0.4, `rgba(255,170,60,${0.6 * (1 - boom / 0.6)})`);
          flash.addColorStop(1, 'rgba(255,60,0,0)');
          ctx.fillStyle = flash;
          ctx.beginPath();
          ctx.arc(ex, ey, fs.w * 0.9 * (0.4 + boom), 0, Math.PI * 2);
          ctx.fill();
        }
        // confete + brasas
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 60; i++) {
          const a = FX.seeded(env, i * 2.7) * Math.PI * 2;
          const sp = fs.w * (0.25 + FX.seeded(env, i * 4.3) * 0.9);
          const x = ex + Math.cos(a) * sp * boom;
          const y = ey + Math.sin(a) * sp * boom * 0.8 + fs.h * 0.55 * boom * boom;
          const ww = Math.max(1.5, fs.w * 0.022);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(a + boom * 6);
          ctx.globalAlpha = Math.max(0, 1 - boom * 0.9);
          ctx.fillStyle = i % 4 === 0 ? '#ffffff' : (i % 4 === 1 ? '#ffd166' : (i % 4 === 2 ? hatColor : '#4cc9f0'));
          ctx.fillRect(-ww / 2, -ww / 4, ww, ww / 2);
          ctx.restore();
        }
        // fumaça
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 8; i++) {
          const rr = fs.w * (0.12 + boom * 0.3);
          const sx = ex + (FX.seeded(env, i * 9.1) - 0.5) * fs.w * 0.9;
          const sy = ey - boom * fs.h * 0.35 - FX.seeded(env, i * 3.3) * fs.h * 0.2;
          const smoke = ctx.createRadialGradient(sx, sy, 0, sx, sy, rr);
          smoke.addColorStop(0, `rgba(70,70,75,${0.3 * (1 - boom)})`);
          smoke.addColorStop(1, 'rgba(50,50,55,0)');
          ctx.fillStyle = smoke;
          ctx.beginPath();
          ctx.arc(sx, sy, rr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    });
  },
};
