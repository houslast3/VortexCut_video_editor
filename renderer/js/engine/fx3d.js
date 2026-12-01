/*
 * VortexFX3D — helpers dos efeitos faciais 3D (window.VortexFX3D).
 *
 * Tudo usa os 478 landmarks do MediaPipe e a pose 3D da cabeça (Jeeliz ou a
 * matriz do FaceLandmarker). O warp é feito nos pixels reais, com borda
 * suave, então o rosto se deforma de verdade — sem desenhar olhos/bocas
 * falsos por cima.
 */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function features(env) { return env && env.rect && env.rect.features ? env.rect.features : null; }
function rectOf(env) { return (env && env.rect) || null; }

/** Ponto normalizado (0..1 dentro da caixa do rosto) -> pixels do canvas. */
function facePoint(env, x, y, w, h) {
  const r = rectOf(env);
  if (!r) return { x: w / 2, y: h / 2 };
  return { x: (r.x + x * r.w) * w, y: (r.y + y * r.h) * h };
}

function faceSize(env, w, h) {
  const r = rectOf(env);
  if (!r) return { w: w * 0.4, h: h * 0.4 };
  return { w: r.w * w, h: r.h * h };
}

/** Pose 3D normalizada da cabeça. */
function head3d(env) {
  const f = features(env);
  const hd = (f && f.head3d) || (f && f.head) || {};
  return {
    yaw: clamp(Number(hd.yaw) || 0, -1.2, 1.2),
    pitch: clamp(Number(hd.pitch) || 0, -1, 1),
    roll: clamp(Number(hd.roll) || 0, -1.2, 1.2),
    z: Number(hd.z) || 0,
    source: hd.source || 'landmarks',
  };
}

/**
 * Warp bilinear de uma região com peso alfa por pixel. `map(x, y, W, H)`
 * devolve de onde o pixel deve ser lido; `alpha(x, y, W, H)` é o peso (0..1).
 */
function warpSoft(ctx, x0, y0, w, h, map, alpha) {
  const X = Math.max(0, Math.floor(x0));
  const Y = Math.max(0, Math.floor(y0));
  const W = Math.max(2, Math.min(ctx.canvas.width - X, Math.floor(w)));
  const H = Math.max(2, Math.min(ctx.canvas.height - Y, Math.floor(h)));
  let img;
  try { img = ctx.getImageData(X, Y, W, H); } catch (e) { return; }
  const src = new Uint8ClampedArray(img.data);
  const dst = img.data;
  const sample = (px, py, c) => {
    const x = clamp(px, 0, W - 1.001);
    const y = clamp(py, 0, H - 1.001);
    const ix = x | 0;
    const iy = y | 0;
    const fx = x - ix;
    const fy = y - iy;
    const i00 = (iy * W + ix) * 4 + c;
    const i10 = (iy * W + ix + 1) * 4 + c;
    const i01 = ((iy + 1) * W + ix) * 4 + c;
    const i11 = ((iy + 1) * W + ix + 1) * 4 + c;
    return (src[i00] * (1 - fx) + src[i10] * fx) * (1 - fy) + (src[i01] * (1 - fx) + src[i11] * fx) * fy;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const a = alpha(x, y, W, H);
      if (a <= 0.002) continue;
      const p = map(x, y, W, H);
      const di = (y * W + x) * 4;
      dst[di] = src[di] * (1 - a) + sample(p.x, p.y, 0) * a;
      dst[di + 1] = src[di + 1] * (1 - a) + sample(p.x, p.y, 1) * a;
      dst[di + 2] = src[di + 2] * (1 - a) + sample(p.x, p.y, 2) * a;
    }
  }
  ctx.putImageData(img, X, Y);
}

/** Infla/achata uma elipse (olho, boca, bochecha) com queda suave. */
function warpEllipse(ctx, cx, cy, rx, ry, { k = 1, soft = 0.7, alpha = 1 } = {}) {
  if (!(rx > 1) || !(ry > 1) || Math.abs(k - 1) < 0.001) return;
  const pad = 1.35;
  warpSoft(
    ctx, cx - rx * pad, cy - ry * pad, rx * 2 * pad, ry * 2 * pad,
    (x, y, W, H) => {
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - H / 2) / (H / 2);
      const d = Math.hypot(dx, dy);
      const g = Math.max(0, 1 - d * d) * alpha;
      const s = 1 / (1 + (k - 1) * g);
      return { x: W / 2 + dx * (W / 2) * s, y: H / 2 + dy * (H / 2) * s };
    },
    (x, y, W, H) => {
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - H / 2) / (H / 2);
      return 1 - smooth(soft * 0.5, 1, Math.hypot(dx, dy));
    },
  );
}

