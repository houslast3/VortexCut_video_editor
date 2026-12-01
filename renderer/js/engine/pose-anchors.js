/**
 * Âncoras de pose (MediaPipe Pose 33) e face 5 pontos.
 *
 * Um "registro de âncoras" guarda, por pessoa e por frame, os pontos que
 * servem para prender objetos, imagens e textos (punhos, topo da cabeça,
 * olhos, boca, nariz) e o quadrilátero dos olhos/boca usado para trocar a
 * face por uma imagem com warp.
 *
 * Este módulo é puro (sem DOM, sem canvas global): dá para testar no Node.
 * As coordenadas ficam normalizadas (0..1) no espaço da mídia de origem.
 */

export const SCHEMA = 1;

/** Âncoras publicadas. Ordem = ordem de desenho do overlay. */
export const ANCHOR_KEYS = [
  'headTop', 'leftEye', 'rightEye', 'nose', 'mouthLeft', 'mouthRight', 'mouthCenter', 'chin',
  'leftEar', 'rightEar', 'neck', 'leftShoulder', 'rightShoulder',
  'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist', 'leftHip', 'rightHip',
];

/** Âncoras que aceitam objeto/imagem/texto preso, agrupadas como o painel mostra. */
export const ATTACH_GROUPS = [
  { id: 'hands', label: 'Mãos', keys: ['leftWrist', 'rightWrist'] },
  { id: 'head', label: 'Cabeça', keys: ['headTop', 'leftEar', 'rightEar', 'neck'] },
  { id: 'face', label: 'Face', keys: ['face', 'nose', 'leftEye', 'rightEye', 'mouthCenter', 'mouthLeft', 'mouthRight', 'chin'] },
  { id: 'body', label: 'Corpo', keys: ['leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftHip', 'rightHip'] },
];

export const ANCHOR_LABELS = {
  headTop: 'Topo da cabeça',
  leftEye: 'Olho esquerdo',
  rightEye: 'Olho direito',
  nose: 'Nariz',
  mouthLeft: 'Boca esq.',
  mouthRight: 'Boca dir.',
  mouthCenter: 'Boca',
  chin: 'Queixo',
  leftEar: 'Orelha esq.',
  rightEar: 'Orelha dir.',
  neck: 'Pescoço',
  leftShoulder: 'Ombro esq.',
  rightShoulder: 'Ombro dir.',
  leftElbow: 'Cotovelo esq.',
  rightElbow: 'Cotovelo dir.',
  leftWrist: 'Punho esquerdo',
  rightWrist: 'Punho direito',
  leftHip: 'Quadril esq.',
  rightHip: 'Quadril dir.',
  face: 'Face (quadrilátero)',
};

export const ATTACHABLE = new Set(ATTACH_GROUPS.flatMap((g) => g.keys));

/** Índices do MediaPipe Pose (33 pontos). */
export const MP_POSE = {
  nose: 0, leftEye: 2, rightEye: 5, leftEar: 7, rightEar: 8,
  mouthLeft: 9, mouthRight: 10,
  leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16, leftHip: 23, rightHip: 24,
};

/** Índices de 478 pontos do FaceLandmarker usados no 5-pontos. */
export const FACE5 = {
  leftEye: [33, 133], rightEye: [362, 263], nose: [1], mouthLeft: [61], mouthRight: [291],
};

export const SMOOTH_DEFAULTS = {
  minCutoff: 1.35,
  beta: 0.035,
  dCutoff: 1.0,
  jumpLimit: 0.18,
  maxGap: 0.45,
  holdDecay: 0.86,
  minConf: 0.2,
};

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/** Ponto normalizado com confiança; null quando fora da faixa útil. */
export function point(x, y, conf = 1) {
  const p = { x: clamp(num(x), -0.3, 1.3), y: clamp(num(y), -0.3, 1.3), conf: clamp(num(conf, 1), 0, 1) };
  return p.conf > 0 ? p : null;
}

/** Eixo perpendicular (para cima na imagem) a partir de dois olhos. */
export function axisFromEyes(leftEye, rightEye) {
  const dx = rightEye.x - leftEye.x;
  const dy = rightEye.y - leftEye.y;
  const len = Math.hypot(dx, dy) || 1e-6;
  return { ux: dx / len, uy: dy / len, nx: dy / len, ny: -dx / len, len };
}

