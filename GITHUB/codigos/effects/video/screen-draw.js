export default {
  id: 'screen-draw',
  name: 'Desenho na Tela',
  category: 'video',
  icon: '✏️',
  description: 'Rabiscos, círculos e setas animados por cima do vídeo. Se houver rosto, acompanha olhos e boca.',
  params: [
    { key: 'style', label: 'Traço', type: 'select', default: 0, options: [
      { value: 0, label: 'Círculo' },
      { value: 1, label: 'Rabisco' },
      { value: 2, label: 'Seta' },
      { value: 3, label: 'Sublinhado' },
    ] },
    { key: 'color', label: 'Cor', type: 'color', default: '#ff2ea6' },
    { key: 'width', label: 'Espessura', min: 0.002, max: 0.03, step: 0.001, default: 0.008 },
    { key: 'size', label: 'Tamanho', min: 0.08, max: 0.8, step: 0.005, default: 0.28 },
    { key: 'followFace', label: 'Seguir rosto/olhos', type: 'bool', default: true },
    { key: 'speed', label: 'Velocidade do traço', min: 0.2, max: 3, step: 0.01, default: 1.1 },
    { key: 'glow', label: 'Brilho', min: 0, max: 1, step: 0.01, default: 0.45 },
  ],
  draw(ctx, w, h, p, env) {
    const FX = window.VortexFX3D;
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = Math.max(0, Math.min(1, Number(env.progress) || 0));
    const speed = Math.max(0.05, Number(p.speed) || 1);
    const k = Math.min(1, prog * speed);
    if (k <= 0.01) return;
    const color = p.color || '#ff2ea6';
    const lw = Math.max(1, (Number(p.width) || 0.008) * Math.min(w, h));
    const size = Math.max(0.05, Number(p.size) || 0.28);
    let cx = w / 2;
    let cy = h / 2;
    let rx = w * size * 0.5;
    let ry = h * size * 0.5;
    if (p.followFace && env.rect) {
      cx = (env.rect.x + env.rect.w / 2) * w;
      cy = (env.rect.y + env.rect.h / 2) * h;
      rx = env.rect.w * w * 0.58;
      ry = env.rect.h * h * 0.58;
    }
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = lw * 5 * (Number(p.glow) || 0);
    const style = Number(p.style) || 0;
    ctx.beginPath();
    if (style === 0) {
      // Círculo desenhado no sentido horário.
      const steps = 72;
      const n = Math.max(2, Math.round(steps * k));
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI / 2 + (i / steps) * Math.PI * 2;
        const x = cx + Math.cos(a) * rx;
        const y = cy + Math.sin(a) * ry;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
    } else if (style === 1) {
      // Rabisco que cresce com o progresso.
      const n = Math.max(4, Math.round(90 * k));
      for (let i = 0; i < n; i++) {
        const a = i * 0.42 + t * 0.6;
        const r = (i / n) * 1.0;
        const x = cx + Math.cos(a) * rx * r + Math.sin(i * 1.7) * rx * 0.06;
        const y = cy + Math.sin(a * 1.3) * ry * r + Math.cos(i * 1.9) * ry * 0.05;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
    } else if (style === 2) {
      // Seta apontando para o centro.
      const x0 = cx - rx * 1.15;
      const y0 = cy - ry * 0.85;
      const x1 = cx - rx * 0.15;
      const y1 = cy - ry * 0.1;
      const xe = x0 + (x1 - x0) * k;
      const ye = y0 + (y1 - y0) * k;
      ctx.moveTo(x0, y0);
      ctx.lineTo(xe, ye);
      if (k > 0.85) {
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const ah = Math.max(8, lw * 5);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - Math.cos(ang - 0.45) * ah, y1 - Math.sin(ang - 0.45) * ah);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - Math.cos(ang + 0.45) * ah, y1 - Math.sin(ang + 0.45) * ah);
      }
    } else {
      const x0 = cx - rx;
      const x1 = cx + rx;
      const y = cy + ry * 0.95;
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + (x1 - x0) * k, y);
    }
    ctx.stroke();
    ctx.restore();
  },
};
