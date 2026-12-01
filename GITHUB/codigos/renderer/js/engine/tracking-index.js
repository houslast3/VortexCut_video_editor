/*
 * Índice do catálogo de rostos.
 *
 * O catálogo é gerado UMA vez (ao colocar a cena na timeline) com ~8 amostras
 * por segundo. Antes, cada quadro e cada efeito fazia uma varredura linear
 * sobre todas as amostras e interpolava profundamente o objeto de features
 * (landmarks, partes, blendshapes). Aqui as posições viram arrays numéricos e
 * a busca passa a ser binária: o render só LÊ a posição já calculada.
 */

const isNumArray = (v) => Array.isArray(v) && v.length && v.every((x) => typeof x === 'number' || Array.isArray(x));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Interpola números, pares [x,y] e objetos rasos de números. */
export function lerpSmall(a, b, k) {
  if (a == null) return b;
  if (b == null) return a;
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    const out = new Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = lerpSmall(a[i], b[i], k);
    return out;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const out = { ...a };
    for (const key of Object.keys(a)) {
      if (!(key in b)) continue;
      const va = a[key];
      const vb = b[key];
      if (typeof va === 'number' && typeof vb === 'number') out[key] = va + (vb - va) * k;
      else if (Array.isArray(va) && Array.isArray(vb) && va.length === vb.length && isNumArray(va)) out[key] = lerpSmall(va, vb, k);
    }
    return out;
  }
  return k >= 0.5 ? b : a;
}

/** Campos pequenos que valem a pena interpolar (o resto vem do quadro mais perto). */
const SMOOTH_KEYS = [
  'mouth', 'eyes', 'brows', 'head', 'face', 'hair', 'parts', 'head3d', 'metrics',
  // Sem estes a boca/queixo/nariz "pulavam" entre amostras enquanto a caixa
  // deslizava suave — era o tremor que aparecia nos acessórios colados.
  'oval', 'nose', 'blendshapes',
];

export function blendFeatures(a, b, k) {
  if (!a) return b || null;
  if (!b) return a;
  if (k <= 0) return a;
  if (k >= 1) return b;
  const out = { ...a };
  for (const key of SMOOTH_KEYS) {
    if (!(key in a) || !(key in b)) continue;
    const va = a[key];
    const vb = b[key];
    if (typeof va === 'number' && typeof vb === 'number') out[key] = va + (vb - va) * k;
    else if (Array.isArray(va) && Array.isArray(vb) && va.length === vb.length) out[key] = lerpSmall(va, vb, k);
    else if (va && vb && typeof va === 'object' && typeof vb === 'object') out[key] = lerpSmall(va, vb, k);
  }
  return out;
}

/** IoU entre duas caixas normalizadas. */
export function boxIoU(a, b) {
  if (!a || !b) return 0;
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const ua = a.w * a.h + b.w * b.h - inter;
  return ua > 0 ? inter / ua : 0;
}

/**
 * IDENTIDADE DOS ROSTOS entre amostras.
 *
 * O MediaPipe (runningMode IMAGE) devolve os rostos em ordem arbitrária a cada
 * quadro; o "id" dele é só o índice do array. Usar esse índice como identidade
 * fazia os dois rostos trocarem de ID quando a ordem mudava — o efeito pulava
 * de um rosto para o outro, aparecia no lugar errado e às vezes dois rostos
 * ficavam com o mesmo ID (features de um desenhadas na caixa do outro).
 *
 * Aqui a identidade é casada um-para-um pelo melhor IoU (ou, se não houver
 * sobreposição, pela distância entre centros), sempre com ID único.
 */
const finiteBox = (b) => !!b && Number.isFinite(b.x) && Number.isFinite(b.y)
  && Number.isFinite(b.w) && Number.isFinite(b.h) && b.w > 0 && b.h > 0;