/**
 * Completa as âncoras que o esqueleto não dá diretamente: topo da cabeça,
 * queixo e cantos da boca saem dos olhos/nariz, sempre no eixo dos olhos.
 */
export function completeHead(anchors) {
  const le = anchors.leftEye;
  const re = anchors.rightEye;
  const nose = anchors.nose;
  if (!le || !re) {
    // Sem olhos: cair para o nariz e um eixo vertical fixo.
    if (nose) {
      const c = Math.max(0.02, nose.conf * 0.6);
      if (!anchors.headTop) anchors.headTop = point(nose.x, nose.y - 0.07, c);
      if (!anchors.chin) anchors.chin = point(nose.x, nose.y + 0.055, c);
      if (!anchors.mouthCenter) anchors.mouthCenter = point(nose.x, nose.y + 0.03, c);
      if (!anchors.mouthLeft) anchors.mouthLeft = point(nose.x - 0.02, nose.y + 0.03, c * 0.9);
      if (!anchors.mouthRight) anchors.mouthRight = point(nose.x + 0.02, nose.y + 0.03, c * 0.9);
    }
    return anchors;
  }
  const ax = axisFromEyes(le, re);
  const c = Math.min(le.conf, re.conf);
  const eyeMid = mid(le, re);
  if (!anchors.headTop) anchors.headTop = point(eyeMid.x + ax.nx * ax.len * 1.05, eyeMid.y + ax.ny * ax.len * 1.05, c);
  if (!anchors.chin) anchors.chin = point(eyeMid.x - ax.nx * ax.len * 1.1, eyeMid.y - ax.ny * ax.len * 1.1, c * 0.85);
  if (!anchors.mouthCenter) {
    anchors.mouthCenter = point(eyeMid.x - ax.nx * ax.len * 0.62, eyeMid.y - ax.ny * ax.len * 0.62, c * 0.9);
  }
  if (!anchors.mouthLeft) {
    anchors.mouthLeft = point(anchors.mouthCenter.x - ax.ux * ax.len * 0.33, anchors.mouthCenter.y - ax.uy * ax.len * 0.33, c * 0.8);
  }
  if (!anchors.mouthRight) {
    anchors.mouthRight = point(anchors.mouthCenter.x + ax.ux * ax.len * 0.33, anchors.mouthCenter.y + ax.uy * ax.len * 0.33, c * 0.8);
  }
  return anchors;
}

/** Esqueleto genérico (layout de índices) -> âncoras. */
function anchorsFromLayout(points, layout) {
  const out = {};
  for (const [key, idx] of Object.entries(layout)) {
    const kp = points[idx];
    if (!kp) continue;
    const p = point(kp.x, kp.y, kp.conf == null ? 1 : kp.conf);
    if (p) out[key] = p;
  }
  return completeHead(out);
}

/** Extrai âncoras de landmarks do MediaPipe Pose (33). */
export function anchorsFromMediaPipePose(landmarks) {
  if (!Array.isArray(landmarks) || !landmarks.length) return {};
  return anchorsFromLayout(landmarks, MP_POSE);
}

/** Converte os 5 pontos de face (ou landmarks 478) num quadrilátero estável. */
export function faceFrom5(points) {
  const le = points && points.leftEye;
  const re = points && points.rightEye;
  const ml = points && points.mouthLeft;
  const mr = points && points.mouthRight;
  const nose = points && points.nose;
  if (!le || !re) return null;
  const ax = axisFromEyes(le, re);
  if (ax.len < 1e-4) return null;
  const conf = clamp(Math.min(num(le.conf, 1), num(re.conf, 1), ml ? num(ml.conf, 1) : 1, mr ? num(mr.conf, 1) : 1), 0, 1);
  const eyeMid = mid(le, re);
  const mouthL = ml || point(eyeMid.x - ax.ux * ax.len * 0.33, eyeMid.y - ax.ny * ax.len * 0.62, conf * 0.7);
  const mouthR = mr || point(eyeMid.x + ax.ux * ax.len * 0.33, eyeMid.y - ax.ny * ax.len * 0.62, conf * 0.7);
  const upD = ax.len * 1.12;
  const downD = ax.len * 1.05;
  const quad = [
    { x: le.x + ax.nx * upD, y: le.y + ax.ny * upD },
    { x: re.x + ax.nx * upD, y: re.y + ax.ny * upD },
    { x: mouthR.x - ax.nx * downD, y: mouthR.y - ax.ny * downD },
    { x: mouthL.x - ax.nx * downD, y: mouthL.y - ax.ny * downD },
  ];
  return {
    quad,
    leftEye: le, rightEye: re, nose: nose || eyeMid, mouthLeft: mouthL, mouthRight: mouthR,
    angle: Math.atan2(ax.uy, ax.ux),
    scale: ax.len,
    conf,
  };
}

