import { bus } from '../core/bus.js';
import { clamp, uid } from '../core/util.js';
import { nearestConnectedCut } from '../engine/transitions.js';

const EPS = 0.015;

export function trackKindFor(type) {
  if (type === 'audio') return 'audio';
  if (type === 'effect') return 'effect';
  if (type === 'lut') return 'lut';
  return 'video';
}

export function overlaps(aStart, aDur, bStart, bDur) {
  return aStart < bStart + bDur - EPS && aStart + aDur > bStart + EPS;
}

export function nextFreeStart(track, desired, duration, ignoreIds = []) {
  const ignore = new Set(ignoreIds);
  const clips = track.clips.filter((c) => !ignore.has(c.id)).sort((a, b) => a.start - b.start);
  let start = Math.max(0, desired);
  for (let pass = 0; pass < 40; pass++) {
    const hit = clips.find((c) => overlaps(start, duration, c.start, c.duration));
    if (!hit) return start;
    start = hit.start + hit.duration;
  }
  return start;
}

export function findTrack(ctx, kind, start, duration, preferId = null) {
  const { state } = ctx;
  const tracks = state.project.tracks;
  if (preferId) {
    const t = state.track(preferId);
    if (t && !t.locked && t.type === kind) return t;
  }
  const candidates = tracks.filter((t) => t.type === kind && !t.locked);
  for (const t of candidates) {
    const free = nextFreeStart(t, start, duration);
    if (Math.abs(free - start) < 0.001) return t;
  }
  if (candidates.length) return candidates[candidates.length - 1];
  return ensureTrack(ctx, kind);
}

export function ensureTrack(ctx, kind) {
  const { state } = ctx;
  let t = state.project.tracks.find((x) => x.type === kind);
  if (t) return t;
  t = state.addTrack(kind);
  return t;
}

export function addMediaClip(ctx, media, start = ctx.state.playhead, trackId = null, opts = {}) {
  if (!media) return null;
  const { state } = ctx;
  const isAudio = media.kind === 'audio';
  const kind = isAudio ? 'audio' : 'video';
  // Usa o intervalo marcado na mídia (source monitor ou prévia da biblioteca),
  // mesmo que outra mídia esteja aberta no monitor de origem.
  const range = opts.useRange === false ? null : state.rangeFor(media.id);
  let duration = range ? range.duration : (Number(media.duration) || (isAudio ? 3 : 5));
  if (media.kind === 'image' || media.kind === 'gif') duration = range ? range.duration : Math.max(1, Math.min(30, Number(opts.duration) || Number(media.duration) || 5));
  duration = Math.max(0.1, duration);
  const inPoint = range ? range.in : 0;
  const track = findTrack(ctx, kind, Math.max(0, start), duration, trackId);
  if (!track) return null;
  const free = nextFreeStart(track, Math.max(0, start), duration);
  const clip = state.addClip(track.id, {
    type: isAudio ? 'audio' : 'video',
    mediaId: media.id,
    start: free,
    duration,
    in: inPoint,
    out: inPoint + duration,
    volume: 1,
    opacity: 1,
    blend: 'normal',
    label: media.name,
    fadeIn: 0,
    fadeOut: 0,
  });
  if (free > start + 0.05) {
    bus.emit('toast', { message: `Clipe posicionado em ${free.toFixed(2)}s para não sobrepor.`, kind: 'info' });
  }
  return clip;
}