export function assignFaceIds(boxes, prev, counter = { next: 0 }) {
  const list = Array.isArray(boxes) ? boxes.filter(finiteBox) : [];
  const old = Array.isArray(prev) ? prev.filter((b) => finiteBox(b) && b.id != null) : [];
  if (!list.length) return list;
  const pairs = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    const areaA = a.w * a.h;
    for (let j = 0; j < old.length; j++) {
      const b = old[j];
      const areaB = b.w * b.h;
      // Um rosto de fundo (minúsculo) não pode herdar o ID de um rosto em
      // close (ou vice-versa): tamanhos muito diferentes = outra pessoa.
      const ratio = Math.max(areaA, areaB) / Math.max(1e-9, Math.min(areaA, areaB));
      if (ratio > 4) continue;
      const iou = boxIoU(a, b);
      if (iou > 0.02) { pairs.push({ i, j, score: 1 + iou }); continue; }
      const dx = (a.x + a.w / 2) - (b.x + b.w / 2);
      const dy = (a.y + a.h / 2) - (b.y + b.h / 2);
      const scale = Math.max(0.02, (a.w + a.h + b.w + b.h) / 4);
      const d = Math.hypot(dx, dy) / scale;
      // Movimento rápido sem sobreposição: só casa se estiver bem perto.
      if (d < 0.9) pairs.push({ i, j, score: 0.5 * (1 - d / 0.9) });
    }
  }
  pairs.sort((p, q) => q.score - p.score);
  const taken = new Array(list.length).fill(null);
  const usedOld = new Set();
  for (const p of pairs) {
    if (taken[p.i] != null || usedOld.has(p.j)) continue;
    taken[p.i] = old[p.j].id;
    usedOld.add(p.j);
  }
  const usedIds = new Set(taken.filter((v) => v != null));
  for (let i = 0; i < list.length; i++) {
    if (taken[i] == null) {
      let id = counter.next++;
      while (usedIds.has(id)) id = counter.next++;
      taken[i] = id;
      usedIds.add(id);
    }
    list[i].id = taken[i];
  }
  return list;
}

/**
 * Constrói o índice: tempos em Float64Array + uma fileira de Float32Array por
 * rosto (x, y, w, h + validade). Custo único, feito quando o catálogo chega.
 */
export function buildFaceIndex(faces) {
  const frames = (faces && Array.isArray(faces.frames)) ? faces.frames : [];
  const n = frames.length;
  const times = new Float64Array(n);
  const rows = [];
  const byId = new Map();
  for (let i = 0; i < n; i++) {
    const f = frames[i] || {};
    times[i] = Number(f.t) || 0;
    const seen = new Map();
    for (const b of f.boxes || []) {
      if (!b || b.id == null) continue;
      const prev = seen.get(b.id);
      // Mesmo ID duas vezes na mesma amostra (catálogo antigo): fica o maior,
      // para o efeito não trocar de rosto no meio do caminho.
      if (prev && (Number(prev.w) * Number(prev.h)) >= (Number(b.w) * Number(b.h))) continue;
      seen.set(b.id, b);
    }
    for (const [id, b] of seen) {
      let row = byId.get(id);
      if (!row) {
        row = {
          id,
          x: new Float32Array(n), y: new Float32Array(n),
          w: new Float32Array(n), h: new Float32Array(n),
          seen: new Uint8Array(n),
          box: new Array(n),
        };
        byId.set(id, row);
        rows.push(row);
      }
      row.x[i] = Number(b.x) || 0;
      row.y[i] = Number(b.y) || 0;
      row.w[i] = Number(b.w) || 0;
      row.h[i] = Number(b.h) || 0;
      row.box[i] = b;
      row.seen[i] = 1;
    }
  }
  // 1) Fecha buracos CURTOS de detecção. O rosto "pisca" (uma amostra sem
  //    detecção no meio do movimento) e o efeito desaparecia por um instante.
  //    Buracos de até ~300 ms são interpolados entre os vizinhos (com o
  //    detector a 15 fps isso são ~4 amostras: cobre uma piscada/virada).
  const step = n > 1 ? Math.abs(times[1] - times[0]) || 0 : 0;
  const maxGapK = step > 0 ? Math.max(1, Math.round(0.3 / step)) : 1;
  for (const row of rows) {
    for (let i = 1; i < n - 1; i++) {
      if (row.seen[i]) continue;
      let before = -1;
      for (let k = i - 1; k >= 0 && i - k <= maxGapK; k--) if (row.seen[k]) { before = k; break; }
      let after = -1;
      for (let k = i + 1; k < n && k - i <= maxGapK; k++) if (row.seen[k]) { after = k; break; }
      if (before < 0 || after < 0) continue;
      const span = Math.max(1e-4, times[after] - times[before]);
      const kk = clamp01((times[i] - times[before]) / span);
      row.x[i] = row.x[before] + (row.x[after] - row.x[before]) * kk;
      row.y[i] = row.y[before] + (row.y[after] - row.y[before]) * kk;
      row.w[i] = row.w[before] + (row.w[after] - row.w[before]) * kk;
      row.h[i] = row.h[before] + (row.h[after] - row.h[before]) * kk;
      row.box[i] = row.box[before] || row.box[after] || null;
      row.seen[i] = 1;
    }
  }
  // 2) Suaviza a trajetória com média de 3 amostras: tira o tremor de 1–2 px
  //    que fazia o acessório "tremer" no rosto, sem atrasar o movimento.
  for (const row of rows) {
    const X = row.x.slice();
    const Y = row.y.slice();
    const Wd = row.w.slice();
    const Hh = row.h.slice();
    for (let i = 0; i < n; i++) {
      if (!row.seen[i]) continue;
      const hasPrev = i > 0 && row.seen[i - 1];
      const hasNext = i < n - 1 && row.seen[i + 1];
      if (!hasPrev && !hasNext) continue;
      const w0 = hasPrev ? 0.25 : 0;
      const w2 = hasNext ? 0.25 : 0;
      const w1 = 1 - w0 - w2;
      // Só soma os vizinhos que existem (índice fora da faixa vira NaN).
      const p = hasPrev ? 1 : 0;
      const q = hasNext ? 1 : 0;
      row.x[i] = (p ? X[i - 1] * w0 : 0) + X[i] * w1 + (q ? X[i + 1] * w2 : 0);
      row.y[i] = (p ? Y[i - 1] * w0 : 0) + Y[i] * w1 + (q ? Y[i + 1] * w2 : 0);
      row.w[i] = (p ? Wd[i - 1] * w0 : 0) + Wd[i] * w1 + (q ? Wd[i + 1] * w2 : 0);
      row.h[i] = (p ? Hh[i - 1] * w0 : 0) + Hh[i] * w1 + (q ? Hh[i + 1] * w2 : 0);
    }
  }
  return { times, rows, byId, frames, count: n };
}