/** Face 5 pontos a partir de landmarks do FaceLandmarker (478) ou de âncoras. */
export function faceFromLandmarks(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 300) return null;
  const at = (idx) => landmarks[idx] && point(landmarks[idx].x, landmarks[idx].y, landmarks[idx].conf == null ? 1 : landmarks[idx].conf);
  const avg = (ids) => {
    const list = ids.map(at).filter(Boolean);
    if (!list.length) return null;
    return point(list.reduce((s, p) => s + p.x, 0) / list.length, list.reduce((s, p) => s + p.y, 0) / list.length, Math.min(...list.map((p) => p.conf)));
  };
  return faceFrom5({
    leftEye: avg(FACE5.leftEye), rightEye: avg(FACE5.rightEye), nose: avg(FACE5.nose),
    mouthLeft: avg(FACE5.mouthLeft), mouthRight: avg(FACE5.mouthRight),
  });
}

/** Face a partir das âncoras grosseiras do corpo (sem detector de face). */
export function faceFromAnchors(anchors) {
  if (!anchors || !anchors.leftEye || !anchors.rightEye) return null;
  return faceFrom5({
    leftEye: anchors.leftEye, rightEye: anchors.rightEye, nose: anchors.nose,
    mouthLeft: anchors.mouthLeft, mouthRight: anchors.mouthRight,
  });
}

export function angleBetween(from, to) {
  if (!from || !to) return 0;
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** Ângulos de referência de cada âncora presa (radianos), para girar o objeto. */
export function anglesFor(person) {
  const a = (person && person.anchors) || {};
  const headAngle = a.leftEye && a.rightEye ? Math.atan2(a.rightEye.y - a.leftEye.y, a.rightEye.x - a.leftEye.x) : 0;
  return {
    headTop: headAngle,
    leftEar: headAngle,
    rightEar: headAngle,
    neck: headAngle,
    face: headAngle,
    nose: headAngle,
    leftEye: headAngle,
    rightEye: headAngle,
    mouthCenter: headAngle,
    mouthLeft: headAngle,
    mouthRight: headAngle,
    chin: headAngle,
    leftWrist: angleBetween(a.leftElbow, a.leftWrist),
    rightWrist: angleBetween(a.rightElbow, a.rightWrist),
    leftElbow: angleBetween(a.leftShoulder, a.leftElbow),
    rightElbow: angleBetween(a.rightShoulder, a.rightElbow),
    leftShoulder: headAngle,
    rightShoulder: headAngle,
    leftHip: 0,
    rightHip: 0,
  };
}

/** Escala de referência por âncora (comprimento do membro / distância dos olhos). */
export function scaleRefFor(person) {
  const a = (person && person.anchors) || {};
  const face = person && person.face;
  const eye = face ? face.scale : (a.leftEye && a.rightEye ? dist(a.leftEye, a.rightEye) : 0);
  const arm = (w, e) => (a[w] && a[e] ? Math.max(0.02, dist(a[w], a[e])) : 0);
  const fallback = Math.max(0.06, (person && person.box && Math.min(person.box.w, person.box.h) * 0.3) || 0.1);
  return {
    default: Math.max(0.05, eye || fallback),
    leftWrist: arm('leftWrist', 'leftElbow') || fallback,
    rightWrist: arm('rightWrist', 'rightElbow') || fallback,
    headTop: Math.max(0.05, eye || fallback),
    face: Math.max(0.05, eye || fallback),
  };
}

export function createSeries({ mediaId, start = 0, end = 0, fps = 12, width = 0, height = 0, model = 'pose' } = {}) {
  return {
    v: SCHEMA, mediaId, start: num(start), end: num(end), fps: Math.max(1, num(fps, 12)),
    width: num(width), height: num(height), model, createdAt: Date.now(),
    frames: [], stats: null,
  };
}

function sortAnchors(anchors) {
  const out = {};
  for (const k of ANCHOR_KEYS) if (anchors[k]) out[k] = anchors[k];
  return out;
}

/** Adiciona um frame de detecções cruas. persons: [{id, box, conf, anchors, face}] */
export function pushFrame(series, t, persons) {
  const list = [];
  for (const p of persons || []) {
    const anchors = sortAnchors(p.anchors || {});
    if (!Object.keys(anchors).length) continue;
    const box = p.box || boxFromAnchors(anchors) || { x: 0, y: 0, w: 0.1, h: 0.1 };
    list.push({ id: p.id, conf: clamp(num(p.conf, 1), 0, 1), box, anchors, face: p.face || faceFromAnchors(anchors) });
  }
  list.sort((a, b) => b.conf - a.conf);
  list.forEach((p, i) => { if (p.id == null) p.id = i; });
  series.frames.push({ t: num(t), persons: list.map((p, i) => ({ ...p, id: num(p.id, i) })) });
  return series;
}

export function boxFromAnchors(anchors) {
  const pts = Object.values(anchors).filter(Boolean);
  if (pts.length < 2) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(0.01, Math.max(...xs) - x), h: Math.max(0.01, Math.max(...ys) - y) };
}