export function addEffectClip(ctx, effectId, start = ctx.state.playhead, trackId = null, opts = {}) {
  const { state, registry } = ctx;
  const mod = registry.get(effectId);
  if (!mod) { bus.emit('toast', { message: 'Efeito não encontrado.', kind: 'error' }); return null; }
  if (mod.category === 'transition') {
    bus.emit('toast', { message: 'Arraste a transição até a junção de dois vídeos conectados na mesma faixa.', kind: 'info' });
    return null;
  }
  if (mod.category === 'text') return addTextClip(ctx, effectId, start, opts);
  if (mod.category === 'audio') {
    if (opts.timeline) return addAudioEffectClip(ctx, effectId, start, trackId, opts);
    return applyEffectToSelection(ctx, effectId, { requireSelection: true });
  }
  const kind = mod.category === 'lut' ? 'lut' : 'effect';
  const duration = Math.max(0.1, Number(opts.duration) || Number(mod.defaultDuration) || 5);
  const track = findTrack(ctx, kind, Math.max(0, start), duration, trackId);
  if (!track) return null;
  const free = nextFreeStart(track, Math.max(0, start), duration);
  const params = registry.defaults(effectId, state);
  const conditions = Array.isArray(mod.defaultConditions) && mod.defaultConditions.length
    ? mod.defaultConditions.map((c) => ({ ...c }))
    : null;
  const clip = state.addClip(track.id, {
    type: kind === 'lut' ? 'lut' : 'effect',
    effectId: kind === 'lut' ? null : effectId,
    lutId: kind === 'lut' ? effectId : null,
    params,
    ...(conditions ? { conditions } : {}),
    start: free,
    duration,
    opacity: 1,
    blend: 'normal',
    label: mod.name,
  });
  bus.emit('toast', { message: `${mod.name} adicionado à timeline.`, kind: 'success' });
  return clip;
}

/**
 * Efeito de áudio como CLIPE na timeline: fica em uma faixa FX e vale para
 * todo o áudio que estiver abaixo dele (igual a um efeito de vídeo).
 */
export function addTransitionAtJoin(ctx, effectId, trackId, outgoingId, incomingId) {
  const { state, registry } = ctx;
  const mod = registry.get(effectId);
  const track = state.track(trackId);
  if (!mod || mod.category !== 'transition' || !track || track.type !== 'video' || track.locked) {
    bus.emit('toast', { message: 'Solte a transição sobre a junção de dois vídeos conectados na mesma faixa.', kind: 'warn' });
    return null;
  }
  const outgoing = state.clip(outgoingId);
  const incoming = state.clip(incomingId);
  const cut = outgoing && outgoing.start + outgoing.duration;
  const join = cut == null ? null : nearestConnectedCut(track, cut, 0.04);
  if (!join || join.outgoing.id !== outgoingId || join.incoming.id !== incomingId) {
    bus.emit('toast', { message: 'Os clipes já não formam uma junção válida para a transição.', kind: 'warn' });
    return null;
  }
  const maxDuration = Math.max(0.08, Math.min(20, outgoing.duration * 2, incoming.duration * 2));
  const duration = Math.min(maxDuration, Math.max(0.08, Number(mod.defaultDuration) || 1.2));
  state.checkpoint('Adicionar transição');
  incoming.transitionIn = {
    id: uid('transition'),
    effectId,
    fromClipId: outgoingId,
    duration,
    params: registry.defaults(effectId, state),
    keyframes: {},
    manualProgress: false,
  };
  state.activeTransitionId = incoming.transitionIn.id;
  state.select(incoming.id);
  state.markChanged('clips:changed', { id: incoming.id, transition: incoming.transitionIn.id });
  bus.emit('toast', { message: `${mod.name} aplicada ao corte entre os vídeos.`, kind: 'success' });
  return incoming.transitionIn;
}

export function addAudioEffectClip(ctx, effectId, start = ctx.state.playhead, trackId = null, opts = {}) {
  const { state, registry } = ctx;
  const mod = registry.get(effectId);
  if (!mod || mod.category !== 'audio') return null;
  const duration = Math.max(0.1, Number(opts.duration) || 5);
  const track = findTrack(ctx, 'effect', Math.max(0, start), duration, trackId);
  if (!track) return null;
  const free = nextFreeStart(track, Math.max(0, start), duration);
  const clip = state.addClip(track.id, {
    type: 'effect',
    effectId,
    params: registry.defaults(effectId, state),
    start: free,
    duration,
    opacity: 1,
    blend: 'normal',
    label: mod.name + ' (áudio)',
    audioEffect: true,
  });
  bus.emit('toast', { message: `${mod.name} aplicado ao áudio abaixo na timeline.`, kind: 'success' });
  return clip;
}

