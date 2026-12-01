export default {
  id: 'face3d-oculos',
  name: 'Óculos 3D',
  category: 'video',
  icon: '🕶️',
  description: 'Óculos presos aos contornos REAIS dos olhos: acompanham o giro e a inclinação da cabeça sem sair do lugar.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 6 },
  params: [
    { key: 'style', label: 'Estilo', type: 'select', options: [['sol', 'Sol'], ['nerd', 'Nerd'], ['futurista', 'Futurista']], default: 'sol' },
    { key: 'size', label: 'Tamanho da lente', min: 0.7, max: 1.8, step: 0.01, default: 1 },
    { key: 'color', label: 'Cor', type: 'color', default: '#0b1220' },
    { key: 'opacity', label: 'Opacidade', min: 0.2, max: 1, step: 0.01, default: 0.95 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const eyes = FX.eyeInfo(env, w, h);
    if (!eyes || eyes.length < 2) return;
    const hd = FX.head3d(env);
    const axis = FX.eyeAxis(eyes);
    const face = FX.features(env) && FX.features(env).face;
    const fs = FX.faceSize(env, w, h);
    const size = Math.max(0.2, Number(p.size) || 1);
    const color = p.color || '#0b1220';
    const opacity = Math.max(0, Math.min(1, Number(p.opacity)));
    const dirX = Math.cos(axis);
    const dirY = Math.sin(axis);
    // Lente: mais larga que alta, mas nunca achatada como a abertura do olho.
    const lenses = eyes.slice(0, 2).map((e) => {
      const rx = Math.max(4, e.w * 0.62 * size);
      const ry = Math.max(3.5, Math.max(e.w * 0.36, e.h * 0.62) * size);
      return { cx: e.cx, cy: e.cy, rx, ry };
    });
    const r = FX.rectOf(env);
    const faceL = face ? (r.x + face.x * r.w) * w : (r.x) * w;
    const faceR = face ? (r.x + (face.x + face.w) * r.w) * w : (r.x + r.w) * w;
    const left = lenses[0].cx <= lenses[1].cx ? lenses[0] : lenses[1];
    const right = left === lenses[0] ? lenses[1] : lenses[0];
    const lw = Math.max(2, fs.w * 0.01);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    for (const L of lenses) {
      ctx.save();
      ctx.translate(L.cx, L.cy);
      ctx.rotate(axis);
      // Giro 3D: a lente do lado que se afasta encolhe um pouco.
      const away = (hd.yaw || 0) * (L === left ? 1 : -1);
      const kx = Math.max(0.55, 1 - Math.abs(away) * 0.28);
      const rx = L.rx * kx;
      const ry = L.ry;
      ctx.beginPath();
      if (p.style === 'nerd') {
        const rad = Math.min(rx, ry) * 0.42;
        if (ctx.roundRect) ctx.roundRect(-rx, -ry, rx * 2, ry * 2, rad);
        else ctx.rect(-rx, -ry, rx * 2, ry * 2);
      } else {
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      }
      if (p.style === 'sol') {
        ctx.fill();
      } else if (p.style === 'futurista') {
        ctx.fillStyle = 'rgba(34,211,238,0.22)';
        ctx.fill();
        ctx.fillStyle = color;
        ctx.lineWidth = Math.max(2, lw * 0.8);
        ctx.stroke();
      } else {
        ctx.stroke();
      }
      // brilho da lente
      if (p.style !== 'sol') {
        ctx.beginPath();
        ctx.moveTo(-rx * 0.45, -ry * 0.5);
        ctx.lineTo(rx * 0.1, ry * 0.35);
        ctx.strokeStyle = p.style === 'futurista' ? '#7df9ff' : 'rgba(255,255,255,0.55)';
        ctx.lineWidth = Math.max(1.5, lw * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.lineWidth = lw;
    ctx.strokeStyle = color;
    // Ponte entre as lentes, na altura dos olhos.
    const leftIn = { x: left.cx + dirX * left.rx, y: left.cy + dirY * left.rx };
    const rightIn = { x: right.cx - dirX * right.rx, y: right.cy - dirY * right.rx };
    ctx.beginPath();
    ctx.moveTo(leftIn.x, leftIn.y);
    ctx.quadraticCurveTo((leftIn.x + rightIn.x) / 2, (leftIn.y + rightIn.y) / 2 - Math.abs(left.ry) * 0.12, rightIn.x, rightIn.y);
    ctx.stroke();
    // Hastes até as laterais do rosto (acompanham a inclinação).
    ctx.beginPath();
    ctx.moveTo(left.cx - dirX * left.rx, left.cy - dirY * left.rx);
    ctx.lineTo(faceL - fs.w * 0.02, left.cy - dirY * left.rx * 0.2);
    ctx.moveTo(right.cx + dirX * right.rx, right.cy + dirY * right.rx);
    ctx.lineTo(faceR + fs.w * 0.02, right.cy + dirY * right.rx * 0.2);
    ctx.stroke();
    ctx.restore();
  },
};