/** Rotação/liquify radial com borda invisível. */
function warpSwirl(ctx, cx, cy, R, { strength = 1, pinch = 0, spin = 0, soft = 0.8 } = {}) {
  if (!(R > 1)) return;
  warpSoft(
    ctx, cx - R * 1.3, cy - R * 1.3, R * 2.6, R * 2.6,
    (x, y, W, H) => {
      const dx = x - W / 2;
      const dy = y - H / 2;
      const d = Math.hypot(dx, dy) / R;
      if (d > 1) return { x, y };
      const fall = Math.pow(1 - d, 2) * strength;
      const ang = -spin * fall;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const sc = 1 + pinch * fall;
      return { x: W / 2 + (dx * cos - dy * sin) * sc, y: H / 2 + (dx * sin + dy * cos) * sc };
    },
    (x, y, W, H) => 1 - smooth(soft, 1, Math.hypot(x - W / 2, y - H / 2) / R),
  );
}

/**
 * Inclinação REAL da cabeça no plano da imagem (radianos).
 *
 * A linha dos olhos é o que o espectador lê como "rosto torto". Usar só a pose
 * 3D da matriz (roll * 0.35) deixava o acessório quase sempre em pé enquanto a
 * cabeça já estava inclinada — o efeito "não acompanhava" a rotação.
 */
function faceAngle(env, w, h) {
  const eyes = eyeInfo(env, w, h);
  if (eyes && eyes.length >= 2) {
    const a = eyes[0].cx <= eyes[1].cx ? eyes[0] : eyes[1];
    const b = a === eyes[0] ? eyes[1] : eyes[0];
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    if (Math.hypot(dx, dy) > 1) return clamp(Math.atan2(dy, dx), -0.8, 0.8);
  }
  const hd = head3d(env);
  return clamp(Number(hd.roll) || 0, -0.8, 0.8);
}

/**
 * Contexto transformado no centro do rosto: rotação da linha dos olhos +
 * cisalhamento (giro horizontal) + compressão (inclinação). Tudo que é
 * desenhado dentro passa a girar junto com a cabeça.
 */
function withHeadTransform(ctx, env, w, h, fn) {
  const r = rectOf(env);
  const hd = head3d(env);
  const fs = faceSize(env, w, h);
  const cx = r ? (r.x + r.w / 2) * w : w / 2;
  const cy = r ? (r.y + r.h / 2) * h : h / 2;
  const angle = faceAngle(env, w, h);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  // skew simula o giro horizontal; escala vertical simula a inclinação.
  ctx.transform(1, 0, -hd.yaw * 0.24, 1, 0, 0);
  ctx.scale(1 - Math.abs(hd.yaw) * 0.1, 1 - Math.abs(hd.pitch) * 0.07);
  ctx.translate(-cx, -cy);
  try { fn({ cx, cy, fs, hd, r, angle }); } finally { ctx.restore(); }
}

/** Contorno do rosto em pixels (usado por acessórios/neon). */
function ovalPath(ctx, env, w, h) {
  const f = features(env);
  const loop = f && f.parts && f.parts.face ? f.parts.face : (f && f.oval);
  if (!loop || loop.length < 3) return false;
  ctx.beginPath();
  for (let i = 0; i < loop.length; i++) {
    const p = facePoint(env, loop[i][0], loop[i][1], w, h);
    if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
  }
  ctx.closePath();
  return true;
}

function loopPath(ctx, loop, env, w, h) {
  if (!loop || loop.length < 3) return false;
  ctx.beginPath();
  for (let i = 0; i < loop.length; i++) {
    const p = facePoint(env, loop[i][0], loop[i][1], w, h);
    if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
  }
  ctx.closePath();
  return true;
}

/**
 * MÁSCARA do rosto com BURACOS.
 *
 * O contorno vem do oval real dos landmarks; os olhos e a boca entram como
 * sub-caminhos, então o preenchimento tem de ser feito com a regra `evenodd`:
 * o que fica dentro dos olhos/boca NÃO é pintado (o buraco do filtro do
 * TikTok). Assim o efeito não cobre o rosto todo.
 */
