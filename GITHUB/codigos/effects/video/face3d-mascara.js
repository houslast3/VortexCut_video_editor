/** Cor hex -> rgba com transparência (para gradientes da máscara). */
function withAlpha(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return `rgba(138,125,255,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export default {
  id: 'face3d-mascara',
  name: 'Máscara 3D (buracos)',
  category: 'video',
  icon: '🎭',
  description: 'Máscara colada aos landmarks com BURACOS reais nos olhos e na boca — não cobre o rosto todo. Gira e inclina junto com a cabeça.',
  tracking: { detector: 'face', mode: 'full', shape: 'ellipse', feather: 4 },
  params: [
    { key: 'style', label: 'Estilo', type: 'select', options: [['escuro', 'Escuro'], ['neon', 'Neon'], ['caveira', 'Caveira'], ['metal', 'Metal'], ['gesso', 'Gesso']], default: 'escuro' },
    { key: 'color', label: 'Cor', type: 'color', default: '#12141d' },
    { key: 'color2', label: 'Cor da borda', type: 'color', default: '#8a7dff' },
    { key: 'size', label: 'Tamanho', min: -0.12, max: 0.35, step: 0.01, default: 0.05 },
    { key: 'holes', label: 'Buraco dos olhos/boca', min: 1, max: 1.6, step: 0.01, default: 1.16 },
    { key: 'opacity', label: 'Opacidade', min: 0.2, max: 1, step: 0.01, default: 0.97 },
    { key: 'glow', label: 'Brilho da borda', min: 0, max: 2, step: 0.01, default: 0.5 },
    { key: 'texture', label: 'Textura', min: 0, max: 1, step: 0.01, default: 0.35 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    if (!FX || !env.rect) return;
    const style = p.style || 'escuro';
    const box = FX.rectOf(env);
    const fs = FX.faceSize(env, w, h);
    const opacity = Math.max(0, Math.min(1, Number(p.opacity)));
    const pad = Number(p.size) || 0;
    const tex = Math.max(0, Math.min(1, Number(p.texture) || 0));
    // Tudo gira junto com a cabeça (linha dos olhos + cisalhamento do giro).
    FX.withHeadTransform(ctx, env, w, h, () => {
      if (!FX.faceMaskPath(ctx, env, w, h, { pad, holePad: Number(p.holes) || 1.16 })) return;
      ctx.save();
      ctx.globalAlpha = opacity;
      // A regra evenodd é o que abre os buracos nos olhos e na boca.
      ctx.clip('evenodd');
      const top = box.y * h;
      const bottom = (box.y + box.h) * h;
      const g = ctx.createLinearGradient(0, top, 0, bottom);
      if (style === 'caveira') {
        g.addColorStop(0, '#f7f3e8');
        g.addColorStop(0.55, '#ded5c2');
        g.addColorStop(1, '#a79e8c');
      } else if (style === 'metal') {
        g.addColorStop(0, '#eef2f7');
        g.addColorStop(0.42, '#97a3b2');
        g.addColorStop(0.6, '#f8fcff');
        g.addColorStop(1, '#6b7786');
      } else if (style === 'gesso') {
        g.addColorStop(0, '#f1ebe0');
        g.addColorStop(1, '#c6bdac');
      } else if (style === 'neon') {
        g.addColorStop(0, withAlpha(p.color, 0.5));
        g.addColorStop(1, withAlpha(p.color2, 0.72));
      } else {
        g.addColorStop(0, p.color || '#12141d');
        g.addColorStop(1, '#000000');
      }
      ctx.fillStyle = g;
      // Retângulo bem maior que o canvas: o contexto está ROTACIONADO e um
      // retângulo justo deixaria triângulos sem pintar nos cantos.
      ctx.fillRect(-w, -h, w * 3, h * 3);
      // Brilho de superfície (vidro/metal): segue o giro da cabeça.
      if (style === 'escuro' || style === 'metal' || style === 'neon') {
        ctx.globalAlpha = opacity * (style === 'metal' ? 0.5 : 0.22);
        const sh = ctx.createLinearGradient(box.x * w, top, (box.x + box.w) * w, bottom);
        sh.addColorStop(0, 'rgba(255,255,255,0.85)');
        sh.addColorStop(0.35, 'rgba(255,255,255,0.05)');
        sh.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sh;
        ctx.fillRect(-w, -h, w * 3, h * 3);
        ctx.globalAlpha = opacity;
      }
      // Textura determinística (grão do gesso / poros da caveira / speckle).
      if (tex > 0.01) {
        ctx.globalAlpha = opacity * tex * 0.5;
        ctx.fillStyle = style === 'caveira' ? '#6c6454' : style === 'gesso' ? '#8a7f6c' : '#ffffff';
        const n = 110;
        for (let i = 0; i < n; i++) {
          const rx = box.x + FX.noise2(i * 3.7, i * 1.3, 7) * box.w;
          const ry = box.y + FX.noise2(i * 1.9, i * 5.1, 11) * box.h;
          const r = Math.max(0.5, (FX.noise2(i * 2.3, i * 0.7, 3) * 1.4 + 0.35) * (fs.w / 300));
          ctx.beginPath();
          ctx.arc(rx * w, ry * h, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = opacity;
      }
      // Sulcos: o gesso racha e a caveira ganha o maxilar serrilhado.
      if (style === 'gesso' || style === 'caveira') {
        ctx.globalAlpha = opacity * 0.45;
        ctx.strokeStyle = style === 'caveira' ? 'rgba(70,64,52,0.8)' : 'rgba(120,110,96,0.7)';
        ctx.lineWidth = Math.max(1, fs.w * 0.006);
        const lines = style === 'caveira' ? 5 : 4;
        for (let i = 1; i <= lines; i++) {
          const t = i / (lines + 1);
          ctx.beginPath();
          ctx.moveTo(box.x * w, (box.y + box.h * (0.55 + t * 0.4)) * h);
          ctx.lineTo((box.x + box.w) * w, (box.y + box.h * (0.52 + t * 0.42)) * h);
          ctx.stroke();
        }
        ctx.globalAlpha = opacity;
      }
      ctx.restore();
      // Borda (e as bordas dos buracos, que ficam acesas).
      const glow = Math.max(0, Number(p.glow) || 0);
      if (glow > 0.01) {
        FX.faceMaskPath(ctx, env, w, h, { pad, holePad: Number(p.holes) || 1.16 });
        ctx.save();
        ctx.globalAlpha = Math.min(1, opacity + 0.05);
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = p.color2 || '#8a7dff';
        ctx.shadowColor = p.color2 || '#8a7dff';
        ctx.shadowBlur = Math.min(48, fs.w * 0.09 * glow);
        ctx.lineWidth = Math.max(1, fs.w * 0.012 * (0.6 + glow * 0.4));
        ctx.stroke();
        ctx.restore();
      }
    });
  },
};