/* ------------------------------ suavização ------------------------------ */

class LowPass {
  constructor() { this.has = false; this.value = 0; }
  filter(value, alpha) {
    if (!this.has) { this.has = true; this.value = value; return value; }
    this.value = alpha * value + (1 - alpha) * this.value;
    return this.value;
  }
  reset() { this.has = false; }
}

/** Filtro One Euro: corta tremor em repouso e não atrasa movimento rápido. */
class OneEuro {
  constructor(cfg) {
    this.minCutoff = cfg.minCutoff;
    this.beta = cfg.beta;
    this.dCutoff = cfg.dCutoff;
    this.raw = new LowPass();
    this.out = new LowPass();
    this.dx = new LowPass();
    this.prev = null;
    this.vel = 0;
  }
  static alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * Math.max(0.01, cutoff));
    return clamp(dt / (dt + tau), 0.02, 1);
  }
  filter(value, dt) {
    const d = Math.max(1e-3, dt);
    if (this.prev != null) {
      const raw = (value - this.prev) / d;
      this.vel = this.dx.filter(raw, OneEuro.alpha(this.dCutoff, d));
    }
    this.prev = value;
    const cutoff = this.minCutoff + this.beta * Math.abs(this.vel);
    const a = OneEuro.alpha(cutoff, d);
    this.raw.filter(value, a);
    return this.out.filter(value, a);
  }
  reset() { this.raw.reset(); this.out.reset(); this.dx.reset(); this.prev = null; this.vel = 0; }
}

/**
 * Suaviza o registro inteiro: tremor some, movimento é preservado, buracos
 * curtos são interpolados e a cauda é segurada por até `maxGap` segundos.
 * A confiança cai nos frames preenchidos para o overlay avisar.
 */
