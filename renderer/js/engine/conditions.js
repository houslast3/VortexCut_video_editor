/**
 * Condições (gatilhos) de efeitos — estilo filtros de TikTok.
 *
 * Cada condição é avaliada por quadro com as métricas de rosto/mão/objeto
 * detectadas. Várias condições no mesmo efeito funcionam como E (todas
 * precisam ser verdadeiras); use `not` para inverter uma delas.
 *
 * { type:'mouthOpen', op:'>', value:0.35, hold:0.4, not:false }
 */

export const CONDITION_TYPES = [
  { type: 'faceVisible', label: 'Rosto visível', kind: 'bool' },
  { type: 'mouthOpen', label: 'Boca aberta', kind: 'range' },
  { type: 'mouthClosed', label: 'Boca fechada', kind: 'range' },
  { type: 'smile', label: 'Sorriso', kind: 'range' },
  { type: 'blink', label: 'Piscando (olhos fechados)', kind: 'range' },
  { type: 'eyesOpen', label: 'Olhos abertos', kind: 'range' },
  { type: 'eyeLeftOpen', label: 'Olho esquerdo aberto', kind: 'range' },
  { type: 'eyeRightOpen', label: 'Olho direito aberto', kind: 'range' },
  { type: 'headTurnLeft', label: 'Cabeça virada p/ esquerda', kind: 'range' },
  { type: 'headTurnRight', label: 'Cabeça virada p/ direita', kind: 'range' },
  { type: 'handVisible', label: 'Mão visível', kind: 'bool' },
  { type: 'personVisible', label: 'Pessoa/objeto visível', kind: 'bool' },
  { type: 'targetVisible', label: 'Alvo do rastreio visível', kind: 'bool' },
];

const TYPE = new Map(CONDITION_TYPES.map((t) => [t.type, t]));
const holdState = new Map(); // `${clipId}:${index}` -> { lastTrue }

export function defaultCondition(type = 'mouthOpen') {
  const meta = TYPE.get(type);
  const base = { type, op: '>', value: 0.35, hold: 0, not: false };
  if (!meta || meta.kind === 'bool') return { type, op: 'true', value: 1, hold: 0, not: false };
  if (type === 'mouthClosed' || type === 'blink' || type === 'eyesOpen') base.value = 0.5;
  return base;
}

/** Métricas de um conjunto de detecções (rects do compositor). */
export function metricsFromRects(rects = [], detector = '') {
  const withFace = (rects || []).find((r) => r && r.features && r.features.metrics);
  const f = withFace ? withFace.features.metrics : null;
  const out = {
    faceVisible: !!withFace,
    handVisible: detector === 'hand' && (rects || []).length > 0,
    personVisible: (detector === 'face' || detector === 'pose' || detector === 'selfie' || detector === '') && (rects || []).length > 0,
    targetVisible: (rects || []).length > 0,
    mouthOpen: 0,
    mouthClosed: 1,
    smile: 0,
    blink: 0,
    eyesOpen: 0,
    eyeLeftOpen: 0,
    eyeRightOpen: 0,
    headTurnLeft: 0,
    headTurnRight: 0,
  };
  if (f) {
    out.mouthOpen = Number(f.mouthOpen) || 0;
    out.mouthClosed = 1 - out.mouthOpen;
    out.smile = Number(f.smile) || 0;
    out.eyesOpen = Number(f.eyesOpen) || 0;
    out.eyeLeftOpen = Number(f.eyeLeftOpen) || out.eyesOpen;
    out.eyeRightOpen = Number(f.eyeRightOpen) || out.eyesOpen;
    out.blink = Math.max(0, 1 - out.eyesOpen);
    const yaw = Number(f.headYaw) || 0;
    out.headTurnLeft = Math.max(0, -yaw);
    out.headTurnRight = Math.max(0, yaw);
  }
  if (detector === 'face' && out.faceVisible) out.personVisible = true;
  return out;
}

/**
 * Intensidade contínua (0..1) de uma condição.
 * Em vez de ligar/desligar no limite, sobe suavemente num intervalo de 25%,
 * então o efeito nasce com pouca força e cresce conforme o gesto aumenta.
 * É isso que permite "quando abre a boca, sai fogo" com intensidade real.
 */
export function conditionLevel(cond, metrics) {
  const meta = TYPE.get(cond && cond.type);
  if (!meta) return 0;
  if (meta.kind === 'bool') {
    const v = !!metrics[cond.type];
    return (cond.op === 'false' ? !v : v) ? 1 : 0;
  }
  const v = Number(metrics[cond.type] || 0);
  const target = cond.value == null ? 0.35 : Number(cond.value);
  const ramp = Math.max(0.05, Number(cond.ramp) || 0.25);
  let level = 0;
  switch (cond.op) {
    case '<': level = clamp01((target - v) / ramp); break;
    case '<=': level = clamp01((target + 0.001 - v) / ramp); break;
    case '==': level = Math.abs(v - target) < ramp / 2 ? 1 : 0; break;
    default: level = clamp01((v - target) / ramp); break;
  }
  return cond.not ? 1 - level : level;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function rawMatch(cond, metrics) {
  const meta = TYPE.get(cond.type);
  if (!meta) return false;
  if (meta.kind === 'bool') {
    const v = !!metrics[cond.type];
    return cond.op === 'false' ? !v : v;
  }
  const v = Number(metrics[cond.type] || 0);
  const target = cond.value == null ? 0.35 : Number(cond.value);
  switch (cond.op) {
    case '<': return v < target;
    case '<=': return v <= target;
    case '==': return Math.abs(v - target) < 1e-4;
    default: return v > target;
  }
}

export function evaluateConditions(conditions, metrics, opts = {}) {
  const list = Array.isArray(conditions) ? conditions.filter(Boolean) : [];
  if (!list.length) return { active: true, level: 1, metrics, values: [] };
  const clipId = opts.clipId || 'fx';
  const time = Number(opts.time) || 0;
  const values = [];
  let level = 1;
  list.forEach((cond, i) => {
    const key = `${clipId}:${i}`;
    let pass = rawMatch(cond, metrics);
    const hold = Math.max(0, Number(cond.hold) || 0);
    if (hold > 0) {
      const st = holdState.get(key) || { lastTrue: -Infinity };
      if (pass) { st.lastTrue = time; holdState.set(key, st); }
      else if (time - st.lastTrue <= hold) pass = true;
      else holdState.delete(key);
    }
    if (cond.not) pass = !pass;
    let lv = conditionLevel(cond, metrics);
    if (!pass) lv = 0;
    else if (hold > 0) lv = Math.max(lv, 0.65);
    level = Math.min(level, lv);
    values.push({ type: cond.type, value: Number(metrics[cond.type]) || 0, pass, level: lv });
  });
  return { active: level > 0.001, level, metrics, values };
}

export function conditionLabel(cond) {
  const meta = TYPE.get(cond && cond.type);
  if (!meta) return 'Condição';
  if (meta.kind === 'bool') return meta.label + (cond && cond.not ? ' (invertido)' : '');
  const op = cond && cond.op === '<' ? '<' : '>';
  return `${meta.label} ${op} ${Math.round((Number(cond && cond.value) || 0) * 100)}%${cond && cond.not ? ' (invertido)' : ''}`;
}

export function resetConditions() { holdState.clear(); }