/** Índice da última amostra com t <= time (busca binária). */
export function frameIndexAt(times, time) {
  let lo = 0;
  let hi = times.length - 1;
  if (hi < 0) return -1;
  if (time <= times[0]) return 0;
  if (time >= times[hi]) return hi;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= time) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/**
 * Posição dos rostos no tempo pedido. Sem varredura, sem deep clone:
 * boxes vêm dos arrays e features só são misturadas nos campos pequenos.
 *
 * A amostra mais próxima manda: se o rosto NÃO foi detectado nela, ele não é
 * devolvido. Era isso que deixava um "fantasma" do rosto parado no último
 * lugar depois que a pessoa saía do enquadramento.
 */
export function queryFaceIndex(index, mediaTime, opts = {}) {
  const maxGap = opts.maxGap == null ? 2.5 : opts.maxGap;
  // Janela em que um rosto que falhou a detecção continua sendo desenhado na
  // última posição conhecida (em vez de piscar fora da tela).
  const hold = opts.hold == null ? 0.3 : opts.hold;
  if (!index || !index.count) return null;
  const i = frameIndexAt(index.times, mediaTime);
  if (i < 0) return null;
  const n = index.count;
  const a = i;
  const b = Math.min(n - 1, i + 1);
  const nearest = Math.abs(index.times[a] - mediaTime) <= Math.abs(index.times[b] - mediaTime) ? a : b;
  if (Math.abs(index.times[nearest] - mediaTime) > maxGap) return null;
  const span = Math.max(1e-4, index.times[b] - index.times[a]);
  const k = a === b ? 0 : clamp01((mediaTime - index.times[a]) / span);
  const out = [];
  for (const row of index.rows) {
    const fa = row.seen[a] ? a : -1;
    const fb = row.seen[b] ? b : -1;
    let from = -1;
    let to = -1;
    let kk = 0;
    if (fa >= 0 && fb >= 0 && a !== b) { from = a; to = b; kk = k; }
    else if (row.seen[nearest]) { from = nearest; to = nearest; }
    else if (hold > 0) {
      // Buraco curto: segura a posição mais próxima dentro da janela. O raio é
      // medido em TEMPO (a taxa do catálogo pode variar entre vídeos).
      const stepT = n > 1 ? Math.abs(index.times[1] - index.times[0]) || 0 : 0;
      const reach = stepT > 0 ? Math.max(1, Math.ceil(hold / stepT)) : 6;
      for (let d = 1; d <= reach && from < 0; d++) {
        const cands = [nearest - d, nearest + d];
        for (const c of cands) {
          if (c < 0 || c >= n || !row.seen[c]) continue;
          if (Math.abs(index.times[c] - mediaTime) <= hold) { from = c; to = c; break; }
        }
      }
    }
    if (from < 0) continue;
    const box = {
      id: row.id,
      x: row.x[from] + (row.x[to] - row.x[from]) * kk,
      y: row.y[from] + (row.y[to] - row.y[from]) * kk,
      w: row.w[from] + (row.w[to] - row.w[from]) * kk,
      h: row.h[from] + (row.h[to] - row.h[from]) * kk,
    };
    const fa0 = row.box[from] || null;
    const fb0 = to === from ? fa0 : (row.box[to] || null);
    if (fa0 && fa0.name) box.name = fa0.name;
    const features = blendFeatures(fa0 && fa0.features, fb0 && fb0.features, kk);
    if (features) box.features = features;
    out.push(box);
  }
  return out;
}