export function smoothSeries(series, opts = {}) {
  const cfg = { ...SMOOTH_DEFAULTS, ...opts, fps: Math.max(1, series.fps || 12) };
  const frames = series.frames || [];
  if (!frames.length) { series.stats = emptyStats(); return series; }
  const gapFrames = Math.max(2, Math.round(cfg.maxGap * cfg.fps));
  const byPerson = new Map();
  frames.forEach((f, i) => {
    for (const p of f.persons || []) {
      if (!byPerson.has(p.id)) byPerson.set(p.id, []);
      byPerson.get(p.id).push(i);
    }
  });
  const out = frames.map((f) => ({ t: f.t, persons: [] }));
  const personMeta = new Map();
  for (const [pid, idxs] of byPerson) {
    idxs.sort((a, b) => a - b);
    const first = idxs[0];
    const last = idxs[Math.min(idxs.length - 1, idxs.length - 1)];
    const at = new Map(idxs.map((i) => [i, frames[i].persons.find((p) => p.id === pid)]));
    const lastMeta = at.get(last);
    personMeta.set(pid, lastMeta);
    const filters = new Map();
    const lastVal = new Map();
    let lastReal = first;
    for (let i = first; i <= last; i++) {
      const real = at.get(i) || null;
      const dt = i === first ? 1 / cfg.fps : (frames[i].t - frames[Math.max(first, i - 1)].t) || 1 / cfg.fps;
      const base = real || nearestTwo(at, i, first, last);
      if (!base) continue;
      const anchors = {};
      for (const key of ANCHOR_KEYS) {
        const sample = base.anchors[key];
        if (!sample) continue;
        let key2 = filters.get(key);
        if (!key2) { key2 = new OneEuro(cfg); filters.set(key, key2); }
        if (i - lastReal > gapFrames) key2.reset();
        const prev = lastVal.get(key);
        let x = sample.x;
        let y = sample.y;
        if (prev) {
          const dx = x - prev.x;
          const dy = y - prev.y;
          const len = Math.hypot(dx, dy);
          // Pulo absurdo (troca de pessoa): limita o quanto anda num frame.
          if (len > cfg.jumpLimit) {
            const k = cfg.jumpLimit / len;
            x = prev.x + dx * k;
            y = prev.y + dy * k;
          }
        }
        const sx = key2.filter(x, dt);
        const sy = key2.filter(y, dt);
        const smoothed = point(sx, sy, sample.conf);
        if (!smoothed) continue;
        lastVal.set(key, smoothed);
        anchors[key] = smoothed;
      }
      if (real) lastReal = i;
      const decay = real ? 1 : Math.pow(cfg.holdDecay, i - lastReal);
      const conf = clamp(num(base.conf, 1) * decay, 0, 1);
      const box = reachBox(anchors) || base.box;
      const face = faceFrom5({
        leftEye: anchors.leftEye, rightEye: anchors.rightEye, nose: anchors.nose,
        mouthLeft: anchors.mouthLeft, mouthRight: anchors.mouthRight,
      }) || (real ? real.face : null);
      out[i].persons.push({
        id: pid, conf, box, anchors, face,
        bridged: !real, held: !real && i > last,
      });
    }
  }
  for (const f of out) f.persons.sort((a, b) => b.conf - a.conf);
  series.frames = out;
  series.smoothed = { ...cfg };
  series.stats = stabilityStats(series);
  return series;
}

function reachBox(anchors) {
  const pts = ANCHOR_KEYS.map((k) => anchors[k]).filter(Boolean);
  if (pts.length < 3) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(0.01, Math.max(...xs) - x), h: Math.max(0.01, Math.max(...ys) - y) };
}

function nearestTwo(at, i, first, last) {
  let prev = null;
  for (let k = i; k >= first; k--) if (at.has(k)) { prev = { i: k, p: at.get(k) }; break; }
  let next = null;
  for (let k = i; k <= last; k++) if (at.has(k)) { next = { i: k, p: at.get(k) }; break; }
  if (!prev && !next) return null;
  if (!prev) return next.p;
  if (!next) return at.get(prev.i);
  const span = next.i - prev.i || 1;
  const k = (i - prev.i) / span;
  const anchors = {};
  for (const key of ANCHOR_KEYS) {
    const a = prev.p.anchors[key];
    const b = next.p.anchors[key];
    if (!a || !b) continue;
    anchors[key] = point(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, Math.min(a.conf, b.conf) * 0.9);
  }
  return {
    anchors,
    box: prev.p.box,
    conf: (prev.p.conf + next.p.conf) / 2,
  };
}

/* ------------------------------ consulta ------------------------------ */

