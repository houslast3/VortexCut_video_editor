/**
 * Keyframes genéricos por clipe.
 *
 * Estrutura no clipe:
 *   clip.keyframes = {
 *     'opacity': [{ t: 0, v: 1, ease: 'linear' }, ...],
 *     'transform.x': [...],
 *     'volume': [...],
 *     'color.brightness': [...],
 *   }
 *
 * `t` é sempre relativo ao início do clipe (segundos). Todos os parâmetros
 * numéricos da interface (posição, escala, opacidade, volume, EQ, cor…) usam
 * este mesmo módulo, então qualquer um deles pode ser animado.
 */

const EASES = {
  linear: (k) => k,
  easeIn: (k) => k * k,
  easeOut: (k) => 1 - (1 - k) * (1 - k),
  easeInOut: (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k)),
  hold: () => 0,
};

export const KEYFRAME_EASES = [
  { value: 'linear', label: 'Linear' },
  { value: 'easeIn', label: 'Acelerar' },
  { value: 'easeOut', label: 'Desacelerar' },
  { value: 'easeInOut', label: 'Suave' },
  { value: 'hold', label: 'Segurar' },
];

/** Tempo local (0 = primeiro frame do clipe). */
export function localTime(clip, time) {
  return Math.max(0, Number(time) - Number((clip && clip.start) || 0));
}

export function kfList(clip, path) {
  const all = clip && clip.keyframes;
  const list = all && all[path];
  return Array.isArray(list) && list.length ? list : null;
}

export function hasKeyframes(clip, path = null) {
  if (!clip || !clip.keyframes) return false;
  if (path) return !!kfList(clip, path);
  return Object.keys(clip.keyframes).some((k) => (clip.keyframes[k] || []).length);
}

export function keyframeValue(clip, path, time, fallback) {
  const list = kfList(clip, path);
  if (!list) return fallback;
  const t = localTime(clip, time);
  if (t <= list[0].t) return list[0].v;
  const last = list[list.length - 1];
  if (t >= last.t) return last.v;
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= t) lo = mid + 1; else hi = mid - 1;
  }
  const a = list[Math.max(0, hi)];
  const b = list[Math.min(list.length - 1, hi + 1)];
  const span = b.t - a.t;
  const raw = span > 0 ? (t - a.t) / span : 0;
  const ease = EASES[b.ease] || EASES.linear;
  return Number(a.v) + (Number(b.v) - Number(a.v)) * ease(Math.max(0, Math.min(1, raw)));
}

function sortKfs(list) {
  list.sort((a, b) => a.t - b.t);
  return list;
}

/** Cria/atualiza um keyframe no instante `time` (tempo da timeline). */
export function setKeyframe(clip, path, time, value, ease = 'linear') {
  if (!clip) return null;
  const t = localTime(clip, time);
  clip.keyframes = clip.keyframes || {};
  const list = Array.isArray(clip.keyframes[path]) ? clip.keyframes[path] : [];
  const tol = Math.max(0.012, 0.5 / 30);
  const existing = list.find((k) => Math.abs(k.t - t) <= tol);
  if (existing) {
    existing.v = Number(value);
    existing.ease = ease;
  } else {
    list.push({ t: Math.round(t * 1000) / 1000, v: Number(value), ease });
  }
  clip.keyframes[path] = sortKfs(list);
  return clip.keyframes[path];
}

export function keyframeAt(clip, path, time, tol = null) {
  const list = kfList(clip, path);
  if (!list) return null;
  const t = localTime(clip, time);
  const range = tol == null ? Math.max(0.02, 0.5 / 30) : tol;
  return list.find((k) => Math.abs(k.t - t) <= range) || null;
}

export function removeKeyframeAt(clip, path, time, tol = null) {
  const list = kfList(clip, path);
  if (!list) return false;
  const hit = keyframeAt(clip, path, time, tol);
  if (!hit) return false;
  clip.keyframes[path] = list.filter((k) => k !== hit);
  if (!clip.keyframes[path].length) delete clip.keyframes[path];
  return true;
}

export function clearKeyframes(clip, path = null) {
  if (!clip || !clip.keyframes) return false;
  if (path) {
    delete clip.keyframes[path];
    return true;
  }
  clip.keyframes = {};
  return true;
}

/**
 * Liga/desliga o keyframe do parâmetro no instante atual.
 * Sem keyframe no instante: usa o valor atual do parâmetro como base para o
 * primeiro ponto (assim o usuário não perde o ajuste que já fez).
 */
export function toggleKeyframe(clip, path, time, value) {
  const existing = keyframeAt(clip, path, time);
  if (existing) {
    removeKeyframeAt(clip, path, time);
    return 'removed';
  }
  setKeyframe(clip, path, time, value);
  return 'added';
}

/** Todos os instantes (locais) que têm algum keyframe, para desenhar na timeline. */
export function keyframeTimes(clip) {
  const out = new Set();
  if (!clip || !clip.keyframes) return [];
  for (const list of Object.values(clip.keyframes)) {
    for (const k of list || []) out.add(Math.round(Number(k.t) * 1000) / 1000);
  }
  return [...out].sort((a, b) => a - b);
}

/** Próximo/anterior instante com keyframe (navegação). */
export function nextKeyframeTime(clip, time, dir = 1) {
  const times = keyframeTimes(clip);
  if (!times.length) return null;
  const t = localTime(clip, time);
  if (dir > 0) return times.find((x) => x > t + 1e-3) ?? null;
  return [...times].reverse().find((x) => x < t - 1e-3) ?? null;
}