function faceOutline(env, pad = 0) {
  const f = features(env);
  const loop = (f && f.parts && f.parts.face) || (f && f.oval) || null;
  if (!loop || loop.length < 3) return [];
  const k = 1 + clamp(Number(pad) || 0, -0.35, 0.6);
  if (Math.abs(k - 1) < 1e-4) return loop;
  let cx = 0;
  let cy = 0;
  for (const p of loop) { cx += p[0]; cy += p[1]; }
  cx /= loop.length;
  cy /= loop.length;
  return loop.map((p) => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]);
}

/** Expande/encolhe um loop em torno do próprio centro (buracos um pouco maiores). */
function scaleLoop(loop, k) {
  if (!loop || loop.length < 3 || Math.abs(k - 1) < 1e-4) return loop;
  let cx = 0;
  let cy = 0;
  for (const p of loop) { cx += p[0]; cy += p[1]; }
  cx /= loop.length;
  cy /= loop.length;
  return loop.map((p) => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]);
}

/** Adiciona um loop como NOVO sub-caminho (sem beginPath: os buracos precisam disso). */
function addLoop(ctx, loop, env, w, h) {
  if (!loop || loop.length < 3) return 0;
  let n = 0;
  for (const q of loop) {
    const p = facePoint(env, q[0], q[1], w, h);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (!n) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    n++;
  }
  if (n) ctx.closePath();
  return n;
}

/**
 * Prepara o caminho da máscara no ctx (sem preencher). Use
 * `ctx.fill('evenodd')` / `ctx.clip('evenodd')` depois.
 *
 * opts.pad      — engorda (+) ou afina (-) o contorno do rosto
 * opts.holes    — 'both' | 'eyes' | 'mouth' | 'none'
 * opts.holePad  — quanto os buracos crescem (1.2 = 20% maiores)
 */
function faceMaskPath(ctx, env, w, h, opts = {}) {
  const f = features(env);
  if (!f) return false;
  const outer = faceOutline(env, opts.pad);
  if (outer.length < 3) return false;
  ctx.beginPath();
  if (addLoop(ctx, outer, env, w, h) < 3) return false;
  const holes = opts.holes == null ? 'both' : opts.holes;
  if (holes === 'none') return true;
  const k = Math.max(1, Number(opts.holePad) || 1.14);
  const list = [];
  if (holes === 'both' || holes === 'eyes') for (const loop of (f.parts && f.parts.eyes) || []) list.push(scaleLoop(loop, k));
  if ((holes === 'both' || holes === 'mouth') && f.parts && f.parts.mouth) list.push(scaleLoop(f.parts.mouth, k));
  for (const loop of list) addLoop(ctx, loop, env, w, h);
  return true;
}

/** Olhos e boca do rosto (com fallback relativo). */
function eyesOf(env) {
  const f = features(env);
  return f && f.eyes && f.eyes.length ? f.eyes : null;
}
function mouthOf(env) {
  const f = features(env);
  return (f && f.mouth) || null;
}

/** Caminho da pele (contorno do rosto) em pixels. */
function skinPath(ctx, env, w, h) {
  return ovalPath(ctx, env, w, h);
}

/** Caminho dos lábios (loop da boca) em pixels. */
function mouthPath(ctx, env, w, h) {
  const f = features(env);
  const loop = f && f.mouth && f.mouth.loop;
  return loopPath(ctx, loop, env, w, h);
}

/** Caminho de um olho (loop) em pixels. */
function eyePath(ctx, env, w, h, index = 0) {
  const f = features(env);
  const loop = f && f.parts && f.parts.eyes && f.parts.eyes[index];
  if (!loop) return false;
  return loopPath(ctx, loop, env, w, h);
}

/** Converte um loop de landmarks (normalizado na caixa) para pixels. */
function loopPoints(loop, env, w, h) {
  const pts = [];
  for (const p of loop || []) {
    const x = Array.isArray(p) ? p[0] : p && p.x;
    const y = Array.isArray(p) ? p[1] : p && p.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const q = facePoint(env, x, y, w, h);
    if (Number.isFinite(q.x) && Number.isFinite(q.y)) pts.push(q);
  }
  return pts;
}

