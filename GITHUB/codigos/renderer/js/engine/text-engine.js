/*
 * VortexText 2 — motor de texto dos efeitos.
 *
 * Toda a renderização de texto do app passa por aqui (window.VortexText).
 * É 2D Canvas puro: determinístico (mesmo tempo = mesmo pixel), funciona no
 * preview e no render offline do FFmpeg, sem depender de tela/GPU/three.js.
 *
 * Parâmetros universais (TEXT_BASE_PARAMS) valem para TODOS os estilos:
 * cor, cor da sombra, sombra on/off, fonte, peso, espaçamento, entrada, saída,
 * 3D, textura, borda neon e brilho. O estilo só desenha o miolo; o motor
 * aplica o resto.
 *
 * Para criar um estilo novo: adicione uma entrada em STYLES com
 *   draw(ctx, w, h, p, env, k)
 * onde k.draw(texto, x, y, px, opções) desenha letras com os parâmetros
 * universais já aplicados. Veja docs/TEXT_API.md.
 */

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeIn = (t) => Math.pow(clamp01(t), 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeBack = (t) => {
  const c = 1.70158;
  const x = clamp01(t) - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
};
const hash = (n) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const rnd = (env, i) => (env && typeof env.rand === 'function' ? env.rand(i) : hash(i));

export const FONTS = {
  inter: '"Inter", "Segoe UI", system-ui, sans-serif',
  black: '"Arial Black", "Segoe UI Black", Impact, sans-serif',
  impact: 'Impact, "Arial Black", sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"Cascadia Mono", Consolas, "Courier New", monospace',
  rounded: '"Trebuchet MS", "Segoe UI", sans-serif',
  comic: '"Comic Sans MS", "Segoe UI", cursive',
  condensed: '"Franklin Gothic Medium", "Arial Narrow", sans-serif',
};

export const TEXT_BASE_PARAMS = [
  { key: 'text', label: 'Texto', type: 'text', default: 'VORTEX' },
  { key: 'size', label: 'Tamanho', min: 0.02, max: 0.5, step: 0.005, default: 0.12 },
  { key: 'font', label: 'Fonte', type: 'select', default: 'black', options: [
    { value: 'inter', label: 'Inter' }, { value: 'black', label: 'Arial Black' },
    { value: 'impact', label: 'Impact' }, { value: 'serif', label: 'Georgia' },
    { value: 'mono', label: 'Monoespaçada' }, { value: 'rounded', label: 'Trebuchet' },
    { value: 'comic', label: 'Comic' }, { value: 'condensed', label: 'Condensada' },
  ] },
  { key: 'weight', label: 'Peso', type: 'select', default: '900', options: [
    { value: '400', label: 'Normal' }, { value: '600', label: 'Médio' },
    { value: '700', label: 'Negrito' }, { value: '900', label: 'Preto' },
  ] },
  { key: 'letterSpacing', label: 'Espaçamento', min: -0.1, max: 0.5, step: 0.005, default: 0 },
  { key: 'color', label: 'Cor', type: 'color', default: '#ffffff' },
  { key: 'color2', label: 'Cor 2 (degradê)', type: 'color', default: '' },
  { key: 'align', label: 'Alinhamento', type: 'select', default: 'center', options: [
    { value: 'center', label: 'Centro' }, { value: 'left', label: 'Esquerda' }, { value: 'right', label: 'Direita' },
  ] },
  { key: 'placement', label: 'Posição', type: 'select', default: 'center', options: [
    { value: 'center', label: 'Centro' }, { value: 'lower', label: 'Parte de baixo' }, { value: 'upper', label: 'Parte de cima' },
  ] },
  { key: 'shadow', label: 'Sombra', type: 'bool', default: true },
  { key: 'shadowColor', label: 'Cor da sombra', type: 'color', default: '#000000' },
  { key: 'shadowBlur', label: 'Desfoque da sombra', min: 0, max: 1, step: 0.005, default: 0.12 },
  { key: 'shadowX', label: 'Sombra X', min: -0.5, max: 0.5, step: 0.005, default: 0.04 },
  { key: 'shadowY', label: 'Sombra Y', min: -0.5, max: 0.5, step: 0.005, default: 0.05 },
  { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.4 },
  { key: 'glowColor', label: 'Cor do brilho', type: 'color', default: '#22d3ee' },
  { key: 'neon', label: 'Borda neon', type: 'bool', default: false },
  { key: 'neonColor', label: 'Cor do neon', type: 'color', default: '#ff2ea6' },
  { key: 'neonWidth', label: 'Espessura do neon', min: 0.005, max: 0.08, step: 0.001, default: 0.018 },
  { key: 'mode3d', label: '3D (extrusão)', type: 'bool', default: false },
  { key: 'depth', label: 'Profundidade 3D', min: 0.01, max: 0.3, step: 0.005, default: 0.07 },
  { key: 'angle3d', label: 'Ângulo 3D', min: -180, max: 180, step: 1, default: 45 },
  { key: 'texture', label: 'Textura', type: 'select', default: 'none', options: [
    { value: 'none', label: 'Nenhuma' }, { value: 'metal', label: 'Metal' },
    { value: 'paper', label: 'Papel' }, { value: 'wood', label: 'Madeira' },
    { value: 'noise', label: 'Ruído' }, { value: 'dots', label: 'Pontos' },
  ] },
  { key: 'textureAmount', label: 'Força da textura', min: 0, max: 1, step: 0.01, default: 0.75 },
  { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'fade', options: [
    { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    { value: 'zoom', label: 'Zoom' }, { value: 'slide', label: 'Deslizar' },
    { value: 'pop', label: 'Pop' }, { value: 'wipe', label: 'Varredura' },
  ] },
  { key: 'exit', label: 'Animação de saída', type: 'select', default: 'fade', options: [
    { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    { value: 'zoom', label: 'Zoom' }, { value: 'slide', label: 'Deslizar' },
    { value: 'wipe', label: 'Varredura' },
  ] },
  { key: 'enterSpeed', label: 'Velocidade da entrada', min: 0.05, max: 2, step: 0.01, default: 0.45 },
  { key: 'exitSpeed', label: 'Velocidade da saída', min: 0.05, max: 2, step: 0.01, default: 0.45 },
  { key: 'soundOffset', label: 'Som em (s)', min: 0, max: 10, step: 0.01, default: 0 },
  { key: 'soundVolume', label: 'Volume do som', min: 0, max: 2, step: 0.01, default: 0.8 },
];

export function baseParams(extra = []) {
  const seen = new Set();
  const out = [];
  for (const p of [...TEXT_BASE_PARAMS, ...extra]) {
    if (seen.has(p.key)) continue;
    seen.add(p.key);
    out.push(p);
  }
  return out;
}

function colorOf(p) {
  return p.color || '#ffffff';
}

function gradientFor(ctx, p, x, y, size) {
  if (!p.color2) return colorOf(p);
  const g = ctx.createLinearGradient(0, y - size * 0.6, 0, y + size * 0.55);
  g.addColorStop(0, colorOf(p));
  g.addColorStop(1, p.color2);
  return g;
}

function fontFor(p, px) {
  const weight = p.weight || '900';
  return `${weight} ${Math.max(8, px)}px ${FONTS[p.font] || FONTS.black}`;
}

function shade(hex, amount) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#000000');
  if (!m) return hex || '#000000';
  const ch = [1, 2, 3].map((i) => {
    const v = Math.round(Math.max(0, Math.min(255, parseInt(m[i], 16) * amount)));
    return v.toString(16).padStart(2, '0');
  });
  return `#${ch.join('')}`;
}

/** Desenha uma linha de texto com todos os parâmetros universais aplicados. */
function drawLine(ctx, text, x, y, px, p, env, o = {}) {
  if (!text) return;
  const alpha = o.alpha == null ? 1 : o.alpha;
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = fontFor(p, px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  try { ctx.letterSpacing = `${(Number(p.letterSpacing) || 0) * px}px`; } catch (e) { /* opcional */ }
  if (o.rotate) {
    ctx.translate(x, y);
    ctx.rotate(o.rotate);
    ctx.translate(-x, -y);
  }
  if (o.transform) ctx.transform(...o.transform);

  const depth = p.mode3d ? Math.max(0, Number(p.depth) || 0.07) * px : 0;
  const ang = ((Number(p.angle3d) || 45) * Math.PI) / 180;
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  // Extrusão: camadas do fundo para a frente, cada uma mais escura.
  if (depth > 0.4) {
    const steps = Math.min(48, Math.max(2, Math.round(depth / 1.2)));
    for (let i = steps; i >= 1; i--) {
      const t = i / steps;
      ctx.fillStyle = shade(o.extrudeColor || colorOf(p), 0.35 + 0.4 * (1 - t));
      ctx.fillText(text, x + dx * depth * t, y + dy * depth * t);
    }
  }

  const paint = gradientFor(ctx, p, x, y, px);
  if (p.neon) {
    ctx.save();
    ctx.strokeStyle = p.neonColor || '#ff2ea6';
    ctx.lineWidth = Math.max(1, px * (Number(p.neonWidth) || 0.018));
    ctx.lineJoin = 'round';
    ctx.shadowColor = p.neonColor || '#ff2ea6';
    ctx.shadowBlur = px * 0.35;
    ctx.strokeText(text, x, y);
    ctx.restore();
  }
  if (p.shadow) {
    ctx.save();
    ctx.shadowColor = p.shadowColor || '#000000';
    ctx.shadowBlur = px * (Number(p.shadowBlur) || 0.12);
    ctx.shadowOffsetX = px * (Number(p.shadowX) || 0);
    ctx.shadowOffsetY = px * (Number(p.shadowY) || 0);
    ctx.fillStyle = 'rgba(0,0,0,0.001)';
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  const glow = Number(p.glow) || 0;
  if (glow > 0.01) {
    ctx.save();
    ctx.shadowColor = p.glowColor || colorOf(p);
    ctx.shadowBlur = px * 0.45 * glow;
    ctx.fillStyle = paint;
    ctx.globalAlpha = alpha * Math.min(1, 0.35 + glow * 0.45);
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  ctx.fillStyle = paint;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/* ---------------------------- texturas ---------------------------- */

let textureCache = new Map();
function textureCanvas(kind, size = 256) {
  const key = `${kind}:${size}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (kind === 'metal') {
    const grd = g.createLinearGradient(0, 0, 0, size);
    ['#f8fafc', '#94a3b8', '#ffffff', '#475569', '#e2e8f0', '#64748b'].forEach((col, i, arr) => grd.addColorStop(i / (arr.length - 1), col));
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    g.globalAlpha = 0.25;
    g.strokeStyle = '#fff';
    for (let i = 0; i < 18; i++) { g.beginPath(); g.moveTo(0, (i / 18) * size); g.lineTo(size, (i / 18) * size + 4); g.stroke(); }
  } else if (kind === 'paper') {
    g.fillStyle = '#efe6d2';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i++) {
      const v = 190 + hash(i * 3.7) * 55;
      g.fillStyle = `rgba(${v | 0},${(v - 8) | 0},${(v - 24) | 0},.5)`;
      g.fillRect(hash(i * 1.3) * size, hash(i * 2.9) * size, 2, 1.4);
    }
  } else if (kind === 'wood') {
    for (let y = 0; y < size; y++) {
      const v = 90 + Math.sin(y * 0.22) * 26 + hash(y) * 18;
      g.fillStyle = `rgb(${(v + 30) | 0},${(v * 0.66) | 0},${(v * 0.36) | 0})`;
      g.fillRect(0, y, size, 1);
    }
    g.globalAlpha = 0.25;
    g.strokeStyle = '#2b1408';
    for (let i = 0; i < 40; i++) {
      const y = hash(i) * size;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= size; x += 8) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 3);
      g.stroke();
    }
  } else if (kind === 'dots') {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        g.beginPath();
        g.arc(x + (y / 8 % 2 ? 4 : 0), y, 3.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  } else {
    g.fillStyle = '#000';
    g.fillRect(0, 0, size, size);
    const img = g.getImageData(0, 0, size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 30 + hash(i) * 225;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  textureCache.set(key, c);
  return c;
}

function applyTexture(layerCtx, w, h, p) {
  const kind = p.texture;
  if (!kind || kind === 'none') return;
  if (textureCache.size > 24) textureCache = new Map();
  const tile = textureCanvas(kind);
  const pat = layerCtx.createPattern(tile, 'repeat');
  if (!pat) return;
  layerCtx.save();
  layerCtx.globalCompositeOperation = 'source-atop';
  layerCtx.globalAlpha = clamp01(Number(p.textureAmount) || 0.75) * 0.9;
  layerCtx.fillStyle = pat;
  layerCtx.fillRect(0, 0, w, h);
  layerCtx.restore();
}

/* ------------------------- contornos p/ laser ------------------------- */

let contourCache = new Map();

/** Extrai os contornos fechados do texto (marching squares) para o laser. */
function textContours(text, font, px, letters) {
  const key = `${text}|${font}|${px.toFixed(1)}|${letters}`;
  const hit = contourCache.get(key);
  if (hit) return hit;
  if (contourCache.size > 60) contourCache = new Map();
  const pad = Math.ceil(px * 0.4);
  const probe = document.createElement('canvas');
  const pg = probe.getContext('2d');
  pg.font = font;
  try { pg.letterSpacing = `${letters}px`; } catch (e) { /* opcional */ }
  const width = Math.ceil(pg.measureText(text).width) + pad * 2;
  const height = Math.ceil(px * 1.7) + pad * 2;
  probe.width = Math.max(4, width);
  probe.height = Math.max(4, height);
  const g = probe.getContext('2d', { willReadFrequently: true });
  g.font = font;
  try { g.letterSpacing = `${letters}px`; } catch (e) { /* opcional */ }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, probe.width / 2, probe.height / 2);
  const img = g.getImageData(0, 0, probe.width, probe.height).data;
  const W = probe.width;
  const H = probe.height;
  const on = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : img[(y * W + x) * 4 + 3] > 110 ? 1 : 0);
  const segs = [];
  const edge = (x, y, dir) => {
    // dir 0=topo 1=direita 2=baixo 3=esquerda -> ponto médio da aresta
    if (dir === 0) return `${x * 2 + 1},${y * 2}`;
    if (dir === 1) return `${(x + 1) * 2},${y * 2 + 1}`;
    if (dir === 2) return `${x * 2 + 1},${(y + 1) * 2}`;
    return `${x * 2},${y * 2 + 1}`;
  };
  const cases = {
    1: [[0, 3]], 2: [[1, 2]], 3: [[0, 1]], 4: [[0, 1]], 5: [[0, 3], [1, 2]],
    6: [[0, 2]], 7: [[0, 2]], 8: [[0, 2]], 9: [[1, 2], [0, 3]], 10: [[0, 1]],
    11: [[0, 1]], 12: [[1, 2]], 13: [[0, 3]], 14: [[0, 3]],
  };
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const idx = (on(x, y) ? 8 : 0) | (on(x + 1, y) ? 4 : 0) | (on(x + 1, y + 1) ? 2 : 0) | (on(x, y + 1) ? 1 : 0);
      const list = cases[idx];
      if (!list) continue;
      for (const [a, b] of list) segs.push([edge(x, y, a), edge(x, y, b)]);
    }
  }
  // Liga segmentos em polilinhas.
  const map = new Map();
  segs.forEach((s, i) => { for (const k of s) { if (!map.has(k)) map.set(k, []); map.get(k).push(i); } });
  const used = new Uint8Array(segs.length);
  const paths = [];
  const parse = (k) => { const [a, b] = k.split(','); return [Number(a) / 2, Number(b) / 2]; };
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const pts = [parse(segs[i][0]), parse(segs[i][1])];
    let tail = segs[i][1];
    for (let guard = 0; guard < 4000; guard++) {
      const cand = (map.get(tail) || []).find((j) => !used[j]);
      if (cand == null) break;
      used[cand] = 1;
      const seg = segs[cand];
      const next = seg[0] === tail ? seg[1] : seg[0];
      pts.push(parse(next));
      tail = next;
      if (tail === segs[i][0]) break;
    }
    if (pts.length > 12) paths.push(pts);
  }
  // Normaliza para a caixa do texto (0..1) e simplifica.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const path of paths) for (const [x, y] of path) {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const out = paths.map((path) => {
    const kept = [];
    let lastX = -1e9, lastY = -1e9;
    for (const [x, y] of path) {
      if (Math.abs(x - lastX) + Math.abs(y - lastY) < 2.2) continue;
      kept.push([(x - minX) / bw, (y - minY) / bh]);
      lastX = x; lastY = y;
    }
    if (kept.length < 2) return null;
    let len = 0;
    for (let i = 1; i < kept.length; i++) len += Math.hypot(kept[i][0] - kept[i - 1][0], kept[i][1] - kept[i - 1][1]);
    return { pts: kept, len };
  }).filter(Boolean);
  const res = { paths: out, width: bw, height: bh, ratio: bw / bh };
  contourCache.set(key, res);
  return res;
}

/* ------------------------- física determinística ------------------------- */

/**
 * Simula letras caindo/quicando sem depender de estado entre quadros:
 * para qualquer t o resultado é o mesmo (essencial para render offline).
 */
function fallModel(i, t, o) {
  const delay = i * o.stagger;
  const tt = Math.max(0, t - delay);
  const g = o.gravity;
  const startY = o.startY;
  const ground = o.ground;
  const v0 = o.v0 || 0;
  let y = startY + v0 * tt + 0.5 * g * tt * tt;
  let landedAt = -1;
  if (y >= ground) {
    // tempo do primeiro impacto
    const disc = Math.sqrt(Math.max(0, v0 * v0 + 2 * g * Math.max(0, ground - startY)));
    const tHit = Math.max(0, (-v0 + disc) / g);
    let vy = v0 + g * tHit;
    let time = tHit;
    let amp = ground;
    let bounces = 0;
    let tl = tt - tHit;
    landedAt = tHit;
    while (tl > 0 && bounces < 12) {
      vy *= o.bounce;
      if (vy < 12) break;
      const up = (vy * vy) / (2 * g);
      const air = (2 * vy) / g;
      if (tl < air) {
        amp = ground - (vy * tl - 0.5 * g * tl * tl);
        break;
      }
      tl -= air;
      vy = 0;
      amp = ground;
      bounces++;
      time += air;
    }
    y = amp;
    landedAt = time;
  }
  const fallT = tt;
  return { y, landed: landedAt >= 0 && tt >= landedAt, tt, fallT };
}

/* ------------- amostragem de pontos (texto de partículas) ------------- */

let pointCache = new Map();

/** Pontos que formam o texto (grade sobre os pixels opacos), em coords normalizadas. */
function textPoints(text, font, px, letters, max) {
  const key = `${text}|${font}|${px.toFixed(1)}|${letters}|${max}`;
  const hit = pointCache.get(key);
  if (hit) return hit;
  if (pointCache.size > 40) pointCache = new Map();
  const pad = Math.ceil(px * 0.35);
  const probe = document.createElement('canvas');
  const pg = probe.getContext('2d', { willReadFrequently: true });
  pg.font = font;
  try { pg.letterSpacing = `${letters}px`; } catch (e) { /* opcional */ }
  const tw = Math.ceil(pg.measureText(text).width);
  probe.width = Math.max(4, tw + pad * 2);
  probe.height = Math.max(4, Math.ceil(px * 1.5) + pad * 2);
  const g = probe.getContext('2d', { willReadFrequently: true });
  g.font = font;
  try { g.letterSpacing = `${letters}px`; } catch (e) { /* opcional */ }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, probe.width / 2, probe.height / 2);
  let img;
  try { img = g.getImageData(0, 0, probe.width, probe.height).data; } catch (e) { img = null; }
  const area = probe.width * probe.height;
  const step = Math.max(2, Math.round(Math.sqrt(area / Math.max(40, max))));
  const pts = [];
  if (img) {
    for (let y = 0; y < probe.height; y += step) {
      for (let x = 0; x < probe.width; x += step) {
        if (img[(y * probe.width + x) * 4 + 3] < 120) continue;
        // normaliza pela LARGURA para não distorcer as proporções
        pts.push([(x - probe.width / 2) / probe.width, (y - probe.height / 2) / probe.width]);
      }
    }
  }
  const res = { pts, width: probe.width, height: probe.height };
  pointCache.set(key, res);
  return res;
}

/* ------------------------------ estilos ------------------------------ */

const STYLES = {
  neon: {
    label: 'Neon clássico',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const flick = 0.82 + 0.18 * Math.sin(t * 17.3) + (hash(Math.floor(t * 8)) > 0.93 ? -0.35 : 0);
      for (const line of k.lines) {
        k.draw(line.text, line.x, line.y, line.px, { alpha: clamp01(flick) * k.alpha, extrudeColor: p.color });
      }
    },
  },

  laser: {
    label: 'Laser traçando as curvas',
    draw(ctx, w, h, p, env, k) {
      const traceTime = Math.max(0.2, Number(p.traceTime) || 1.8);
      const prog = clamp01(k.t / traceTime);
      const contours = textContours(k.plain, k.font, k.basePx, (Number(p.letterSpacing) || 0) * k.basePx);
      const targetW = Math.min(w * 0.84, k.maxW);
      const scale = Math.min(targetW / Math.max(1, contours.width), (h * 0.62) / Math.max(1, contours.height));
      const tw = contours.width * scale;
      const th = contours.height * scale;
      const ox = w / 2 - tw / 2;
      const oy = h / 2 - th / 2;
      const total = contours.paths.reduce((a, b) => a + b.len, 0) || 1;
      let walked = 0;
      const drawTo = prog * total;
      const laserCol = p.laserColor || '#ff2d55';
      ctx.save();
      ctx.globalAlpha = k.alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = laserCol;
      ctx.shadowBlur = Math.max(6, k.basePx * 0.28);
      ctx.strokeStyle = laserCol;
      ctx.lineWidth = Math.max(1.2, k.basePx * 0.035);
      let head = null;
      for (const path of contours.paths) {
        if (walked > drawTo) break;
        ctx.beginPath();
        const first = path.pts[0];
        ctx.moveTo(ox + first[0] * tw, oy + first[1] * th);
        let px = first[0], py = first[1];
        for (let i = 1; i < path.pts.length && walked < drawTo; i++) {
          const q = path.pts[i];
          walked += Math.hypot(q[0] - px, q[1] - py);
          ctx.lineTo(ox + q[0] * tw, oy + q[1] * th);
          head = [ox + q[0] * tw, oy + q[1] * th];
          px = q[0]; py = q[1];
        }
        ctx.stroke();
      }
      if (head) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grd = ctx.createRadialGradient(head[0], head[1], 0, head[0], head[1], k.basePx * 0.55);
        grd.addColorStop(0, 'rgba(255,255,255,1)');
        grd.addColorStop(0.35, laserCol);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(head[0], head[1], k.basePx * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      // Preenchimento entra depois que o traço terminou.
      const fillT = clamp01((prog - 0.72) / 0.28);
      if (fillT > 0.01) {
        for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha * fillT });
      }
    },
  },

  cinema3d: {
    label: '3D cinematográfico',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const sweep = ((t * 0.22) % 1.4) - 0.2;
      for (const line of k.lines) {
        k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha, extrudeColor: shade(colorOf(p), 0.5) });
        // Luz cinematográfica varrendo as letras.
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.font = k.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const m = ctx.measureText(line.text).width;
        const lx = line.x - m / 2 + m * sweep;
        const grd = ctx.createLinearGradient(lx - m * 0.25, 0, lx + m * 0.25, 0);
        grd.addColorStop(0, 'rgba(0,0,0,0)');
        grd.addColorStop(0.5, `rgba(255,245,220,${0.42 * k.alpha})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grd;
        ctx.fillText(line.text, line.x, line.y);
        ctx.restore();
      }
    },
  },

  extrude3d: {
    label: '3D interativo (extrusão)',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const sway = Math.sin(t * 0.9) * 0.12;
      const tilt = Math.cos(t * 0.7) * 0.05;
      for (const line of k.lines) {
        k.draw(line.text, line.x, line.y, line.px, {
          alpha: k.alpha,
          transform: [1, tilt, sway, 1, 0, 0],
          extrudeColor: shade(colorOf(p), 0.45),
        });
      }
    },
  },

  fall: {
    label: 'Letras caindo (em pé)',
    draw(ctx, w, h, p, env, k) {
      const chars = k.chars;
      const ground = h * 0.78;
      const g = 1600 * (Number(p.gravity) || 1.2);
      for (let i = 0; i < chars.length; i++) {
        const c = chars[i];
        const m = fallModel(i, k.t, { gravity: g, startY: -k.basePx * 1.4 - hash(i) * k.basePx, ground, bounce: Number(p.bounce) || 0.38, stagger: 0.06 });
        if (c.ch === ' ') continue;
        ctx.save();
        ctx.font = k.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const rot = m.landed ? (hash(i + 9) - 0.5) * 0.08 : 0;
        k.draw(c.ch, c.x, Math.min(ground, m.y) - k.basePx * 0.45, k.basePx, { alpha: k.alpha, rotate: rot });
        ctx.restore();
        // poeirinha no impacto
        const hit = m.tt - (m.landed ? 0 : -1);
        if (m.landed && hit < 0.35) {
          ctx.save();
          ctx.globalAlpha = (1 - hit / 0.35) * 0.4 * k.alpha;
          ctx.fillStyle = '#d6d3d1';
          for (let d = 0; d < 5; d++) ctx.fillRect(c.x - k.basePx * 0.3 + d * k.basePx * 0.15, ground + k.basePx * 0.08, k.basePx * 0.05, k.basePx * 0.03);
          ctx.restore();
        }
      }
    },
  },

  crash: {
    label: 'Letras caindo e virando (física)',
    draw(ctx, w, h, p, env, k) {
      const ground = h * 0.8;
      const g = 1800 * (Number(p.gravity) || 1.3);
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (c.ch === ' ') continue;
        const m = fallModel(i, k.t, { gravity: g, startY: -k.basePx * 1.6 - hash(i * 2) * k.basePx, ground, bounce: Number(p.bounce) || 0.45, stagger: 0.045 });
        const spin = (hash(i + 3) - 0.5) * 9 * (m.landed ? Math.max(0, 1 - (m.tt - 1.2)) : 1);
        const rot = m.landed ? spin * 0.12 + (hash(i + 7) - 0.5) * 1.2 : m.tt * spin;
        k.draw(c.ch, c.x, Math.min(ground, m.y) - k.basePx * 0.45, k.basePx, { alpha: k.alpha, rotate: rot, extrudeColor: shade(colorOf(p), 0.5) });
      }
    },
  },

  tv: {
    label: 'TV analógica (ruído + texto)',
    draw(ctx, w, h, p, env, k) {
      const noise = tvNoise(k.t, w, h);
      ctx.save();
      ctx.globalAlpha = k.alpha;
      ctx.drawImage(noise, 0, 0, w, h);
      // varredura e vinheta
      const band = ((k.t * 0.35) % 1.3 - 0.15) * h;
      const grd = ctx.createLinearGradient(0, band - h * 0.12, 0, band + h * 0.12);
      grd.addColorStop(0, 'rgba(255,255,255,0)');
      grd.addColorStop(0.5, 'rgba(255,255,255,.16)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, band - h * 0.12, w, h * 0.24);
      ctx.globalAlpha = 0.22 * k.alpha;
      ctx.fillStyle = '#000';
      for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
      ctx.globalAlpha = k.alpha;
      ctx.restore();
      const delay = Math.max(0, Number(p.tvDelay) || 1.1);
      const show = clamp01((k.t - delay) / 0.35);
      if (show > 0.01) {
        const glitch = hash(Math.floor(k.t * 30)) > 0.82 ? (hash(k.t * 11) - 0.5) * k.basePx * 0.12 : 0;
        ctx.save();
        ctx.globalAlpha = 0.5 * show * k.alpha;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#ff0044';
        ctx.font = k.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const line of k.lines) ctx.fillText(line.text, line.x + glitch, line.y);
        ctx.fillStyle = '#00e5ff';
        for (const line of k.lines) ctx.fillText(line.text, line.x - glitch, line.y);
        ctx.restore();
        for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha * show, extrudeColor: '#111' });
      }
    },
  },

  typewriter: {
    label: 'Máquina de escrever',
    draw(ctx, w, h, p, env, k) {
      const speed = Math.max(4, Number(p.cps) || 24);
      const total = k.plain.length;
      const n = Math.min(total, Math.floor(k.t * speed));
      const shown = k.plain.slice(0, n);
      const lines = layoutLines(shown, k);
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        k.draw(l.text, l.x, l.y, l.px, { alpha: k.alpha });
        if (i === lines.length - 1 && Math.sin(k.t * 9) > -0.1) {
          const m = ctx.measureText(l.text).width;
          ctx.save();
          ctx.fillStyle = p.cursorColor || colorOf(p);
          ctx.fillRect(l.x + m / 2 + k.basePx * 0.04, l.y - l.px * 0.45, Math.max(2, k.basePx * 0.055), l.px * 0.9);
          ctx.restore();
        }
      }
    },
  },

  glitch: {
    label: 'Glitch RGB',
    draw(ctx, w, h, p, env, k) {
      const jitter = hash(Math.floor(k.t * 22));
      const off = (jitter > 0.6 ? (hash(k.t * 7) - 0.5) : 0.25) * k.basePx * 0.09;
      for (const line of k.lines) {
        ctx.save();
        ctx.globalAlpha = 0.55 * k.alpha;
        ctx.globalCompositeOperation = 'lighter';
        ctx.font = k.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ff004d';
        ctx.fillText(line.text, line.x + off, line.y + off * 0.3);
        ctx.fillStyle = '#00e5ff';
        ctx.fillText(line.text, line.x - off, line.y - off * 0.4);
        ctx.restore();
        k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
        // fatias deslocadas
        if (jitter > 0.82) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, line.y - line.px * 0.2, w, line.px * 0.35);
          ctx.clip();
          k.draw(line.text, line.x + k.basePx * 0.1, line.y, line.px, { alpha: k.alpha * 0.8 });
          ctx.restore();
        }
      }
    },
  },

  pop: {
    label: 'Palavra por palavra (pop)',
    draw(ctx, w, h, p, env, k) {
      const words = k.plain.split(/\s+/).filter(Boolean);
      const per = Math.max(0.1, Number(p.wordSpeed) || 0.22);
      const font = k.font;
      ctx.save();
      ctx.font = font;
      const space = ctx.measureText(' ').width;
      const widths = words.map((w2) => ctx.measureText(w2).width);
      const total = widths.reduce((a, b) => a + b, 0) + space * Math.max(0, words.length - 1);
      let x = w / 2 - total / 2;
      const y = k.lines[0] ? k.lines[0].y : h / 2;
      for (let i = 0; i < words.length; i++) {
        const local = clamp01((k.t - i * per) / 0.32);
        const s = 0.4 + 0.6 * easeBack(local);
        ctx.save();
        ctx.translate(x + widths[i] / 2, y);
        ctx.scale(s, s);
        k.draw(words[i], 0, 0, k.basePx, { alpha: k.alpha * clamp01(local * 1.6) });
        ctx.restore();
        x += widths[i] + space;
      }
      ctx.restore();
    },
  },

  comic: {
    label: 'Impacto comic',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const burst = clamp01(t / 0.28);
      ctx.save();
      ctx.globalAlpha = k.alpha * 0.9;
      const r = easeOut(burst) * w * 0.38;
      ctx.fillStyle = p.burstColor || '#ffd60a';
      ctx.beginPath();
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const rr = r * (0.72 + hash(i + 1) * 0.45);
        const x = w / 2 + Math.cos(a) * rr;
        const y = (k.lines[0] ? k.lines[0].y : h / 2) + Math.sin(a) * rr * 0.55;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      for (const line of k.lines) {
        k.draw(line.text, line.x + k.basePx * 0.03, line.y + k.basePx * 0.03, line.px, { alpha: k.alpha, extrudeColor: '#111111' });
      }
    },
  },

  /* ------------------- novas animações (bem diferentes) ------------------- */

  coin3d: {
    label: 'Moeda 3D girando',
    draw(ctx, w, h, p, env, k) {
      const dur = Math.max(0.25, Number(p.spinTime) || 1.05);
      const stagger = Math.max(0, Number(p.stagger) || 0.05);
      const back = p.backColor || '#3b4a5f';
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (c.ch === ' ') continue;
        const local = clamp01((k.t - i * stagger) / dur);
        const ang = (Math.PI / 2) * (1 - easeBack(local));
        const sx = Math.cos(ang);
        const mirror = sx < 0;
        const sxs = Math.max(0.04, Math.abs(sx));
        const light = 0.4 + 0.6 * Math.min(1, sxs + 0.2);
        ctx.save();
        ctx.translate(c.x, c.y);
        const edge = Math.abs(Math.sin(ang)) * k.basePx * 0.22;
        if (edge > 0.6) {
          ctx.globalAlpha = k.alpha * 0.45 * light;
          ctx.fillStyle = back;
          ctx.beginPath();
          ctx.ellipse(0, 0, edge, k.basePx * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        k.draw(c.ch, 0, 0, k.basePx, {
          alpha: k.alpha * clamp01(local * 4) * light,
          transform: [mirror ? -sxs : sxs, 0, 0, 1, 0, 0],
          extrudeColor: mirror ? back : shade(colorOf(p), 0.55),
        });
        if (sxs > 0.35) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = k.alpha * 0.22 * sxs;
          ctx.fillStyle = '#fff';
          ctx.fillRect(c.x - k.basePx * 0.42, c.y - k.basePx * 0.05, k.basePx * 0.84 * sxs, k.basePx * 0.06);
          ctx.restore();
        }
        ctx.restore();
      }
    },
  },

  float: {
    label: 'Flutuando (letras de hélio)',
    draw(ctx, w, h, p, env, k) {
      const bob = Math.max(0, p.bob == null ? 1 : (Number(p.bob) || 0));
      const drift = Math.max(0, p.drift == null ? 1 : (Number(p.drift) || 0));
      const wave = Math.max(0, p.wave == null ? 1 : (Number(p.wave) || 0));
      const col = colorOf(p);
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (c.ch === ' ') continue;
        const ph = i * 0.73 + hash(i * 2.1) * 2;
        const cycle = 2.4;
        const riseT = ((k.t * 0.22 * drift + i * 0.017) % cycle) / cycle;
        const fade = clamp01(Math.min(1, (1 - riseT) * 4)) * clamp01(riseT * 6 + 0.2);
        const x = c.x + Math.sin(k.t * 1.1 + ph) * k.basePx * 0.13 * wave;
        const y = c.y - riseT * h * 0.22 + Math.sin(k.t * 1.9 + ph) * k.basePx * 0.1 * bob;
        const rot = Math.sin(k.t * 1.3 + ph) * 0.13 * wave;
        // bolha de sabão atrás da letra
        ctx.save();
        ctx.globalAlpha = k.alpha * 0.35 * fade;
        ctx.strokeStyle = col;
        ctx.lineWidth = Math.max(1, k.basePx * 0.012);
        ctx.beginPath();
        ctx.arc(x, y, k.basePx * 0.56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = k.alpha * 0.1 * fade;
        const bub = ctx.createRadialGradient(x - k.basePx * 0.18, y - k.basePx * 0.2, 0, x, y, k.basePx * 0.55);
        bub.addColorStop(0, 'rgba(255,255,255,0.9)');
        bub.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = bub;
        ctx.beginPath();
        ctx.arc(x, y, k.basePx * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        k.draw(c.ch, x, y, k.basePx, { alpha: k.alpha * fade, rotate: rot });
      }
    },
  },

  explode: {
    label: 'Explodindo (letras em estilhaços)',
    draw(ctx, w, h, p, env, k) {
      const at = Math.max(0.02, Number(p.burstAt) || 0.5);
      const power = Math.max(0.2, Number(p.power) || 1);
      const burst = clamp01((k.t - at) / Math.max(0.2, 1.05 / power));
      const cx = w / 2;
      const cy = k.lines[0] ? k.lines[0].y : h / 2;
      if (burst <= 0.001) {
        // pequeno tremor antes de estourar
        const tremor = k.t > at - 0.35 ? (hash(Math.floor(k.t * 45)) - 0.5) * k.basePx * 0.05 : 0;
        for (const line of k.lines) k.draw(line.text, line.x + tremor, line.y - tremor * 0.5, line.px, { alpha: k.alpha });
        return;
      }
      const ease = 1 - Math.pow(1 - burst, 2.4);
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (c.ch === ' ') continue;
        const dx = c.x - cx;
        const dy = c.y - cy;
        const d = Math.max(1, Math.hypot(dx, dy));
        const dist = (d + k.basePx * 1.1) * ease * 2.6 * power;
        const jitter = (hash(i * 5.7) - 0.5) * k.basePx * 0.7 * ease;
        const x = c.x + (dx / d) * dist + jitter;
        const y = c.y + (dy / d) * dist + k.basePx * 0.9 * burst * burst + jitter * 0.5;
        const spin = (hash(i * 3.3) - 0.5) * 13 * burst * power;
        const sc = Math.max(0.05, 1 - burst * 0.75);
        k.draw(c.ch, x, y, k.basePx, {
          alpha: k.alpha * Math.pow(1 - burst, 1.4),
          rotate: spin,
          transform: [sc, 0, 0, sc, 0, 0],
          extrudeColor: shade(colorOf(p), 0.5),
        });
      }
      // faíscas e poeira
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const n = 90;
      for (let i = 0; i < n; i++) {
        const a = hash(i * 1.7) * Math.PI * 2;
        const sp = (0.35 + hash(i * 2.9)) * Math.max(w, h) * 0.9;
        const x = cx + Math.cos(a) * sp * ease;
        const y = cy + Math.sin(a) * sp * ease * 0.75 + h * 0.25 * burst * burst;
        const r = Math.max(0.6, k.basePx * (0.02 + hash(i * 7.1) * 0.045) * (1 - burst));
        ctx.globalAlpha = k.alpha * (1 - burst) * 0.9;
        ctx.fillStyle = i % 3 === 0 ? '#fff7ae' : (i % 3 === 1 ? '#ff9e2c' : colorOf(p));
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // onda de choque
      if (burst < 0.45) {
        ctx.save();
        ctx.globalAlpha = k.alpha * (1 - burst / 0.45) * 0.7;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(1.5, k.basePx * 0.05 * (1 - burst));
        ctx.beginPath();
        ctx.ellipse(cx, cy, w * 0.5 * ease, h * 0.28 * ease, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    },
  },

  particles: {
    label: 'Letras de partículas (montam voando)',
    draw(ctx, w, h, p, env, k) {
      const density = clamp01(p.density == null ? 0.55 : (Number(p.density) || 0));
      const swirl = Math.max(0.1, Number(p.swirl) || 1);
      const maxP = Math.round(380 + 820 * density);
      const sampler = textPoints(k.plain, k.font, k.basePx, (Number(p.letterSpacing) || 0) * k.basePx, maxP);
      const targetW = Math.min(w * 0.82, k.maxW);
      const cy = k.lines[0] ? k.lines[0].y : h / 2;
      const col = colorOf(p);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < sampler.pts.length; i++) {
        const [nx, ny] = sampler.pts[i];
        const tx = w / 2 + nx * targetW;
        const ty = cy + ny * targetW;
        const appear = clamp01((k.t - i * 0.0011) / 0.6);
        const e = easeOut(appear);
        const a0 = hash(i * 1.7) * Math.PI * 2;
        const r0 = (0.35 + hash(i * 3.1) * 0.9) * Math.max(w, h) * 0.75 * swirl;
        const sx = w / 2 + Math.cos(a0) * r0;
        const sy = cy + Math.sin(a0) * r0 * 0.7;
        const x = sx + (tx - sx) * e + Math.sin(k.t * 2.4 + i * 0.6) * k.basePx * 0.02;
        const y = sy + (ty - sy) * e + Math.cos(k.t * 2.1 + i * 0.9) * k.basePx * 0.02;
        const size = Math.max(1, k.basePx * (0.02 + hash(i * 5.3) * 0.035) * (0.45 + e * 0.85));
        ctx.globalAlpha = k.alpha * clamp01(appear * 1.7) * (0.55 + 0.45 * hash(i * 9.1));
        ctx.fillStyle = i % 5 === 0 ? '#ffffff' : col;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
      ctx.restore();
    },
  },

  vortex: {
    label: 'Redemoinho (entra girando)',
    draw(ctx, w, h, p, env, k) {
      const spin = Math.max(0.2, Number(p.spin) || 1);
      const radius = Math.max(0.2, Number(p.radius) || 1);
      const dur = 1.25;
      const cy = k.lines[0] ? k.lines[0].y : h / 2;
      // espirais de guia
      ctx.save();
      ctx.globalAlpha = k.alpha * 0.16;
      ctx.strokeStyle = colorOf(p);
      ctx.lineWidth = Math.max(1, k.basePx * 0.008);
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        for (let a = 0; a < 26; a++) {
          const rr = (a / 26) * Math.max(w, h) * 0.42 * radius;
          const ang = a * 0.55 + k.t * 0.9 * spin + (s * Math.PI * 2) / 3;
          const x = w / 2 + Math.cos(ang) * rr;
          const y = cy + Math.sin(ang) * rr * 0.62;
          if (a) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (c.ch === ' ') continue;
        const local = clamp01((k.t - i * 0.028) / dur);
        const e = easeOut(local);
        const a0 = Math.PI * (0.15 + hash(i * 4.3) * 1.7);
        const startR = Math.max(w, h) * 0.85 * radius;
        const rr = startR * (1 - e) + (c.x - w / 2) * e * 0.98;
        const ang = a0 + (1 - e) * 3.1 * spin;
        const x = w / 2 + Math.cos(ang) * rr;
        const y = cy + Math.sin(ang) * rr * 0.7 + (c.y - cy) * e;
        const rot = (1 - e) * 4.5 * spin + (hash(i) - 0.5) * 0.1;
        for (let g = 2; g >= 0; g--) {
          if (g > 0 && local < 0.55) continue;
          const back = g * 0.16;
          const bx = w / 2 + Math.cos(ang - back * spin) * rr;
          const by = cy + Math.sin(ang - back * spin) * rr * 0.7 + (c.y - cy) * e;
          k.draw(c.ch, bx, by, k.basePx, { alpha: k.alpha * clamp01(local * 2) * (g ? 0.22 : 1), rotate: rot - back });
        }
      }
    },
  },

  melt: {
    label: 'Derretendo (letras escorrendo)',
    draw(ctx, w, h, p, env, k) {
      const drip = Math.max(0, p.drip == null ? 1 : (Number(p.drip) || 0));
      const speed = Math.max(0.1, Number(p.speed) || 1);
      if (!meltCanvas || meltCanvas.width !== w || meltCanvas.height !== h) {
        if (!meltCanvas) meltCanvas = document.createElement('canvas');
        meltCanvas.width = w;
        meltCanvas.height = h;
      }
      const g = meltCanvas.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      for (const line of k.lines) drawLine(g, line.text, line.x, line.y, line.px, p, env, { alpha: 1 });
      const t = Math.max(0, k.t - (Number(p.delay) || 0));
      const amount = clamp01(t * 0.42 * speed) * drip;
      const cols = Math.max(10, Math.round(w / 3));
      const colW = w / cols;
      ctx.save();
      ctx.globalAlpha = k.alpha;
      for (let i = 0; i < cols; i++) {
        const x = i * colW;
        const n = hash(i * 1.37 + 2.1);
        const sag = amount * h * (0.03 + 0.26 * Math.pow(n, 1.7));
        const wob = Math.sin(t * 2.3 + i * 0.6) * amount * h * 0.006;
        if (sag + wob < 0.4) continue;
        ctx.drawImage(meltCanvas, x, 0, colW, h, x, sag + wob, colW, h);
      }
      // pingos escorrendo na ponta
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < cols; i += 2) {
        const n = hash(i * 2.71);
        if (n < 0.42) continue;
        const len = amount * h * (0.04 + 0.2 * n);
        if (len < 2) continue;
        const x = (i + 0.5) * colW;
        const top = h * 0.55;
        const grd = ctx.createLinearGradient(x, top, x, top + len);
        grd.addColorStop(0, colorOf(p));
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(x - colW * 0.34, top);
        ctx.quadraticCurveTo(x - colW * 0.2, top + len * 0.7, x, top + len);
        ctx.quadraticCurveTo(x + colW * 0.2, top + len * 0.7, x + colW * 0.34, top);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    },
  },

  sad: {
    label: 'Tristeza de comédia (chuvinha e letras caídas)',
    draw(ctx, w, h, p, env, k) {
      const droop = Math.max(0, p.droop == null ? 1 : (Number(p.droop) || 0));
      const rain = Math.max(0, p.rain == null ? 1 : (Number(p.rain) || 0));
      const cy = k.lines[0] ? k.lines[0].y : h / 2;
      // chuva fina
      ctx.save();
      ctx.strokeStyle = 'rgba(178,205,235,0.4)';
      ctx.lineWidth = Math.max(1, k.basePx * 0.008);
      const drops = Math.round(70 * rain);
      for (let i = 0; i < drops; i++) {
        const x = hash(i * 1.9) * w;
        const yy = ((k.t * (0.55 + hash(i * 3.1) * 0.6) + hash(i * 5.3)) * h * 1.4) % (h * 1.4) - h * 0.2;
        ctx.globalAlpha = 0.3 + hash(i * 7.7) * 0.4;
        ctx.beginPath();
        ctx.moveTo(x, yy);
        ctx.lineTo(x - h * 0.008, yy + h * 0.07);
        ctx.stroke();
      }
      // poça molhada embaixo (só um brilho, sem tapar o vídeo)
      const puddle = ctx.createLinearGradient(0, h * 0.86, 0, h);
      puddle.addColorStop(0, 'rgba(120,170,220,0)');
      puddle.addColorStop(1, 'rgba(120,170,220,0.22)');
      ctx.globalAlpha = k.alpha * 0.7;
      ctx.fillStyle = puddle;
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
      ctx.restore();
      // letras desanimadas, escorregando pra baixo
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (c.ch === ' ') continue;
        const sag = droop * (k.basePx * 0.1 + Math.sin(k.t * 1.1 + i * 0.45) * k.basePx * 0.015 + Math.min(1, k.t * 0.12) * k.basePx * 0.12);
        const rot = (hash(i * 8.1) - 0.5) * 0.16 * droop + Math.sin(k.t * 0.8 + i) * 0.02;
        k.draw(c.ch, c.x + Math.sin(k.t * 0.7 + i * 0.9) * k.basePx * 0.012, c.y + sag, k.basePx, {
          alpha: k.alpha * 0.94,
          rotate: rot,
          extrudeColor: '#1d2733',
        });
      }
      // gota escorrendo de um olho (se o texto estiver no rosto, fica na cara)
      ctx.save();
      ctx.globalAlpha = k.alpha * 0.7;
      ctx.fillStyle = 'rgba(160,210,255,0.85)';
      const tearX = w / 2 - k.basePx * 0.9;
      const tearY = cy - k.basePx * 0.15 + ((k.t * 0.5) % 1) * k.basePx * 1.6;
      ctx.beginPath();
      ctx.ellipse(tearX, tearY, k.basePx * 0.05, k.basePx * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  },

  slam: {
    label: 'Impacto de revista (SLAM)',
    draw(ctx, w, h, p, env, k) {
      const shakeAmt = Math.max(0, p.shake == null ? 1 : (Number(p.shake) || 0));
      const land = clamp01(k.t / 0.22);
      const drop = 1 - easeOut(land);
      const shake = drop * k.basePx * 0.4 * shakeAmt * (hash(Math.floor(k.t * 70)) - 0.5);
      const scale = 1 + drop * 1.9;
      const cy = k.lines[0] ? k.lines[0].y : h / 2;
      ctx.save();
      ctx.translate(w / 2 + shake, cy + shake * 0.6);
      ctx.scale(scale, scale);
      ctx.translate(-w / 2, -cy);
      for (const line of k.lines) {
        ctx.save();
        ctx.globalAlpha = k.alpha * 0.9;
        ctx.fillStyle = '#0b0b0b';
        ctx.font = k.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(line.text, line.x + k.basePx * 0.055, line.y + k.basePx * 0.065);
        ctx.restore();
        k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha, extrudeColor: '#111' });
      }
      ctx.restore();
      // linhas de velocidade no impacto
      if (k.t < 0.32) {
        ctx.save();
        ctx.globalAlpha = k.alpha * (1 - k.t / 0.32) * 0.7;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, k.basePx * 0.012);
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2 + hash(i) * 0.2;
          const r0 = Math.min(w, h) * (0.32 + hash(i * 3.1) * 0.2);
          const r1 = r0 + Math.min(w, h) * 0.22;
          ctx.beginPath();
          ctx.moveTo(w / 2 + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7);
          ctx.lineTo(w / 2 + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.7);
          ctx.stroke();
        }
        ctx.restore();
      }
    },
  },

  ransom: {
    label: 'Sequestro (letras recortadas)',
    draw(ctx, w, h, p, env, k) {
      const shake = Math.max(0, p.shake == null ? 1 : (Number(p.shake) || 0));
      const papers = ['#ffe066', '#ff5ea8', '#4cc9f0', '#a0e7a0', '#ffffff', '#ffb347'];
      const inks = ['#111111', '#c1121f', '#1d3557', '#065f46'];
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (!c.ch || c.ch === ' ') continue;
        // Cada letra é um recorte de revista: papel próprio, ângulo próprio.
        const wob = Math.sin(k.t * (2.5 + hash(i * 3.1) * 4) + i) * 0.05 * shake;
        const ang = (hash(i * 7.7) - 0.5) * 0.4 + wob;
        const dx = (hash(i * 9.1) - 0.5) * k.basePx * 0.12 * shake;
        const dy = (hash(i * 4.3) - 0.5) * k.basePx * 0.12 * shake;
        const bw = Math.max(4, k.fontCtx.measureText(c.ch).width * 1.14);
        const bh = k.basePx * 0.96;
        ctx.save();
        ctx.translate(c.x + dx, c.y + dy);
        ctx.rotate(ang);
        ctx.globalAlpha = k.alpha;
        ctx.fillStyle = papers[i % papers.length];
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = Math.max(1, k.basePx * 0.012);
        if (typeof ctx.strokeRect === 'function') ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        ctx.font = k.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = inks[i % inks.length];
        ctx.fillText(c.ch, 0, bh * 0.05);
        ctx.restore();
      }
    },
  },

  hologram: {
    label: 'Holograma com falha',
    draw(ctx, w, h, p, env, k) {
      const glitch = Math.max(0, Math.min(1, p.glitch == null ? 0.6 : (Number(p.glitch) || 0)));
      const flicker = Math.max(0, Math.min(1, p.flicker == null ? 0.7 : (Number(p.flicker) || 0)));
      const jitter = (hash(Math.floor(k.t * 18)) - 0.5) * k.basePx * 0.5 * glitch;
      const drop = hash(Math.floor(k.t * 7) + 3) > 0.82 ? 1 : 0;
      for (const line of k.lines) {
        // fantasmas RGB deslocados
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.font = k.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = k.alpha * 0.45;
        ctx.fillStyle = '#00f0ff';
        ctx.fillText(line.text, line.x - Math.abs(jitter), line.y - drop * k.basePx * 0.05);
        ctx.fillStyle = '#ff00a0';
        ctx.fillText(line.text, line.x + Math.abs(jitter), line.y + drop * k.basePx * 0.05);
        ctx.restore();
        // scanlines dentro das letras
        for (let s = -3; s <= 3; s++) {
          ctx.save();
          ctx.globalAlpha = k.alpha * 0.12 * flicker;
          ctx.fillStyle = '#c8fbff';
          ctx.fillRect(line.x - line.width / 2, line.y + s * k.basePx * 0.2, line.width, Math.max(1, k.basePx * 0.03));
          ctx.restore();
        }
      }
      const vis = 0.7 + 0.3 * hash(Math.floor(k.t * 15) + 9);
      for (const line of k.lines) {
        k.draw(line.text, line.x + jitter * 0.3, line.y, line.px, { alpha: k.alpha * vis });
      }
    },
  },

  wave: {
    label: 'Onda (letras surfando)',
    draw(ctx, w, h, p, env, k) {
      const amp = Math.max(0, p.amp == null ? 1 : (Number(p.amp) || 0));
      const speed = Math.max(0.1, Number(p.speed) || 1);
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (!c.ch || c.ch === ' ') continue;
        const ph = c.x * 0.013 + k.t * 3.4 * speed + i * 0.12;
        const y = c.y + Math.sin(ph) * k.basePx * 0.44 * amp;
        k.draw(c.ch, c.x, y + Math.cos(ph) * k.basePx * 0.03, k.px, {
          alpha: k.alpha,
          rotate: Math.cos(ph) * 0.16 * amp,
        });
      }
    },
  },

  stamp: {
    label: 'Carimbo (chega batendo)',
    draw(ctx, w, h, p, env, k) {
      const tilt = Number(p.tilt) || 0;
      const hit = clamp01(k.t / 0.3);
      const e = 1 - Math.pow(1 - hit, 3);
      const scale = 0.45 + 0.55 * e;
      const cy = k.lines[0] ? k.lines[0].y : h / 2;
      const shake = (1 - e) * k.basePx * 0.3 * (hash(Math.floor(k.t * 60)) - 0.5);
      ctx.save();
      ctx.translate(w / 2 + shake, cy);
      ctx.rotate(tilt);
      ctx.scale(scale, scale);
      ctx.translate(-w / 2, -cy);
      for (const line of k.lines) {
        // tinta vazando por baixo (dá o aspecto de carimbo)
        ctx.save();
        ctx.globalAlpha = k.alpha * 0.55;
        ctx.fillStyle = '#7f1d1d';
        ctx.font = k.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(line.text, line.x + k.basePx * 0.022, line.y + k.basePx * 0.03);
        ctx.restore();
        k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha, extrudeColor: '#5b1010' });
      }
      // moldura borrada do carimbo
      const line0 = k.lines[0] || { y: cy, width: w * 0.5 };
      const bw = (k.maxW || w * 0.8) * 0.82;
      const bh = k.basePx * (1.1 + 0.9 * (k.lines.length - 1));
      ctx.save();
      ctx.globalAlpha = k.alpha * 0.8;
      ctx.strokeStyle = '#a4161a';
      ctx.lineWidth = Math.max(2, k.basePx * 0.05);
      if (typeof ctx.strokeRect === 'function') ctx.strokeRect(w / 2 - bw / 2, line0.y - bh / 2, bw, bh);
      ctx.restore();
      ctx.restore();
    },
  },

  /* ---------------- novos estilos (fundo, explosão, tecido…) ---------------- */

  panel: {
    label: 'Texto com painel de fundo',
    draw(ctx, w, h, p, env, k) {
      const padX = k.basePx * 0.32;
      for (const line of k.lines) {
        const bw = Math.max(4, line.width + padX * 2);
        const bh = Math.max(4, k.basePx * 1.34);
        ctx.save();
        ctx.globalAlpha = k.alpha * 0.92;
        ctx.fillStyle = p.panelColor || '#0b0b14';
        ctx.fillRect(line.x - bw / 2, line.y - bh / 2, bw, bh);
        ctx.globalAlpha = k.alpha;
        ctx.fillStyle = p.panelAccent || '#22d3ee';
        const bar = Math.max(2, k.basePx * 0.07);
        ctx.fillRect(line.x - bw / 2, line.y - bh / 2, bar, bh);
        ctx.globalAlpha = k.alpha * 0.45;
        ctx.fillRect(line.x - bw / 2, line.y + bh / 2 - bar * 0.45, bw, Math.max(1, bar * 0.32));
        ctx.globalAlpha = k.alpha * 0.2;
        ctx.fillRect(line.x - bw / 2, line.y - bh / 2, bw, Math.max(1, bar * 0.22));
        ctx.globalAlpha = k.alpha * 0.14;
        ctx.fillRect(line.x - bw / 2 + bar * 1.6, line.y - bh / 2 + bar, bw * 0.55, Math.max(1, bar * 0.16));
        ctx.restore();
      }
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
    },
  },

  'bg-rays': {
    label: 'Fundo com raios girando',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const cx = w / 2;
      const cy = h / 2;
      const count = Math.max(6, Math.round(Number(p.rays) || 18));
      const rot = t * (Number(p.raySpeed) || 0.25);
      const reach = Math.hypot(w, h);
      ctx.save();
      ctx.globalAlpha = k.alpha * 0.85;
      ctx.fillStyle = p.rayColor || '#fbbf24';
      for (let i = 0; i < count; i += 2) {
        const a0 = rot + (i / count) * Math.PI * 2;
        const a1 = a0 + (Math.PI * 2 / count) * 0.58;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a0) * reach, cy + Math.sin(a0) * reach);
        ctx.lineTo(cx + Math.cos(a1) * reach, cy + Math.sin(a1) * reach);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      try {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.5);
        g.addColorStop(0, 'rgba(255,255,255,0.32)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } catch (e) { /* gradiente opcional */ }
      ctx.restore();
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
    },
  },

  'bg-fire': {
    label: 'Fundo em chamas',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const heat = Math.max(0, Math.min(1, Number(p.heat) || 0.8));
      for (let layer = 0; layer < 3; layer++) {
        const amp = h * (0.05 + layer * 0.02) * (0.6 + heat * 0.7);
        const baseY = h * (0.74 + layer * 0.05);
        ctx.save();
        ctx.globalAlpha = k.alpha * (0.55 - layer * 0.12);
        let grad = null;
        try {
          grad = ctx.createLinearGradient(0, baseY - amp * 4, 0, h);
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(0.45, layer === 0 ? '#ffd166' : layer === 1 ? '#ff7a18' : '#c1121f');
          grad.addColorStop(1, layer === 0 ? 'rgba(255,180,60,0.92)' : 'rgba(120,20,10,0.92)');
        } catch (e) { grad = null; }
        ctx.fillStyle = grad || (layer === 0 ? '#ffd166' : '#ff7a18');
        ctx.beginPath();
        ctx.moveTo(0, h);
        const steps = 22;
        for (let i = 0; i <= steps; i++) {
          const x = (i / steps) * w;
          const wob = Math.sin(i * 0.7 + t * (2.2 + layer) + layer) * amp * 0.55
            + Math.sin(i * 1.9 - t * 3.1) * amp * 0.3;
          ctx.lineTo(x, baseY - amp * 0.9 - Math.abs(wob));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sparks = 44;
      for (let i = 0; i < sparks; i++) {
        const ph = (hash(i * 3.1) + t * (0.25 + hash(i * 7.7) * 0.45)) % 1;
        const x = (hash(i * 5.3) * 0.9 + 0.05) * w + Math.sin(t * 2 + i) * w * 0.02;
        const y = h - ph * h * 0.85;
        const r = Math.max(0.8, Math.min(w, h) * 0.004 * (0.5 + hash(i * 9.1)));
        ctx.globalAlpha = (1 - ph) * 0.8 * k.alpha;
        ctx.fillStyle = i % 3 === 0 ? '#fff3b0' : '#ff8c1a';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
    },
  },

  'bg-particles': {
    label: 'Fundo de partículas',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const count = Math.max(12, Math.round(Number(p.particleCount) || 90));
      const colors = [p.particleColor || '#22d3ee', '#a78bfa', '#f472b6'];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < count; i++) {
        const a = hash(i * 1.7) * Math.PI * 2 + t * (0.15 + hash(i * 2.3) * 0.4);
        const rad = Math.min(w, h) * (0.15 + hash(i * 3.9) * 0.55);
        const x = w / 2 + Math.cos(a) * rad * 1.35;
        const y = h / 2 + Math.sin(a) * rad * 0.85;
        const r = Math.max(0.7, Math.min(w, h) * 0.006 * (0.4 + hash(i * 6.1)));
        ctx.globalAlpha = (0.22 + 0.6 * Math.abs(Math.sin(t * 1.6 + i))) * k.alpha;
        ctx.fillStyle = colors[i % colors.length];
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
    },
  },

  blast: {
    label: 'Texto formado por explosão',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const boom = Math.max(0, Math.min(1, Number(p.blast) || 0.6));
      const settle = Math.max(0.15, Number(p.settleSpeed) || 1.1);
      const cx = w / 2;
      const cy = h / 2;
      const prog = Math.min(1, t / settle);
      if (t < 0.7) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const q = Math.min(1, t / 0.7);
        ctx.globalAlpha = (1 - q) * 0.85 * k.alpha;
        ctx.strokeStyle = p.blastColor || '#ffd166';
        ctx.lineWidth = Math.max(2, k.basePx * 0.09 * (1 - q));
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * 0.06 + k.basePx * 2.4 * q, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (let i = 0; i < k.chars.length; i++) {
        const c = k.chars[i];
        if (!c.ch || c.ch === ' ') continue;
        const delay = (i / Math.max(1, k.chars.length)) * 0.45;
        const local = Math.max(0, Math.min(1, (prog - delay) / Math.max(0.05, 1 - delay)));
        const e = 1 - Math.pow(1 - local, 3);
        const ang = hash(i * 4.7) * Math.PI * 2;
        const dist = Math.min(w, h) * 0.55 * boom * (1 - e);
        const x = cx + Math.cos(ang) * dist + (c.x - cx) * e;
        const y = cy + Math.sin(ang) * dist * 0.8 + (c.y - cy) * e;
        k.draw(c.ch, x, y, c.px || k.px, {
          alpha: k.alpha * (0.2 + e * 0.8),
          rotate: (1 - e) * (hash(i) - 0.5) * 1.6,
        });
      }
      // faíscas da explosão
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 40; i++) {
        const ph = Math.min(1, t / 1.4);
        const a = hash(i * 2.9) * Math.PI * 2;
        const d = Math.min(w, h) * 0.5 * ph * (0.3 + hash(i * 5.1));
        ctx.globalAlpha = (1 - ph) * 0.8 * k.alpha;
        ctx.fillStyle = i % 2 ? (p.blastColor || '#ffd166') : '#ffffff';
        ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, Math.max(1, k.basePx * 0.04), Math.max(1, k.basePx * 0.04));
      }
      ctx.restore();
    },
  },

  'neon-sparks': {
    label: 'Neon piscando com faíscas',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const rate = Math.max(1, Number(p.blinkRate) || 8);
      const gap = Math.max(0, Math.min(0.9, p.gap == null ? 0.18 : Number(p.gap)));
      const on = hash(Math.floor(t * rate)) > gap;
      const flick = 0.8 + 0.2 * Math.sin(t * 21.7);
      const alpha = k.alpha * (on ? flick : 0.22);
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha });
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 48; i++) {
        const line = k.lines[i % Math.max(1, k.lines.length)];
        if (!line) break;
        const ph = (hash(i * 2.7) + t * (0.6 + hash(i * 4.3))) % 1;
        const x = line.x - line.width / 2 + line.width * hash(i * 5.9) + (hash(i * 7.1) - 0.5) * k.basePx * 0.4 * ph;
        const y = line.y + (hash(i * 8.3) - 0.5) * k.basePx * 0.9 - ph * k.basePx * 1.2;
        ctx.globalAlpha = (1 - ph) * 0.85 * k.alpha * (on ? 1 : 0.4);
        ctx.fillStyle = i % 2 ? (p.sparkColor || '#ff2ea6') : '#ffffff';
        ctx.fillRect(x, y, Math.max(1, k.basePx * 0.032), Math.max(1, k.basePx * 0.032));
      }
      ctx.restore();
    },
  },

  tile: {
    label: 'Texto repetido na tela toda',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const rows = Math.max(2, Math.round(Number(p.rows) || 6));
      const cols = Math.max(2, Math.round(Number(p.cols) || 8));
      const text = k.plain || 'VORTEX';
      const size = Math.min(w / cols, h / rows) * (0.55 + (Number(p.fill) || 0.5) * 0.5);
      const rot = (Number(p.gridRotate) || -14) * Math.PI / 180;
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(rot);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = (c - (cols - 1) / 2) * (w / cols) * 1.05;
          const y = (r - (rows - 1) / 2) * (h / rows) * 1.05;
          const pulse = 0.5 + 0.5 * Math.sin(t * 2 + (r + c) * 0.6);
          k.draw(text, x, y, size, { alpha: k.alpha * (0.2 + pulse * 0.6) });
        }
      }
      ctx.restore();
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
    },
  },

  spotlight: {
    label: 'Holofote animado',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const speed = Number(p.sweep) || 0.35;
      const lx = w * (0.5 + Math.sin(t * speed * Math.PI * 2) * 0.32);
      const ly = h * (0.45 + Math.cos(t * speed * Math.PI * 1.4) * 0.16);
      const radius = Math.min(w, h) * (0.22 + Math.min(1, Math.max(0, Number(p.lightSize) || 0.36)) * 0.3);
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha * 0.4 });
      // escurece tudo menos o círculo do holofote
      ctx.save();
      ctx.globalAlpha = k.alpha * Math.max(0, Math.min(1, p.darkness == null ? 0.75 : Number(p.darkness)));
      ctx.fillStyle = p.darkColor || '#000000';
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.arc(lx, ly, radius, 0, Math.PI * 2);
      ctx.fill('evenodd');
      ctx.restore();
      // feixe de luz
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      try {
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, radius * 1.3);
        g.addColorStop(0, `rgba(255,250,222,${(0.3 * k.alpha).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,250,222,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } catch (e) { /* gradiente opcional */ }
      ctx.restore();
      // texto iluminado só dentro do facho
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, radius, 0, Math.PI * 2);
      ctx.clip();
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
      ctx.restore();
    },
  },

  curtain: {
    label: 'Cortina abrindo',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const delay = Math.max(0, Number(p.delay) || 0.25);
      const openSpeed = Math.max(0.1, Number(p.openSpeed) || 0.8);
      const open = Math.max(0, Math.min(1, (t - delay) / openSpeed));
      const e = 1 - Math.pow(1 - open, 3);
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
      // sanefa fixa no alto (continua visível mesmo com a cortina aberta)
      const valance = Math.max(4, h * 0.09);
      ctx.save();
      ctx.globalAlpha = k.alpha;
      ctx.fillStyle = p.curtainColor || '#7f1d1d';
      ctx.fillRect(0, 0, w, valance);
      const scallops = 12;
      for (let i = 0; i < scallops; i++) {
        const cw = w / scallops;
        ctx.globalAlpha = k.alpha * (i % 2 ? 0.24 : 0.12);
        ctx.fillStyle = i % 2 ? '#000000' : '#ffffff';
        ctx.fillRect(i * cw, 0, cw * 0.5, valance);
      }
      ctx.globalAlpha = k.alpha * 0.5;
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(0, valance, w, Math.max(1, valance * 0.06));
      ctx.restore();
      const folds = 9;
      for (const side of [0, 1]) {
        const width = w * 0.5 * (1 - e);
        if (width <= 1) continue;
        const x0 = side === 0 ? 0 : w - width;
        ctx.save();
        ctx.globalAlpha = k.alpha;
        ctx.fillStyle = p.curtainColor || '#7f1d1d';
        ctx.fillRect(x0, 0, width, h);
        for (let i = 0; i < folds; i++) {
          const fx = x0 + (width / folds) * i;
          ctx.globalAlpha = k.alpha * (i % 2 ? 0.2 : 0.34);
          ctx.fillStyle = i % 2 ? '#000000' : '#ffffff';
          ctx.fillRect(fx, 0, Math.max(1, (width / folds) * 0.55), h);
        }
        ctx.restore();
      }
    },
  },

  fabric: {
    label: 'Tecido rasgado',
    draw(ctx, w, h, p, env, k) {
      const t = k.t;
      const strips = Math.max(4, Math.round(Number(p.strips) || 14));
      const tear = Math.max(0, Math.min(1, Number(p.tear) || 0.5));
      const drift = 0.5 + Math.sin(t * 0.9) * 0.5;
      for (const line of k.lines) k.draw(line.text, line.x, line.y, line.px, { alpha: k.alpha });
      const stripH = h / strips;
      ctx.save();
      for (let i = 0; i < strips; i++) {
        const y = i * stripH;
        const off = (hash(i * 3.3) - 0.5) * w * 0.06 * tear * (0.4 + drift);
        ctx.globalAlpha = k.alpha * 0.5;
        ctx.fillStyle = i % 2 ? 'rgba(20,10,14,0.35)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(off, y, w, Math.max(1, stripH * 0.55));
        ctx.globalAlpha = k.alpha * 0.45;
        ctx.strokeStyle = p.fabricColor || '#efe6d2';
        ctx.lineWidth = Math.max(1, stripH * 0.08);
        for (let j = 0; j < 22; j++) {
          const th = hash(i * 7.1 + j * 1.7);
          if (th < 0.55) continue;
          const x0 = th * w;
          const len = stripH * (0.4 + hash(i + j) * 1.6);
          ctx.beginPath();
          ctx.moveTo(x0, y + stripH * 0.5);
          ctx.lineTo(x0 + Math.sin(t * 2 + j) * len * 0.4, y + stripH * 0.5 + len);
          ctx.stroke();
        }
      }
      ctx.restore();
    },
  },
};

let meltCanvas = null;

export const STYLE_IDS = Object.keys(STYLES);

/* ------------------------------ ruído de TV ------------------------------ */

let noiseTiles = [];
function tvNoise(t, w, h) {
  if (!noiseTiles.length) {
    for (let k = 0; k < 4; k++) {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      const g = c.getContext('2d');
      const img = g.createImageData(c.width, c.height);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = hash(i * 0.7 + k * 97) * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      noiseTiles.push(c);
    }
  }
  const idx = Math.floor(t * 24) % noiseTiles.length;
  return noiseTiles[idx];
}

/* ------------------------------ layout ------------------------------ */

function splitText(text) {
  return String(text == null ? '' : text).replace(/\\n/g, '\n').split(/\n|\|/).filter((s) => s.trim().length);
}

function layoutLines(text, k) {
  const lines = splitText(text);
  const out = [];
  const lineH = k.basePx * 1.12;
  const totalH = lineH * Math.max(1, lines.length);
  let y0 = k.h / 2 - totalH / 2 + lineH / 2;
  if (k.placement === 'lower') y0 = k.h * 0.8 - totalH / 2 + lineH / 2;
  if (k.placement === 'upper') y0 = k.h * 0.2 - totalH / 2 + lineH / 2;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    k.fontCtx.font = k.font;
    const width = k.fontCtx.measureText(line).width;
    let x = k.w / 2;
    if (k.align === 'left') x = k.w * 0.06 + width / 2;
    if (k.align === 'right') x = k.w * 0.94 - width / 2;
    out.push({ text: line, x, y: y0 + i * lineH, px: k.basePx, width });
  }
  return out;
}

function charLayout(text, k) {
  const lines = splitText(text);
  const chars = [];
  const lineH = k.basePx * 1.12;
  const totalH = lineH * Math.max(1, lines.length);
  let y0 = k.h * 0.45 - totalH / 2 + lineH / 2;
  if (k.placement === 'lower') y0 = k.h * 0.72 - totalH / 2 + lineH / 2;
  if (k.placement === 'upper') y0 = k.h * 0.18 - totalH / 2 + lineH / 2;
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].replace(/\\n/g, '');
    k.fontCtx.font = k.font;
    const widths = [...line].map((ch) => k.fontCtx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0);
    let x = k.w / 2 - total / 2;
    for (let i = 0; i < line.length; i++) {
      chars.push({ ch: line[i], x: x + widths[i] / 2, y: y0 + li * lineH });
      x += widths[i];
    }
  }
  return chars;
}

/* ------------------------------ render ------------------------------ */

let scratch = null;

function layerCanvas(w, h) {
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w;
    scratch.height = h;
  }
  const c = scratch.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, w, h);
  return c;
}

/**
 * Renderiza o texto. `opts.style` escolhe o estilo; todos os demais ajustes
 * vêm de `p` (parâmetros) e `env` (tempo/progresso do clipe).
 */
export function renderText(ctx, w, h, p, env, opts = {}) {
  const styleId = opts.style || 'neon';
  const style = STYLES[styleId] || STYLES.neon;
  const text = String(p.text != null ? p.text : (env.text || 'VORTEX'));
  const t = Math.max(0, Number(env.localTime) || 0);
  const dur = Math.max(0.1, Number(env.duration) || 3);
  const basePx = Math.max(10, (Number(p.size) || 0.12) * h);
  const font = fontFor(p, basePx);
  const fontCtx = layerCanvas(w, h);

  // Entrada/saída universais.
  const enter = Math.max(0.03, Number(p.enterSpeed) || 0.45);
  const exit = Math.max(0.03, Number(p.exitSpeed) || 0.45);
  const tin = clamp01(t / enter);
  const tout = clamp01((dur - t) / exit);
  let alpha = 1, dx = 0, dy = 0, scale = 1, wipe = 1;
  const entrance = p.entrance || 'fade';
  if (entrance === 'fade') alpha *= easeOut(tin);
  else if (entrance === 'zoom') { scale *= 0.55 + 0.45 * easeBack(tin); alpha *= easeOut(tin); }
  else if (entrance === 'slide') { dy += (1 - easeOut(tin)) * h * 0.22; alpha *= easeOut(tin); }
  else if (entrance === 'pop') { scale *= 0.2 + 0.8 * easeBack(tin); alpha *= easeOut(tin); }
  else if (entrance === 'wipe') { wipe = easeInOut(tin); alpha *= clamp01(tin * 3); }
  const exitAnim = p.exit || 'fade';
  if (exitAnim === 'fade') alpha *= easeOut(tout);
  else if (exitAnim === 'zoom') { scale *= 0.6 + 0.4 * easeIn(tout); alpha *= easeOut(tout); }
  else if (exitAnim === 'slide') { dy -= (1 - easeOut(tout)) * h * 0.18; alpha *= easeOut(tout); }
  else if (exitAnim === 'wipe') { wipe = Math.min(wipe, easeInOut(tout)); alpha *= clamp01(tout * 3); }
  alpha = clamp01(alpha);
  if (alpha <= 0.002) return;

  fontCtx.font = font;
  const maxW = w * (Number(p.maxWidth) || 0.86);
  let px = basePx;
  const plain = splitText(text).join('\n');
  // Reduz a fonte se o texto não couber.
  const longest = plain.split('\n').reduce((a, b) => (fontCtx.measureText(a).width > fontCtx.measureText(b).width ? a : b), '');
  const mw = fontCtx.measureText(longest).width;
  if (mw > maxW && mw > 0) px = Math.max(10, basePx * (maxW / mw));
  const fontFinal = fontFor(p, px);
  fontCtx.font = fontFinal;

  const k = {
    t, w, h, px, basePx: px, alpha, font: fontFinal, fontCtx,
    plain: text.replace(/\\n/g, '\n').split('\n').join(' '),
    placement: p.placement || 'center',
    align: p.align || 'center',
    maxW,
    lines: [],
    chars: [],
    draw: (txt, x, y, size, o) => drawLine(fontCtx, txt, x, y, size, p, env, o),
  };
  k.lines = layoutLines(text, k);
  k.chars = charLayout(text, k);

  style.draw(fontCtx, w, h, p, env, k);
  applyTexture(fontCtx, w, h, p);

  // Compõe o layer no canvas final com a animação universal.
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(dx, dy);
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -h / 2);
  if (wipe < 0.999) {
    ctx.beginPath();
    ctx.rect(0, 0, w * wipe, h);
    ctx.clip();
  }
  ctx.drawImage(scratch, 0, 0);
  ctx.restore();
}

// Compatibilidade: o catálogo de testes e integrações antigas consulta
// `textEngine.STYLES` como lista de ids.
export { STYLE_IDS as STYLES };

export function installTextEngine() {
  if (window.VortexText && window.VortexText.version === 2) return window.VortexText;
  window.VortexText = {
    version: 2,
    PARAMS: TEXT_BASE_PARAMS,
    FONTS,
    STYLES: Object.keys(STYLES),
    STYLE_LABELS: Object.fromEntries(Object.entries(STYLES).map(([id, s]) => [id, s.label])),
    baseParams,
    render: renderText,
    renderText,
    fontFor,
    contours: textContours,
  };
  return window.VortexText;
}
