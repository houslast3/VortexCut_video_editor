/*
 * VortexChaos — helpers compartilhados dos efeitos "caos" (window.VortexChaos).
 *
 * A ideia é que todo efeito cômico consiga EMPILHAR as mesmas camadas:
 *   zoom de câmera + tremor, separação RGB/glitch, partículas, linhas de
 *   velocidade, anel de choque, clarão, vinheta, tinta de cor e texto de gibi.
 *
 * Tudo aqui é Canvas 2D puro e defensivo: nada de coordenada NaN, nada de
 * método que não existe no contexto de teste (setLineDash/roundRect são
 * opcionais) e nenhum estado que escape do save/restore.
 */

const TAU = Math.PI * 2;

const clamp01 = (v) => {
  const n = Number(v);
  return !Number.isFinite(n) ? 0 : (n < 0 ? 0 : n > 1 ? 1 : n);
};
const clamp = (v, a, b) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return a;
  return n < a ? a : n > b ? b : n;
};
const hash = (n) => {
  const x = Math.sin(Number(n) * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const easeOut = (v) => 1 - Math.pow(1 - clamp01(v), 3);

function randOf(env, i) {
  if (env && typeof env.rand === 'function') {
    const v = Number(env.rand(i));
    if (Number.isFinite(v)) return clamp01(v);
  }
  return hash(i);
}

/* Um único canvas de snapshot reaproveitado. */
let scratch = null;
function shot(ctx, w, h) {
  if (!ctx || !ctx.canvas) return null;
  try {
    if (!scratch) scratch = document.createElement('canvas');
    if (scratch.width !== w || scratch.height !== h) {
      scratch.width = w;
      scratch.height = h;
    }
    const g = scratch.getContext('2d');
    if (!g) return null;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.drawImage(ctx.canvas, 0, 0, w, h);
    return scratch;
  } catch (e) { return null; }
}

function blit(ctx, src, x, y, w, h) {
  if (!src) return false;
  try { ctx.drawImage(src, x, y, w, h); return true; } catch (e) { return false; }
}

function shakeOffset(time, amount, seed = 0) {
  const t = num(time);
  const a = Math.max(0, num(amount));
  return {
    x: (hash(Math.floor(t * 60) + seed * 7.1) - 0.5) * a,
    y: (hash(Math.floor(t * 60) + seed * 7.1 + 3.7) - 0.5) * a,
  };
}

/**
 * Câmera: desenha o snapshot com zoom/tremor/rotação em torno de um ponto.
 * `trail` repete o quadro em escalas ligeiramente diferentes (rastro barato).
 */
function camera(ctx, w, h, src, o = {}) {
  if (!src) return;
  const zoom = clamp(o.zoom == null ? 1 : o.zoom, 0.01, 20);
  const fx = clamp01(o.focusX == null ? 0.5 : o.focusX) * w;
  const fy = clamp01(o.focusY == null ? 0.5 : o.focusY) * h;
  const shake = Math.max(0, num(o.shake));
  const t = num(o.time);
  const s = shakeOffset(t, shake, num(o.seed));
  const ox = s.x + num(o.offsetX);
  const oy = s.y + num(o.offsetY);
  const rot = num(o.rotate);
  const trail = Math.max(0, Math.min(6, Math.round(num(o.trail))));
  const alpha = o.alpha == null ? 1 : clamp01(o.alpha);
  ctx.save();
  if (o.bg !== false) {
    ctx.fillStyle = o.bg || '#000';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.translate(fx + ox, fy + oy);
  ctx.rotate(rot);
  ctx.scale(zoom, zoom);
  ctx.translate(-fx, -fy);
  for (let i = trail; i >= 0; i--) {
    const grow = 1 + i * 0.022 * Math.max(0, zoom - 1);
    ctx.save();
    ctx.globalAlpha = i === 0 ? alpha : 0.16 * alpha;
    ctx.translate(fx, fy);
    ctx.scale(grow, grow);
    ctx.translate(-fx, -fy);
    blit(ctx, src, 0, 0, w, h);
    ctx.restore();
  }
  ctx.restore();
}

/** Separação de canais "barata": dois fantasmas deslocados em screen/lighter. */
function rgbSplit(ctx, w, h, src, o = {}) {
  if (!src) return;
  const amt = Math.max(0, num(o.amount));
  if (amt < 0.4) return;
  const ang = num(o.angle);
  const dx = Math.cos(ang) * amt;
  const dy = Math.sin(ang) * amt;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = o.mode || 'lighter';
  ctx.globalAlpha = clamp01(o.alpha == null ? 0.22 : o.alpha);
  blit(ctx, src, dx, dy, w, h);
  blit(ctx, src, -dx, -dy, w, h);
  ctx.restore();
}

/** Fatias horizontais deslocadas (fita VHS/glitch). */
function glitch(ctx, w, h, src, o = {}) {
  if (!src) return;
  const amount = Math.max(0, num(o.amount));
  if (amount < 0.01) return;
  const slices = Math.max(1, Math.min(30, Math.round(num(o.slices, 8))));
  const seed = num(o.seed);
  const t = num(o.time);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.globalAlpha = clamp01(o.alpha == null ? 0.85 : o.alpha);
  for (let i = 0; i < slices; i++) {
    const sy = hash(i * 3.1 + seed) * h;
    const sh = Math.max(1, h * (0.01 + hash(i * 5.7 + seed) * 0.07));
    const dx = (hash(Math.floor(t * 14) + i * 9.3 + seed) - 0.5) * w * amount * 0.16;
    blit(ctx, src, dx, sy, w, sh);
  }
  ctx.restore();
}

/** Tinta de cor por cima do quadro. */
function colorWash(ctx, w, h, o = {}) {
  const alpha = clamp01(o.alpha);
  if (alpha < 0.005) return;
  ctx.save();
  ctx.globalCompositeOperation = o.mode || 'soft-light';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = o.color || '#ff2e88';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Cor que troca rápido (festa/arco-íris). */
function hueFlash(ctx, w, h, o = {}) {
  const alpha = clamp01(o.alpha);
  if (alpha < 0.005) return;
  const hue = ((num(o.time) * num(o.speed, 180) + num(o.offset)) % 360 + 360) % 360;
  ctx.save();
  ctx.globalCompositeOperation = o.mode || 'overlay';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = `hsl(${hue.toFixed(1)}, 100%, 55%)`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function starPath(ctx, x, y, r) {
  const rr = Math.max(0.5, r);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const rad = i % 2 === 0 ? rr : rr * 0.38;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Partículas: faíscas (linhas), confete (retângulos), pontos, estrelas.
 * `progress` (0..1) controla o quanto já voaram; se omitido usa o tempo.
 */
function particles(ctx, w, h, o = {}) {
  const count = Math.max(0, Math.min(600, Math.round(num(o.count, 80))));
  if (!count) return;
  const x0 = (o.x == null ? 0.5 : clamp01(o.x)) * w;
  const y0 = (o.y == null ? 0.5 : clamp01(o.y)) * h;
  const spread = Math.max(1, num(o.spread, Math.min(w, h) * 0.7));
  const speed = Math.max(0.01, num(o.speed, 1));
  const t = num(o.time);
  const seed = num(o.seed);
  const gravity = num(o.gravity);
  const size = Math.max(0.5, num(o.size, Math.min(w, h) * 0.006));
  const alpha = clamp01(o.alpha == null ? 1 : o.alpha);
  const colors = Array.isArray(o.colors) && o.colors.length ? o.colors : ['#fff2a8', '#ffb13d', '#ff5b2e'];
  const shape = o.shape || 'spark';
  const prog = o.progress == null ? null : clamp01(o.progress);
  ctx.save();
  ctx.globalCompositeOperation = o.mode || 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const a = hash(i * 1.37 + seed) * TAU + t * num(o.spin, 0.25) * (hash(i * 2.9 + seed) - 0.5);
    const life = prog == null
      ? ((t * speed * (0.35 + hash(i * 4.1 + seed) * 1.1) + hash(i * 6.7 + seed)) % 1 + 1) % 1
      : prog;
    const dist = spread * life * (0.25 + hash(i * 3.3 + seed) * 0.95);
    const px = x0 + Math.cos(a) * dist;
    const py = y0 + Math.sin(a) * dist * 0.82 + gravity * life * life;
    const sz = Math.max(0.5, size * (0.35 + hash(i * 8.1 + seed) * 1.4));
    const fade = Math.max(0, 1 - life) * alpha;
    if (fade <= 0.004) continue;
    ctx.globalAlpha = fade * (0.35 + hash(i * 9.7 + seed) * 0.65);
    ctx.fillStyle = colors[i % colors.length];
    ctx.strokeStyle = ctx.fillStyle;
    if (shape === 'confetti') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 5 + i * 1.7);
      ctx.fillRect(-sz * 0.6, -sz * 0.3, sz * 1.2, sz * 0.6);
      ctx.restore();
    } else if (shape === 'dot') {
      ctx.beginPath();
      ctx.arc(px, py, sz, 0, TAU);
      ctx.fill();
    } else if (shape === 'star') {
      ctx.beginPath();
      starPath(ctx, px, py, sz * 1.6);
      ctx.fill();
    } else {
      // faísca com rastro
      const trail = Math.max(1.5, sz * (3 + hash(i * 5.5 + seed) * 6));
      ctx.lineWidth = Math.max(1, sz * 1.4);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - Math.cos(a) * trail, py - Math.sin(a) * trail);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Linhas de velocidade saindo de um ponto (mangá/anime). */
function speedLines(ctx, w, h, o = {}) {
  const count = Math.max(0, Math.min(160, Math.round(num(o.count, 36))));
  if (!count) return;
  const cx = (o.x == null ? 0.5 : clamp01(o.x)) * w;
  const cy = (o.y == null ? 0.5 : clamp01(o.y)) * h;
  const t = num(o.time);
  const intensity = clamp01(o.intensity == null ? 1 : o.intensity);
  const seed = num(o.seed);
  const minR = Math.min(w, h) * 0.18;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = o.color || 'rgba(255,255,255,0.7)';
  for (let i = 0; i < count; i++) {
    const a = hash(i * 3.7 + seed) * TAU + t * num(o.spin, 0.12);
    const r0 = minR * (0.9 + hash(i * 5.1 + seed) * 1.8);
    const r1 = r0 + Math.max(w, h) * (0.25 + hash(i * 9.3 + seed) * 0.8);
    ctx.globalAlpha = (0.08 + hash(i * 2.3 + seed) * 0.3) * intensity;
    ctx.lineWidth = Math.max(1, Math.min(w, h) * (0.0015 + hash(i * 7.7 + seed) * 0.0035));
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

/** Anel/onda de choque. `progress` 0..1. */
function shockRing(ctx, w, h, o = {}) {
  const p = clamp01(o.progress);
  if (p >= 0.999) return;
  const cx = (o.x == null ? 0.5 : clamp01(o.x)) * w;
  const cy = (o.y == null ? 0.5 : clamp01(o.y)) * h;
  const maxR = Math.max(4, num(o.maxR, Math.max(w, h) * 0.6));
  const r = Math.max(1, maxR * easeOut(p));
  const lw = Math.max(1, num(o.width, Math.min(w, h) * 0.01) * (1 - p) + 1);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = (1 - p) * clamp01(o.alpha == null ? 1 : o.alpha);
  ctx.strokeStyle = o.color || '#fff';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * clamp(num(o.squash, 1), 0.2, 1), 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function flash(ctx, w, h, o = {}) {
  const alpha = clamp01(o.alpha);
  if (alpha < 0.005) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = o.color || '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function vignette(ctx, w, h, o = {}) {
  const strength = clamp01(o.strength == null ? 0.45 : o.strength);
  if (strength < 0.005) return;
  const cx = (o.x == null ? 0.5 : clamp01(o.x)) * w;
  const cy = (o.y == null ? 0.5 : clamp01(o.y)) * h;
  const inner = Math.min(w, h) * clamp(num(o.inner, 0.22), 0.01, 0.9);
  const outer = Math.max(inner + 1, Math.max(w, h) * clamp(num(o.outer, 0.78), 0.1, 1.6));
  ctx.save();
  try {
    const g = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, o.color || `rgba(0,0,0,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } catch (e) { /* gradiente indisponível */ }
  ctx.restore();
}

function scanlines(ctx, w, h, o = {}) {
  const alpha = clamp01(o.alpha == null ? 0.2 : o.alpha);
  if (alpha < 0.005) return;
  const gap = Math.max(2, Math.round(num(o.gap, 3)));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = o.color || '#000';
  for (let y = 0; y < h; y += gap) ctx.fillRect(0, y, w, 1);
  ctx.restore();
}

/** Texto de gibi: contorno grosso + preenchimento + inclinação/pop. */
function comicText(ctx, w, h, text, o = {}) {
  const str = String(text == null ? '' : text);
  if (!str) return;
  const size = Math.max(8, num(o.size, Math.min(w, h) * 0.13));
  const x = (o.x == null ? 0.5 : clamp01(o.x)) * w;
  const y = (o.y == null ? 0.5 : clamp01(o.y)) * h;
  const pop = clamp(num(o.pop, 1), 0.05, 3);
  const rot = num(o.rotate);
  const alpha = clamp01(o.alpha == null ? 1 : o.alpha);
  if (alpha < 0.005) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(pop, pop);
  ctx.globalAlpha = alpha;
  ctx.font = `900 ${size.toFixed(1)}px ${o.font || '"Arial Black", Impact, "Segoe UI", sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, size * num(o.outline, 0.16));
  ctx.strokeStyle = o.stroke || '#140a12';
  ctx.strokeText(str, 0, 0);
  ctx.fillStyle = o.color || '#ffe14d';
  ctx.fillText(str, 0, 0);
  ctx.restore();
}

/**
 * Explosão em volta de um rosto/sujeito. Usa env.rect quando existe, então
 * funciona igual para efeito de rosto e para efeito de quadro inteiro.
 */
function faceBurst(ctx, w, h, env, o = {}) {
  const r = env && env.rect;
  const x = r ? clamp01(r.x + r.w / 2) : (o.x == null ? 0.5 : clamp01(o.x));
  const y = r ? clamp01(r.y + r.h / 2) : (o.y == null ? 0.5 : clamp01(o.y));
  const size = r ? Math.max(r.w, r.h) : 0.4;
  const p = clamp01(o.progress);
  const color = o.color || '#ffd24a';
  if (o.ring !== false) {
    shockRing(ctx, w, h, { x, y, progress: p, maxR: Math.max(w, h) * (0.15 + size * 0.9), color, width: Math.min(w, h) * 0.012 });
  }
  if (o.particles !== false) {
    particles(ctx, w, h, {
      count: o.count == null ? 90 : o.count,
      x, y,
      spread: Math.max(w, h) * (0.18 + size * 0.8),
      size: Math.min(w, h) * 0.005,
      colors: o.colors || [color, '#fff6c8', '#ff6a3d'],
      progress: p,
      seed: 11,
      gravity: h * 0.08,
    });
  }
}

/** Camada completa, para colar no fim de qualquer efeito. */
function layer(ctx, w, h, env, o = {}) {
  const t = num(env && env.localTime);
  const prog = clamp01(env && env.progress);
  const x = o.x == null ? 0.5 : o.x;
  const y = o.y == null ? 0.5 : o.y;
  if (o.rgb) {
    const src = o.src || shot(ctx, w, h);
    rgbSplit(ctx, w, h, src, { amount: o.rgb, angle: t * 3.1, alpha: o.rgbAlpha == null ? 0.2 : o.rgbAlpha });
  }
  if (o.glitch) {
    const src = o.src || shot(ctx, w, h);
    glitch(ctx, w, h, src, { amount: o.glitch, time: t, seed: 3.7, slices: o.slices || 7 });
  }
  if (o.wash) colorWash(ctx, w, h, { color: o.wash, alpha: o.washAlpha == null ? 0.22 : o.washAlpha, mode: o.washMode });
  if (o.hue) hueFlash(ctx, w, h, { time: t, alpha: o.hue, speed: o.hueSpeed || 180 });
  if (o.speedLines) speedLines(ctx, w, h, { x, y, time: t, intensity: o.speedLines, count: o.lineCount || 34, seed: 5 });
  if (o.particles) {
    particles(ctx, w, h, {
      count: o.particles, x, y, time: t, seed: 7,
      spread: Math.max(w, h) * 0.7,
      colors: o.colors,
      shape: o.shape || 'spark',
      gravity: o.gravity == null ? h * 0.12 : o.gravity,
    });
  }
  if (o.ring != null) shockRing(ctx, w, h, { x, y, progress: o.ring, maxR: Math.max(w, h) * 0.55, color: o.ringColor || '#fff' });
  if (o.text) {
    comicText(ctx, w, h, o.text, {
      x: o.textX == null ? 0.5 : o.textX,
      y: o.textY == null ? 0.22 : o.textY,
      size: o.textSize, color: o.textColor, rotate: o.textRotate,
      pop: o.textPop == null ? 1 : o.textPop, alpha: o.textAlpha,
    });
  }
  if (o.scanlines) scanlines(ctx, w, h, { alpha: o.scanlines, gap: o.scanGap });
  if (o.vignette) vignette(ctx, w, h, { strength: o.vignette, x, y });
  if (o.flash) flash(ctx, w, h, { alpha: o.flash, color: o.flashColor });
  return { t, prog };
}

export function installChaosFX() {
  if (window.VortexChaos) return window.VortexChaos;
  window.VortexChaos = {
    TAU, clamp, clamp01, hash, easeOut, num, randOf,
    shot, blit, shakeOffset, camera, rgbSplit, glitch, colorWash, hueFlash,
    particles, speedLines, shockRing, flash, vignette, scanlines, comicText,
    faceBurst, layer, starPath,
  };
  return window.VortexChaos;
}

export {
  TAU, clamp, clamp01, hash, easeOut, num, randOf,
  shot, blit, shakeOffset, camera, rgbSplit, glitch, colorWash, hueFlash,
  particles, speedLines, shockRing, flash, vignette, scanlines, comicText,
  faceBurst, layer, starPath,
};