/** Caixa em pixels de um conjunto de pontos. */
function loopBounds(pts) {
  if (!pts || !pts.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

/**
 * Olhos REAIS em pixels: contorno (loop), centro e caixa de cada olho.
 * O contorno é o que faz o acessório girar junto com a cabeça sem chutar
 * coordenadas (antes se usava só uma elipse aproximada).
 */
function eyeInfo(env, w, h) {
  const f = features(env);
  const loops = (f && f.parts && f.parts.eyes) || [];
  const out = [];
  for (const loop of loops) {
    const pts = loopPoints(loop, env, w, h);
    const b = loopBounds(pts);
    if (!b || b.w < 1 || b.h < 0.5) continue;
    out.push({ pts, ...b });
  }
  if (out.length) return out;
  // Fallback: caixa de cada olho guardada nas features.
  const eyes = eyesOf(env);
  for (const e of eyes || []) {
    const c = facePoint(env, e.x, e.y, w, h);
    const fs = faceSize(env, w, h);
    const ew = Math.max(2, (e.rx || 0.1) * fs.w * 1.35);
    const eh = Math.max(1.5, (e.ry || 0.08) * fs.h * 1.2);
    out.push({ pts: null, x0: c.x - ew / 2, y0: c.y - eh / 2, x1: c.x + ew / 2, y1: c.y + eh / 2, w: ew, h: eh, cx: c.x, cy: c.y });
  }
  return out;
}

/** Boca real em pixels (contorno + centro + tamanho). */
function mouthInfo(env, w, h) {
  const f = features(env);
  const loop = f && f.parts && f.parts.mouth;
  const b = loopBounds(loopPoints(loop, env, w, h));
  if (b && b.w > 1) return b;
  const m = mouthOf(env);
  if (!m) return null;
  const c = facePoint(env, m.x, m.y, w, h);
  const fs = faceSize(env, w, h);
  const mw = Math.max(2, m.w * fs.w);
  const mh = Math.max(2, m.h * fs.h);
  return { x0: c.x - mw / 2, y0: c.y - mh / 2, x1: c.x + mw / 2, y1: c.y + mh / 2, w: mw, h: mh, cx: c.x, cy: c.y };
}

/** Inclinação (rad) da linha dos olhos: acompanha a rolagem real da cabeça. */
function eyeAxis(eyes) {
  if (!eyes || eyes.length < 2) return 0;
  const a = eyes[0];
  const b = eyes[1];
  if (Math.hypot(b.cx - a.cx, b.cy - a.cy) < 1) return 0;
  return Math.atan2(b.cy - a.cy, b.cx - a.cx);
}

/** Ruído 2D determinístico (0..1) para texturas/tatuagens. */
function noise2(x, y, seed = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Valor suavizado tipo value-noise, bom para pedra/pele. */
function smoothNoise(x, y, seed = 1) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = noise2(xi, yi, seed);
  const b = noise2(xi + 1, yi, seed);
  const c = noise2(xi, yi + 1, seed);
  const d = noise2(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

/** Ponto do rosto (em coords da caixa) em pixels. */
function px(env, p, w, h) {
  const q = facePoint(env, p.x, p.y, w, h);
  return { x: q.x, y: q.y };
}

function seeded(env, i) {
  if (env && typeof env.rand === 'function') return env.rand(i);
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function installFX3D() {
  if (window.VortexFX3D) return window.VortexFX3D;
  window.VortexFX3D = {
    clamp, smooth, features, rectOf, facePoint, faceSize, head3d,
    warpSoft, warpEllipse, warpSwirl, withHeadTransform, ovalPath, loopPath,
    skinPath, mouthPath, eyePath, noise2, smoothNoise, px,
    eyesOf, mouthOf, seeded,
    loopPoints, loopBounds, eyeInfo, mouthInfo, eyeAxis,
    faceAngle, faceOutline, scaleLoop, addLoop, faceMaskPath,
  };
  return window.VortexFX3D;
}

export {
  clamp, smooth, features, rectOf, facePoint, faceSize, head3d, warpSoft, warpEllipse, warpSwirl,
  withHeadTransform, ovalPath, loopPath, eyesOf, mouthOf, seeded, loopPoints, loopBounds,
  eyeInfo, mouthInfo, eyeAxis, faceAngle, faceOutline, scaleLoop, addLoop, faceMaskPath,
};