/** Estado das âncoras no instante t (interpolado entre os dois frames vizinhos). */
export function seriesAt(series, t) {
  if (!series || !series.frames || !series.frames.length) return { persons: [] };
  const frames = series.frames;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (frames[m].t <= t) lo = m + 1;
    else hi = m - 1;
  }
  const a = frames[clamp(hi, 0, frames.length - 1)];
  const b = frames[clamp(lo, 0, frames.length - 1)];
  if (a === b) return { persons: a.persons.map(clonePerson) };
  const span = b.t - a.t;
  const k = span > 1e-4 ? clamp((t - a.t) / span, 0, 1) : 0;
  const persons = [];
  for (const pa of a.persons) {
    const pb = b.persons.find((x) => x.id === pa.id);
    if (!pb) { if (k < 0.5) persons.push(clonePerson(pa)); continue; }
    const anchors = {};
    for (const key of ANCHOR_KEYS) {
      const p1 = pa.anchors[key];
      const p2 = pb.anchors[key];
      if (!p1 && !p2) continue;
      const s = p1 && p2 ? { x: p1.x + (p2.x - p1.x) * k, y: p1.y + (p2.y - p1.y) * k } : (p1 || p2);
      anchors[key] = point(s.x, s.y, Math.min(p1 ? p1.conf : 1, p2 ? p2.conf : 1));
    }
    const face = faceFrom5({
      leftEye: anchors.leftEye, rightEye: anchors.rightEye, nose: anchors.nose,
      mouthLeft: anchors.mouthLeft, mouthRight: anchors.mouthRight,
    });
    persons.push({
      id: pa.id, conf: pa.conf + (pb.conf - pa.conf) * k, box: pa.box,
      anchors, face: face || pa.face, bridged: pa.bridged || pb.bridged,
    });
  }
  return { persons };
}

function clonePerson(p) {
  return { ...p, anchors: { ...p.anchors }, face: p.face ? { ...p.face, quad: p.face.quad.map((q) => ({ ...q })) } : null };
}

/** Pessoa + âncora pedidas num instante; null se não houver confiança. */
export function anchorAt(series, t, personId, anchorKey, minConf = 0.12) {
  const state = seriesAt(series, t);
  const person = personId == null
    ? state.persons.find((p) => p.anchors[anchorKey] && p.anchors[anchorKey].conf >= minConf)
    : state.persons.find((p) => p.id === personId);
  if (!person) return null;
  const p = person.anchors[anchorKey];
  if (!p || p.conf < minConf) return null;
  person.angles = anglesFor(person);
  person.scaleRef = scaleRefFor(person);
  return { person, point: p };
}

/**
 * Posição/rotação/escala final de um item preso a uma âncora.
 * `offsetX/offsetY` são em múltiplos da escala de referência da âncora.
 */
export function attachTransform(person, attach = {}) {
  const key = attach.anchor || 'rightWrist';
  const p = person.anchors[key];
  if (!p) return null;
  const conf = p.conf;
  const minConf = attach.minConf == null ? 0.15 : Number(attach.minConf);
  if (conf < minConf) return null;
  const angles = person.angles || anglesFor(person);
  const refs = person.scaleRef || scaleRefFor(person);
  const ref = refs[key] || refs.default;
  const angle = (angles[key] || 0) + (Number(attach.rotation) || 0) * (Math.PI / 180);
  const offX = (Number(attach.offsetX) || 0) * ref;
  const offY = (Number(attach.offsetY) || 0) * ref;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const width = ref * 2 * (attach.scale == null ? 1 : Number(attach.scale));
  return {
    x: p.x + offX * cos - offY * sin,
    y: p.y + offX * sin + offY * cos,
    angle, width, height: width, ref, conf,
    /* imagem/objeto preso na mão cresce do punho para fora do braço */
    facing: key.startsWith('left') || key.startsWith('right') ? 1 : 0,
  };
}

/** Quadrilátero da face (olhos/boca) num instante, para troca de face. */
export function faceQuadAt(series, t, personId, minConf = 0.15) {
  const state = seriesAt(series, t);
  const person = personId == null
    ? state.persons.find((p) => p.face && p.face.conf >= minConf)
    : state.persons.find((p) => p.id === personId);
  if (!person || !person.face || person.face.conf < minConf) return null;
  return person.face;
}