export function addTextClip(ctx, templateId, start = ctx.state.playhead, opts = {}) {
  const { state, registry } = ctx;
  const mod = registry.get(templateId);
  if (!mod) { bus.emit('toast', { message: 'Template de texto não encontrado.', kind: 'error' }); return null; }
  const params = registry.defaults(templateId, state);
  const text = String(opts.text != null ? opts.text : (params.text || 'Texto'));
  params.text = text;
  const duration = Math.max(0.2, Number(opts.duration) || 5);
  const track = findTrack(ctx, 'video', Math.max(0, start), duration, opts.trackId || null);
  if (!track) return null;
  const free = nextFreeStart(track, Math.max(0, start), duration);
  const clip = state.addClip(track.id, {
    type: 'text',
    text: { templateId, text, params },
    start: free,
    duration,
    opacity: 1,
    blend: 'normal',
    label: mod.name,
  });
  return clip;
}

export function addEffectRef(ctx, clip, effectId, target = 'video') {
  const { registry } = ctx;
  const mod = registry.get(effectId);
  if (!mod) return false;
  const listName = target === 'audio' ? 'audioFx' : 'effects';
  const list = Array.isArray(clip[listName]) ? clip[listName] : [];
  const ref = registry.makeEffectRef(effectId, ctx.state);
  list.push(ref);
  clip[listName] = list;
  return true;
}

export function applyEffectToSelection(ctx, effectId, { requireSelection = false } = {}) {
  const { state, registry } = ctx;
  const mod = registry.get(effectId);
  if (!mod) return null;
  if (mod.category === 'transition') {
    bus.emit('toast', { message: 'Transições só podem ser aplicadas à junção de dois vídeos conectados.', kind: 'info' });
    return null;
  }
  const selected = state.selectedClips();
  if (!selected.length) {
    if (mod.category === 'audio') {
      bus.emit('toast', { message: 'Selecione um clipe de áudio ou vídeo para aplicar o efeito de áudio.', kind: 'warn' });
      return null;
    }
    return addEffectClip(ctx, effectId, state.playhead);
  }
  if (mod.category === 'text') return addTextClip(ctx, effectId, state.playhead);
  if (mod.category === 'lut') return addEffectClip(ctx, effectId, state.playhead);
  if (mod.category === 'audio') {
    const targets = selected.filter((c) => c.type === 'audio' || (c.type === 'video' && (state.media(c.mediaId) || {}).hasAudio));
    if (!targets.length) {
      bus.emit('toast', { message: 'Nenhum clipe selecionado tem áudio.', kind: 'warn' });
      return null;
    }
    state.checkpoint('Adicionar efeito de áudio');
    for (const c of targets) addEffectRef(ctx, c, effectId, 'audio');
    state.markChanged('clips:changed');
    bus.emit('toast', { message: `${mod.name} aplicado ao áudio.`, kind: 'success' });
    return null;
  }
  const targets = selected.filter((c) => c.type !== 'effect' && c.type !== 'lut');
  if (!targets.length) {
    if (requireSelection) {
      bus.emit('toast', { message: 'Selecione um clipe de vídeo ou texto.', kind: 'warn' });
      return null;
    }
    return addEffectClip(ctx, effectId, state.playhead);
  }
  state.checkpoint('Adicionar efeito');
  for (const c of targets) addEffectRef(ctx, c, effectId, 'video');
  state.markChanged('clips:changed');
  bus.emit('toast', { message: `${mod.name} aplicado ao clipe.`, kind: 'success' });
  return null;
}

export function addMediaToTimeline(ctx, mediaId, start = ctx.state.playhead, trackId = null) {
  const media = ctx.state.media(mediaId);
  if (!media) return null;
  return addMediaClip(ctx, media, start, trackId);
}

export function setPlayhead(ctx, t) {
  ctx.player.seek(clamp(Number(t) || 0, 0, ctx.state.projectDuration()));
}
