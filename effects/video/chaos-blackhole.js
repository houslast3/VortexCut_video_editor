const hash = (n) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

let work = null;
function workCtx(w, h) {
  if (!work) work = document.createElement('canvas');
  if (work.width !== w || work.height !== h) {
    work.width = w;
    work.height = h;
  }
  const g = work.getContext('2d', { willReadFrequently: true });
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

export default {
  id: 'chaos-blackhole',
  name: 'Buraco Negro que Rasga o Vídeo',
  category: 'video',
  icon: '🕳️',
  description: 'Abre um buraco negro no ponto que você escolher: o vídeo é sugado em espiral, distorcido de verdade pixel a pixel, com anel de fótons, arcos de matéria e rachaduras que rasgam o quadro.',
  audioFx: { preset: 'space', mix: 0.5 },
  params: [
    { key: 'centerX', label: 'Centro X', min: 0.05, max: 0.95, step: 0.01, default: 0.5 },
    { key: 'centerY', label: 'Centro Y', min: 0.05, max: 0.95, step: 0.01, default: 0.42 },
    { key: 'power', label: 'Força', min: 0.2, max: 2, step: 0.01, default: 1 },
    { key: 'tear', label: 'Rasgar o vídeo', min: 0, max: 1, step: 0.01, default: 0.8 },
  ],
  applyToComposite(ctx, w, h, p, env) {
    const t = Math.max(0, Number(env.localTime) || 0);
    const prog = clamp01(Number(env.progress) || 0);
    const strength = Math.max(0.2, Number(p.power) || 1);
    const cx = clamp01(Number(p.centerX) || 0.5) * w;
    const cy = clamp01(Number(p.centerY) || 0.42) * h;
    const minS = Math.min(w, h);
    const reach = minS * (0.35 + 0.55 * clamp01(prog * 1.3)) * (0.7 + 0.3 * strength);
    const hole = minS * (0.012 + 0.16 * prog * strength);

    // --- warp espiral em meia resolução (rápido e sem serrilhado) ---
    const S = Math.min(0.55, 820 / Math.max(w, h));
    const W = Math.max(48, Math.round(w * S));
    const H = Math.max(32, Math.round(h * S));
    const g = workCtx(W, H);
    try { g.drawImage(ctx.canvas, 0, 0, w, h, 0, 0, W, H); } catch (e) { return; }
    let img;
    try { img = g.getImageData(0, 0, W, H); } catch (e) { return; }
    const src = new Uint8ClampedArray(img.data);
    const dst = img.data;
    const CCX = cx * S;
    const CCY = cy * S;
    const R = Math.max(2, reach * S);
    const HR = Math.max(1, hole * S);
    const swirl = 2.1 * strength + prog * 2.6;
    const pull = 0.28 + 0.55 * prog;
    for (let y = 0; y < H; y++) {
      const dy = y - CCY;
      for (let x = 0; x < W; x++) {
        const dx = x - CCX;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > R) continue;
        const fall = (1 - d / R) * (1 - d / R);
        const ang = Math.atan2(dy, dx) + swirl * fall;
        const rr = Math.max(HR * 0.55, d * (1 - pull * fall));
        let sx = CCX + Math.cos(ang) * rr;
        let sy = CCY + Math.sin(ang) * rr;
        sx = sx < 0 ? 0 : sx > W - 1.001 ? W - 1.001 : sx;
        sy = sy < 0 ? 0 : sy > H - 1.001 ? H - 1.001 : sy;
        const ix = sx | 0;
        const iy = sy | 0;
        const fx = sx - ix;
        const fy = sy - iy;
        const i00 = (iy * W + ix) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + W * 4;
        const i11 = i01 + 4;
        const di = (y * W + x) * 4;
        const dark = 0.12 + 0.88 * Math.min(1, d / Math.max(1, HR * 2.6));
        for (let c = 0; c < 3; c++) {
          const v0 = src[i00 + c] * (1 - fx) + src[i10 + c] * fx;
          const v1 = src[i01 + c] * (1 - fx) + src[i11 + c] * fx;
          dst[di + c] = (v0 * (1 - fy) + v1 * fy) * dark;
        }
      }
    }
    g.putImageData(img, 0, 0);
    ctx.drawImage(work, 0, 0, W, H, 0, 0, w, h);

    // --- horizonte de eventos + anel de fótons ---
    ctx.save();
    const horizon = ctx.createRadialGradient(cx, cy, Math.max(1, hole * 0.5), cx, cy, Math.max(2, hole * 1.3));
    horizon.addColorStop(0, 'rgba(0,0,0,1)');
    horizon.addColorStop(0.7, 'rgba(0,0,0,0.98)');
    horizon.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = horizon;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, hole * 1.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const wobble = 1 - 0.3 * Math.abs(Math.sin(t * 0.9));
    ctx.strokeStyle = 'rgba(255,222,160,0.85)';
    ctx.lineWidth = Math.max(1.2, hole * 0.075);
    ctx.shadowColor = 'rgba(255,170,70,0.9)';
    ctx.shadowBlur = hole * 0.55;
    ctx.beginPath();
    ctx.ellipse(cx, cy, hole * 1.35, hole * 1.2 * wobble, 0, 0, Math.PI * 2);
    ctx.stroke();
    // arcos de matéria girando
    ctx.strokeStyle = 'rgba(255,140,60,0.55)';
    ctx.lineWidth = Math.max(1, hole * 0.045);
    for (let i = 0; i < 4; i++) {
      const a0 = t * (0.7 + i * 0.22) + i * 1.7;
      ctx.beginPath();
      ctx.ellipse(cx, cy, hole * (1.7 + i * 0.28), hole * (1.25 + i * 0.2), 0.3 * i, a0, a0 + 1.1);
      ctx.stroke();
    }
    ctx.restore();

    // --- rachaduras (rasgando o vídeo) ---
    const tear = clamp01(Number(p.tear) || 0);
    if (tear > 0.01) {
      ctx.save();
      const n = Math.round(5 + tear * 7);
      for (let i = 0; i < n; i++) {
        const a = hash(i * 3.13) * Math.PI * 2 + t * 0.04;
        const len = minS * (0.3 + hash(i * 7.71) * 0.85) * tear * (0.55 + prog * 0.7);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        const steps = 6;
        for (let s = 1; s <= steps; s++) {
          const rr = (s / steps) * len;
          const aa = a + (hash(i * 11.3 + s) - 0.5) * 0.18;
          ctx.lineTo(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr);
        }
        const back = a + 0.05 + hash(i) * 0.05;
        ctx.lineTo(cx + Math.cos(back) * len * 0.4, cy + Math.sin(back) * len * 0.4);
        ctx.closePath();
        ctx.fillStyle = `rgba(2,2,5,${0.85 * tear})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.28 * tear})`;
        ctx.lineWidth = Math.max(1, minS * 0.0015);
        ctx.stroke();
      }
      ctx.restore();
    }

    // --- riscos sendo sugados ---
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 42; i++) {
      const a = hash(i * 2.7) * Math.PI * 2;
      const ph = (t * (0.9 + hash(i) * 1.2) + i / 42) % 1;
      const r0 = minS * 0.75 * (1 - ph);
      const r1 = r0 + minS * 0.1 * (1 - ph) + 2;
      ctx.globalAlpha = 0.22 * (1 - ph) * (0.4 + prog);
      ctx.strokeStyle = i % 4 === 0 ? '#ffe6b0' : '#9fd4ff';
      ctx.lineWidth = Math.max(1, minS * 0.0016 * (1 + (1 - ph)));
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.stroke();
    }
    ctx.restore();

    // --- fim: tudo escurece de vez ---
    if (prog > 0.82) {
      const k = (prog - 0.82) / 0.18;
      const fade = ctx.createRadialGradient(cx, cy, Math.max(1, hole), cx, cy, minS * 0.9);
      fade.addColorStop(0, `rgba(0,0,0,${0.9 * k})`);
      fade.addColorStop(0.7, `rgba(0,0,0,${0.5 * k})`);
      fade.addColorStop(1, `rgba(0,0,0,${0.15 * k})`);
      ctx.save();
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  },
};