/** Âncora mais perto de um ponto (para o clique no monitor). */
export function hitTest(state, pt, { radius = 0.05, keys = null, minConf = 0.15 } = {}) {
  const wanted = keys ? new Set(keys) : null;
  let best = null;
  for (const person of state.persons || []) {
    for (const key of ANCHOR_KEYS) {
      if (wanted && !wanted.has(key)) continue;
      const p = person.anchors[key];
      if (!p || p.conf < minConf) continue;
      const d = dist(pt, p);
      if (d <= radius && (!best || d < best.distance)) best = { personId: person.id, anchor: key, distance: d, point: p };
    }
    if (person.face && person.face.conf >= minConf && (!wanted || wanted.has('face'))) {
      const c = person.face.quad.reduce((s, q) => ({ x: s.x + q.x / 4, y: s.y + q.y / 4 }), { x: 0, y: 0 });
      const d = dist(pt, c);
      if (d <= radius * 1.4 && (!best || d < best.distance)) best = { personId: person.id, anchor: 'face', distance: d, point: c };
    }
  }
  return best;
}

/* ------------------------------ estabilidade ------------------------------ */

function jitter(values) {
  if (values.length < 3) return 0;
  let sum = 0;
  for (let i = 2; i < values.length; i++) sum += Math.abs(values[i] - 2 * values[i - 1] + values[i - 2]);
  return sum / (values.length - 2);
}

function travel(values) {
  let sum = 0;
  for (let i = 1; i < values.length; i++) sum += Math.abs(values[i] - values[i - 1]);
  return sum;
}

export function emptyStats() {
  return { frames: 0, persons: 0, anchors: 0, bridged: 0, held: 0, jitter: 0, travel: 0, stable: true };
}

/**
 * Métricas do registro (vão para o log): tremor médio por âncora, quantas
 * âncoras aparecem e quantos frames foram preenchidos/segurados.
 */
export function stabilityStats(series) {
  const stats = emptyStats();
  const frames = (series && series.frames) || [];
  stats.frames = frames.length;
  const perKey = new Map();
  for (const f of frames) {
    for (const p of f.persons || []) {
      stats.persons++;
      if (p.bridged) stats.bridged++;
      if (p.held) stats.held++;
      for (const [k, v] of Object.entries(p.anchors || {})) {
        if (!v) continue;
        stats.anchors++;
        if (!perKey.has(k)) perKey.set(k, { x: [], y: [] });
        perKey.get(k).x.push(v.x);
        perKey.get(k).y.push(v.y);
      }
    }
  }
  let j = 0;
  let t = 0;
  let n = 0;
  for (const { x, y } of perKey.values()) {
    j += jitter(x) + jitter(y);
    t += travel(x) + travel(y);
    n++;
  }
  stats.jitter = n ? j / (n * 2) : 0;
  stats.travel = n ? t / (n * 2) : 0;
  stats.perAnchor = n;
  stats.stable = stats.anchors > 0 && stats.jitter < 0.004;
  return stats;
}

/** Linha de log do registro, sempre com os números de estabilidade. */
export function anchorLogLine(series) {
  const s = series.stats || stabilityStats(series);
  return `[anchors] ${series.mediaId} ${s.frames}f · ${s.anchors} âncoras · tremor ${(s.jitter * 1000).toFixed(2)}‰ · preenchidos ${s.bridged} · segurados ${s.held} ${s.stable ? '· estável' : '· instável'}`;
}

/* ------------------------------ geometria de warp ------------------------------ */

/**
 * Malha bilinear sobre o quadrilátero de destino (TL, TR, BR, BL) com
 * coordenadas de origem em 0..1. Cada célula sai em 2 triângulos com a
 * matriz afim pronta, porque o canvas 2D só sabe afim.
 */
export function warpMesh(quad, cols = 6, rows = 6) {
  const [tl, tr, br, bl] = quad;
  const cx = Math.max(1, Math.round(cols));
  const cy = Math.max(1, Math.round(rows));
  const lerpQ = (u, v) => {
    const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
    const bot = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
    return { x: top.x + (bot.x - top.x) * v, y: top.y + (bot.y - top.y) * v };
  };
  const cells = [];
  for (let y = 0; y < cy; y++) {
    for (let x = 0; x < cx; x++) {
      const u0 = x / cx;
      const u1 = (x + 1) / cx;
      const v0 = y / cy;
      const v1 = (y + 1) / cy;
      const dst = [lerpQ(u0, v0), lerpQ(u1, v0), lerpQ(u1, v1), lerpQ(u0, v1)];
      const src = [{ x: u0, y: v0 }, { x: u1, y: v0 }, { x: u1, y: v1 }, { x: u0, y: v1 }];
      cells.push({ src, dst });
    }
  }
  return cells;
}

/** Matriz afim que leva o triângulo de origem (0..1) ao de destino. */
export function triAffine(s0, s1, s2, d0, d1, d2, w, h) {
  const sx0 = s0.x * w;
  const sy0 = s0.y * h;
  const sx1 = s1.x * w;
  const sy1 = s1.y * h;
  const sx2 = s2.x * w;
  const sy2 = s2.y * h;
  const den = sx0 * (sy1 - sy2) - sx1 * (sy0 - sy2) + sx2 * (sy0 - sy1);
  if (!den) return null;
  const a = (d0.x * (sy1 - sy2) - d1.x * (sy0 - sy2) + d2.x * (sy0 - sy1)) / den;
  const c = (d0.y * (sy1 - sy2) - d1.y * (sy0 - sy2) + d2.y * (sy0 - sy1)) / den;
  const b = (d0.x * (sx2 - sx1) - d1.x * (sx2 - sx0) + d2.x * (sx1 - sx0)) / den;
  const d = (d0.y * (sx2 - sx1) - d1.y * (sx2 - sx0) + d2.y * (sx1 - sx0)) / den;
  const e = (d0.x * (sx1 * sy2 - sx2 * sy1) + d1.x * (sx2 * sy0 - sx0 * sy2) + d2.x * (sx0 * sy1 - sx1 * sy0)) / den;
  const f = (d0.y * (sx1 * sy2 - sx2 * sy1) + d1.y * (sx2 * sy0 - sx0 * sy2) + d2.y * (sx0 * sy1 - sx1 * sy0)) / den;
  return { a, b, c, d, e, f };
}

/**
 * Desenha `img` deformada no quadrilátero `quad` (coordenadas de destino em
 * unidades de canvas). `mesh` vem de warpMesh.
 */
export function drawQuadWarp(ctx, img, mesh, { w = 1, h = 1, alpha = 1, smooth = true } = {}) {
  const prevAlpha = ctx.globalAlpha;
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.globalAlpha = prevAlpha * clamp(alpha, 0, 1);
  ctx.imageSmoothingEnabled = smooth;
  const triangles = [];
  for (const cell of mesh) {
    triangles.push([cell.src[0], cell.src[1], cell.src[2], cell.dst[0], cell.dst[1], cell.dst[2]]);
    triangles.push([cell.src[0], cell.src[2], cell.src[3], cell.dst[0], cell.dst[2], cell.dst[3]]);
  }
  for (const t of triangles) {
    const m = triAffine(t[0], t[1], t[2], t[3], t[4], t[5], w, h);
    if (!m) continue;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(t[3].x, t[3].y);
    ctx.lineTo(t[4].x, t[4].y);
    ctx.lineTo(t[5].x, t[5].y);
    ctx.closePath();
    ctx.clip();
    ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    try { ctx.drawImage(img, 0, 0, w, h); } catch (e) { /* quadro instável */ }
    ctx.restore();
  }
  ctx.globalAlpha = prevAlpha;
  ctx.imageSmoothingEnabled = prevSmooth;
  return mesh;
}

/** Leva um ponto normalizado da mídia para o canvas (fit + transform do clipe). */
export function mapPointToCanvas(p, { mediaW, mediaH, transform = {}, W, H }) {
  if (!mediaW || !mediaH) return null;
  const scaleFit = Math.min(W / mediaW, H / mediaH);
  const fw = mediaW * scaleFit;
  const fh = mediaH * scaleFit;
  const fx = (W - fw) / 2;
  const fy = (H - fh) / 2;
  const scale = Number(transform.scale) || 1;
  const rot = ((Number(transform.rotation) || 0) * Math.PI) / 180;
  const cx = W / 2;
  const cy = H / 2;
  const x0 = fx + p.x * fw - cx;
  const y0 = fy + p.y * fh - cy;
  const sx = x0 * scale * (transform.flipH ? -1 : 1);
  const sy = y0 * scale * (transform.flipV ? -1 : 1);
  return {
    x: sx * Math.cos(rot) - sy * Math.sin(rot) + cx + (Number(transform.x) || 0) * W,
    y: sx * Math.sin(rot) + sy * Math.cos(rot) + cy + (Number(transform.y) || 0) * H,
  };
}
