import { uid, clone, clamp, round } from './core/util.js';
import { bus } from './core/bus.js';

const CLEAN_MEDIA_KEYS = ['src', 'thumbUrl', 'proxyUrl', 'audioUrl', 'peaksUrl', 'path', 'proxyReady'];

export function cleanMedia(m) {
  const out = { ...m };
  for (const k of CLEAN_MEDIA_KEYS) delete out[k];
  return out;
}

export function cleanProject(p) {
  return {
    ...p,
    media: (p.media || []).map(cleanMedia),
  };
}

export function newClip(opts = {}) {
  const type = opts.type || 'video';
  const clip = {
    id: uid('clip'),
    type,
    mediaId: opts.mediaId || null,
    start: Math.max(0, Number(opts.start) || 0),
    duration: Math.max(0.04, Number(opts.duration) || 5),
    in: Math.max(0, Number(opts.in) || 0),
    out: opts.out != null ? Number(opts.out) : null,
    speed: Number(opts.speed) || 1,
    volume: opts.volume != null ? Number(opts.volume) : 1,
    opacity: opts.opacity != null ? Number(opts.opacity) : 1,
    blend: opts.blend || 'normal',
    enabled: opts.enabled !== false,
    label: opts.label || '',
    transform: { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false, ...(opts.transform || {}) },
    color: { brightness: 0, contrast: 0, saturation: 0, hue: 0, ...(opts.color || {}) },
    eq: { low: 0, mid: 0, high: 0, ...(opts.eq || {}) },
    keyframes: opts.keyframes || {},
    volumePoints: opts.volumePoints || null,
    reverse: !!opts.reverse,
    effects: opts.effects || [],
    audioFx: opts.audioFx || [],
    text: opts.text || null,
    detector: opts.detector || null,
    effectId: opts.effectId || null,
    lutId: opts.lutId || null,
    params: opts.params || {},
    tracking: opts.tracking || null,
    conditions: opts.conditions || null,
    script: opts.script || '',
    autoSubject: opts.autoSubject || null,
    faceDisabled: opts.faceDisabled || null,
    detectOffset: opts.detectOffset || null,
    segmentation: opts.segmentation || null,
    attach: opts.attach || null,
    transitionIn: opts.transitionIn || null,
    ai: opts.ai || null,
    meta: opts.meta || {},
    fadeIn: Number(opts.fadeIn) || 0,
    fadeOut: Number(opts.fadeOut) || 0,
    muteAudio: !!opts.muteAudio,
    audioEffect: !!opts.audioEffect,
  };
  if (clip.out == null) clip.out = clip.in + clip.duration * clip.speed;
  return clip;
}

export class EditorState {
  constructor(project, settings) {
    this.project = project;
    this.settings = settings || {};
    this.selection = new Set();
    this.primaryClipId = null;
    this.playhead = 0;
    this.playing = false;
    this.loop = false;
    this.viewerMode = 'program';
    this.sourceMediaId = null;
    this.sourceIn = 0;
    this.sourceOut = null;
    this.zoom = 90;
    this.snap = true;
    this.tool = 'select';
    this.dirty = false;
    this.history = [];
    this.future = [];
    this.maxHistory = 80;
    this.quality = '540p';
    this.masterVolume = 1;
    this.clipboard = null;
    this.trackingCache = new Map();
    this.activeEffectDrag = null;
    this.lastSavedAt = 0;
    this._lastEmit = 0;
  }

  setProject(project) {
    this.project = project;
    this.selection.clear();
    this.primaryClipId = null;
    this.playhead = 0;
    this.history = [];
    this.future = [];
    this.dirty = false;
    this.trackingCache.clear();
    bus.emit('project:changed', { full: true });
    bus.emit('state', {});
  }

  get fps() { return this.project.fps || 30; }
  get width() { return this.project.width || 1920; }
  get height() { return this.project.height || 1080; }

  media(id) { return this.project.media.find((m) => m.id === id) || null; }
  track(id) { return this.project.tracks.find((t) => t.id === id) || null; }
  clip(id) {
    for (const t of this.project.tracks) {
      const c = t.clips.find((x) => x.id === id);
      if (c) return c;
    }
    return null;
  }
  clipTrack(id) {
    for (const t of this.project.tracks) if (t.clips.some((x) => x.id === id)) return t;
    return null;
  }
  clips() { return this.project.tracks.flatMap((t) => t.clips); }
  selectedClips() { return this.clips().filter((c) => this.selection.has(c.id)); }
  primaryClip() { return this.primaryClipId ? this.clip(this.primaryClipId) : null; }
  trackClips(trackId) { const t = this.track(trackId); return t ? t.clips : []; }

  /** Fim real do conteúdo (sem o mínimo visual de 10 s da timeline). */
  contentDuration() {
    let max = 0;
    for (const t of this.project.tracks) for (const c of t.clips) max = Math.max(max, c.start + c.duration);
    return max;
  }

  projectDuration() {
    return Math.max(10, this.contentDuration());
  }

  snapTargets(excludeIds = []) {
    const set = new Set([0, this.playhead]);
    for (const m of this.project.markers || []) set.add(m.t);
    for (const c of this.clips()) {
      if (excludeIds.includes(c.id)) continue;
      set.add(c.start);
      set.add(c.start + c.duration);
    }
    return [...set].sort((a, b) => a - b);
  }

  checkpoint(label = 'Edição') {
    this.history.push({
      label,
      project: clone(cleanProject(this.project)),
      selection: [...this.selection],
      primary: this.primaryClipId,
      playhead: this.playhead,
      at: Date.now(),
    });
    if (this.history.length > this.maxHistory) this.history.shift();
    this.future.length = 0;
    this.dirty = true;
    bus.emit('history', {});
  }

  undo() {
    if (!this.history.length) return false;
    const entry = this.history.pop();
    this.future.push({
      label: 'Refazer', project: clone(cleanProject(this.project)), selection: [...this.selection],
      primary: this.primaryClipId, playhead: this.playhead, at: Date.now(),
    });
    this._restore(entry);
    bus.emit('toast', { message: `Desfeito: ${entry.label}`, kind: 'info' });
    return true;
  }

  redo() {
    if (!this.future.length) return false;
    const entry = this.future.pop();
    this.history.push({
      label: entry.label, project: clone(cleanProject(this.project)), selection: [...this.selection],
      primary: this.primaryClipId, playhead: this.playhead, at: Date.now(),
    });
    this._restore(entry);
    return true;
  }

  _restore(entry) {
    const mediaMap = new Map(this.project.media.map((m) => [m.id, m]));
    this.project = clone(entry.project);
    this.project.media = this.project.media.map((m) => ({ ...(mediaMap.get(m.id) || {}), ...m }));
    this.selection = new Set(entry.selection || []);
    this.primaryClipId = entry.primary || null;
    this.playhead = entry.playhead || 0;
    this.dirty = true;
    bus.emit('project:changed', { full: true });
    bus.emit('history', {});
    bus.emit('state', {});
  }

  markChanged(evt = 'project:changed', detail = {}) {
    const locations = new Map();
    for (const track of this.project.tracks || []) {
      for (const clip of track.clips || []) locations.set(clip.id, { clip, track });
    }
    const invalidated = [];
    for (const { clip, track } of locations.values()) {
      if (!clip.transitionIn) continue;
      const outgoing = locations.get(clip.transitionIn.fromClipId);
      if (!outgoing || outgoing.track !== track || Math.abs(outgoing.clip.start + outgoing.clip.duration - clip.start) > 0.04) {
        invalidated.push(clip.transitionIn.id);
        clip.transitionIn = null;
      }
    }
    if (invalidated.includes(this.activeTransitionId)) this.activeTransitionId = null;
    this.dirty = true;
    bus.emit(evt, detail);
    if (invalidated.length) bus.emit('transitions:invalidated', { ids: invalidated });
    bus.emit('state', {});
    bus.emit('autosave:schedule', {});
  }

  select(id, { additive = false, range = false } = {}) {
    if (id == null) { this.selection.clear(); this.primaryClipId = null; }
    else if (additive) {
      if (this.selection.has(id)) { this.selection.delete(id); if (this.primaryClipId === id) this.primaryClipId = [...this.selection][0] || null; }
      else { this.selection.add(id); this.primaryClipId = id; }
    } else {
      this.selection = new Set([id]);
      this.primaryClipId = id;
    }
    bus.emit('selection', {});
    bus.emit('state', {});
  }

  selectMany(ids) {
    this.selection = new Set(ids);
    this.primaryClipId = ids[ids.length - 1] || null;
    bus.emit('selection', {});
    bus.emit('state', {});
  }

  addTrack(type, name) {
    this.checkpoint('Adicionar faixa');
    const height = type === 'audio' ? 56 : type === 'effect' ? 52 : type === 'lut' ? 48 : 64;
    const track = {
      id: uid('trk'), type, name: name || this._trackName(type), clips: [], height,
      muted: false, hidden: false, locked: false,
    };
    if (type === 'effect' || type === 'lut') {
      this.project.tracks.unshift(track);
    } else if (type === 'audio') {
      this.project.tracks.push(track);
    } else {
      const firstAudio = this.project.tracks.findIndex((t) => t.type === 'audio');
      const idx = firstAudio < 0 ? this.project.tracks.length : firstAudio;
      this.project.tracks.splice(idx, 0, track);
    }
    this.markChanged('tracks:changed');
    return track;
  }

  _trackName(type) {
    const prefix = type === 'video' ? 'V' : type === 'audio' ? 'A' : type === 'effect' ? 'FX' : type === 'lut' ? 'LUT' : 'T';
    let n = 1;
    const names = new Set(this.project.tracks.map((t) => t.name));
    while (names.has(prefix + n)) n++;
    return prefix + n;
  }

  removeTrack(id) {
    const t = this.track(id);
    if (!t) return false;
    if (t.clips.length) return false;
    this.checkpoint('Remover faixa');
    this.project.tracks = this.project.tracks.filter((x) => x.id !== id);
    this.markChanged('tracks:changed');
    return true;
  }

  updateTrack(id, patch) {
    const t = this.track(id);
    if (!t) return;
    Object.assign(t, patch);
    this.markChanged('tracks:changed');
  }

  addClip(trackId, clip, { checkpoint = true } = {}) {
    const t = this.track(trackId);
    if (!t) return null;
    if (checkpoint) this.checkpoint('Adicionar clipe');
    const c = newClip(clip);
    const start = Math.max(0, c.start);
    c.start = start;
    t.clips.push(c);
    t.clips.sort((a, b) => a.start - b.start);
    if (c.mediaId) bus.emit('catalog:ensure', { mediaId: c.mediaId });
    this.selection = new Set([c.id]);
    this.primaryClipId = c.id;
    this.markChanged('clips:changed', { added: c.id });
    return c;
  }

  /** Empurra todos os clipes que começam em `from` (ou depois) em todas as camadas. */
  pushAfter(amount, from = this.playhead, { checkpoint = true } = {}) {
    const d = Number(amount) || 0;
    if (!(d > 0)) return 0;
    if (checkpoint) this.checkpoint('Empurrar clipes');
    let moved = 0;
    for (const t of this.project.tracks) {
      for (const c of t.clips) {
        if (c.start >= from - 1e-6) { c.start += d; moved++; }
      }
    }
    this.markChanged('clips:changed');
    return moved;
  }

  /**
   * Abre espaço na timeline no ponto `at`: o que estiver atravessando o ponto
   * nas faixas visuais (vídeo/efeito/LUT/texto) é cortado ali, e tudo o que
   * começa dali em diante é empurrado para a direita.
   *
   * Faixas de áudio NÃO são cortadas: música e efeitos sonoros continuam como
   * estão; só se deslocam inteiros quando começam depois do ponto (picar o som
   * no meio deixava o clipe de áudio partido em dois).
   */
  insertSpaceAt(at, amount, { checkpoint = true } = {}) {
    const d = Number(amount) || 0;
    const t0 = Math.max(0, Number(at) || 0);
    if (!(d > 0)) return 0;
    if (checkpoint) this.checkpoint('Abrir espaço na timeline');
    for (const track of this.project.tracks) {
      if (track.type === 'audio') continue;
      const crossing = track.clips.filter((c) => c.start < t0 - 1e-6 && t0 < c.start + c.duration - 1e-6);
      for (const c of crossing) this.splitClip(c.id, t0, { checkpoint: false });
    }
    let moved = 0;
    for (const track of this.project.tracks) {
      for (const c of track.clips) {
        if (c.start >= t0 - 1e-6) { c.start = round(c.start + d, 4); moved++; }
      }
      track.clips.sort((a, b) => a.start - b.start);
    }
    this.markChanged('clips:changed');
    return moved;
  }

  /**
   * Reserva um espaço na timeline para um vídeo de IA ainda em geração.
   *
   * O vídeo gerado entra DEPOIS do clipe que forneceu o frame (não por cima
   * dele): `start` já é o fim desse clipe e o resto é empurrado com
   * insertSpaceAt, para o material que estava ali não ser perdido.
   */
  reserveAiClip({ start = this.playhead, duration = 5, prompt = '', jobId = null, trackId = null, source = null } = {}) {
    const d = Math.max(1, Number(duration) || 5);
    const s = Math.max(0, Number(start) || 0);
    this.checkpoint('Reservar vídeo IA');
    let track = trackId ? this.track(trackId) : null;
    if (!track || track.type !== 'video') track = this.project.tracks.find((t) => t.type === 'video') || this.project.tracks[0];
    if (!track) return null;
    this.insertSpaceAt(s, d, { checkpoint: false });
    const clip = newClip({
      type: 'ai', start: s, duration: d, in: 0, out: d, label: 'Gerando vídeo IA…',
      ai: { jobId, status: 'queued', progress: 0, prompt, duration: d, source: source || null },
    });
    track.clips.push(clip);
    track.clips.sort((a, b) => a.start - b.start);
    this.selection = new Set([clip.id]);
    this.primaryClipId = clip.id;
    this.markChanged('clips:changed', { added: clip.id });
    return clip;
  }

  updateAiClip(jobId, patch = {}) {
    for (const t of this.project.tracks) {
      for (const c of t.clips) {
        if (c.ai && c.ai.jobId === jobId) {
          c.ai = { ...c.ai, ...patch };
          this.markChanged('clips:changed');
          return c;
        }
      }
    }
    return null;
  }

  finishAiClip(jobId, media) {
    for (const t of this.project.tracks) {
      for (const c of t.clips) {
        if (c.ai && c.ai.jobId === jobId) {
          const oldDur = Math.max(0.04, Number(c.duration) || 0);
          const realDur = Math.max(0.04, Number(media.duration) || oldDur);
          c.type = 'video';
          c.mediaId = media.id;
          c.label = media.name || c.label;
          c.in = 0;
          c.out = realDur;
          c.duration = realDur;
          c.ai = { ...c.ai, status: 'done', progress: 100 };
          // O gerador quase nunca devolve exatamente a duração reservada
          // (57 quadros a 24 fps ≈ 2,4 s). Fecha o buraco empurrando/puxando
          // o que vinha depois, senão a timeline fica com um vão morto.
          const diff = realDur - oldDur;
          if (Math.abs(diff) > 0.02) {
            const from = c.start + oldDur;
            for (const tr of this.project.tracks) {
              for (const other of tr.clips) {
                if (other === c) continue;
                if (other.start >= from - 1e-6) other.start = Math.max(0, round(other.start + diff, 4));
              }
              tr.clips.sort((a, b) => a.start - b.start);
            }
          }
          this.markChanged('clips:changed', { added: c.id });
          bus.emit('catalog:ensure', { mediaId: media.id });
          return c;
        }
      }
    }
    return null;
  }

  removeClips(ids) {
    if (!ids.length) return;
    this.checkpoint('Excluir clipe(s)');
    const set = new Set(ids);
    for (const t of this.project.tracks) t.clips = t.clips.filter((c) => !set.has(c.id));
    for (const t of this.project.tracks) {
      for (const c of t.clips) {
        if (c.transitionIn && (set.has(c.transitionIn.fromClipId) || set.has(c.id))) c.transitionIn = null;
      }
    }
    for (const id of ids) this.selection.delete(id);
    if (this.primaryClipId && set.has(this.primaryClipId)) this.primaryClipId = null;
    this.markChanged('clips:changed');
  }

  updateClip(id, patch, { checkpoint = false, label = 'Editar clipe', silent = false } = {}) {
    const c = this.clip(id);
    if (!c) return null;
    if (checkpoint) this.checkpoint(label);
    Object.assign(c, patch);
    if (patch.transform) c.transform = { ...c.transform, ...patch.transform };
    if (!silent) this.markChanged('clips:changed', { id });
    return c;
  }

  setClipStart(id, start) {
    const c = this.clip(id);
    if (!c) return;
    c.start = Math.max(0, round(start, 4));
    const t = this.clipTrack(id);
    if (t) t.clips.sort((a, b) => a.start - b.start);
    this.markChanged('clips:changed', { id });
  }

  moveClip(id, trackId, start, { checkpoint = false } = {}) {
    const c = this.clip(id);
    if (!c) return;
    const oldTrack = this.clipTrack(id);
    const newTrack = this.track(trackId);
    if (!newTrack) return;
    const kind = c.type === 'audio' ? 'audio' : c.type === 'effect' ? 'effect' : c.type === 'lut' ? 'lut' : 'video';
    if (newTrack.locked || newTrack.type !== kind) return;
    if (checkpoint) this.checkpoint('Mover clipe');
    if (oldTrack && oldTrack.id !== newTrack.id) {
      oldTrack.clips = oldTrack.clips.filter((x) => x.id !== id);
      newTrack.clips.push(c);
    }
    c.start = Math.max(0, round(start, 4));
    newTrack.clips.sort((a, b) => a.start - b.start);
    this.markChanged('clips:changed', { id });
  }

  splitClip(id, at, { checkpoint = true } = {}) {
    const c = this.clip(id);
    if (!c) return null;
    if (at <= c.start + 0.02 || at >= c.start + c.duration - 0.02) return null;
    if (checkpoint) this.checkpoint('Dividir clipe');
    const t = this.clipTrack(id);
    const leftDur = at - c.start;
    const rightDur = c.duration - leftDur;
    const right = clone(c);
    right.id = uid('clip');
    right.start = at;
    right.duration = rightDur;
    right.in = c.in + leftDur * (c.speed || 1);
    right.out = c.out;
    right.effects = (right.effects || []).map((e) => ({ ...e, id: uid('fx') }));
    right.audioFx = (right.audioFx || []).map((e) => ({ ...e, id: uid('fx') }));
    if (c.fadeOut) right.fadeOut = c.fadeOut;
    c.duration = leftDur;
    c.out = c.in + leftDur * (c.speed || 1);
    if (c.fadeIn) c.fadeIn = Math.min(c.fadeIn, leftDur);
    t.clips.push(right);
    t.clips.sort((a, b) => a.start - b.start);
    this.selection = new Set([right.id]);
    this.primaryClipId = right.id;
    this.markChanged('clips:changed');
    return right;
  }

  duplicateClips(ids, offset = null) {
    if (!ids.length) return [];
    this.checkpoint('Duplicar clipe(s)');
    const created = [];
    for (const id of ids) {
      const c = this.clip(id);
      const t = this.clipTrack(id);
      if (!c || !t) continue;
      const copy = clone(c);
      copy.id = uid('clip');
      copy.start = c.start + (offset == null ? c.duration : offset);
      copy.effects = copy.effects.map((e) => ({ ...e, id: uid('fx') }));
      t.clips.push(copy);
      created.push(copy);
    }
    for (const t of this.project.tracks) t.clips.sort((a, b) => a.start - b.start);
    this.selection = new Set(created.map((c) => c.id));
    this.primaryClipId = created.length ? created[created.length - 1].id : null;
    this.markChanged('clips:changed');
    return created;
  }

  addMarker(t = this.playhead, label = '') {
    this.checkpoint('Adicionar marcador');
    this.project.markers = this.project.markers || [];
    this.project.markers.push({ id: uid('mk'), t, label });
    this.project.markers.sort((a, b) => a.t - b.t);
    this.markChanged('markers:changed');
  }

  removeMarker(id) {
    this.project.markers = (this.project.markers || []).filter((m) => m.id !== id);
    this.markChanged('markers:changed');
  }

  setMediaList(list) {
    this.project.media = list;
    bus.emit('media:changed', {});
  }

  upsertMedia(item) {
    const idx = this.project.media.findIndex((m) => m.id === item.id);
    if (idx >= 0) this.project.media[idx] = { ...this.project.media[idx], ...item };
    else this.project.media.push(item);
    bus.emit('media:changed', { item });
  }

  removeMedia(id) {
    this.project.media = this.project.media.filter((m) => m.id !== id);
    bus.emit('media:changed', {});
  }

  mediaUsed(id) {
    return this.clips().some((c) => c.mediaId === id);
  }

  mediaById(id) { return this.media(id); }

  /** Intervalo marcado de uma mídia (persistido no projeto). */
  rangeFor(mediaId) {
    const m = this.media(mediaId);
    if (!m) return null;
    const dur = Math.max(0.1, Number(m.duration) || (m.kind === 'image' || m.kind === 'gif' ? 5 : 0.1));
    const saved = (this.project.mediaRanges || {})[mediaId];
    const isSource = this.sourceMediaId === mediaId;
    const rawIn = saved ? Number(saved.in) : (isSource ? Number(this.sourceIn) : 0);
    const rawOut = saved ? Number(saved.out) : (isSource && this.sourceOut != null ? Number(this.sourceOut) : dur);
    const inS = clamp(Number.isFinite(rawIn) ? rawIn : 0, 0, Math.max(0, dur - 0.05));
    const outS = clamp(Number.isFinite(rawOut) ? rawOut : dur, inS + 0.05, dur);
    if (!(outS > inS + 0.05)) return null;
    // Intervalo integral = mídia toda: não precisa recortar.
    if (inS <= 0.001 && outS >= dur - 0.001) return null;
    return { in: inS, out: outS, duration: Math.max(0.04, outS - inS) };
  }

  setMediaRange(mediaId, inS, outS) {
    const m = this.media(mediaId);
    if (!m) return null;
    const dur = Math.max(0.1, Number(m.duration) || (m.kind === 'image' || m.kind === 'gif' ? 5 : 0.1));
    const a = clamp(Number(inS) || 0, 0, Math.max(0, dur - 0.05));
    const b = clamp(outS == null ? dur : Number(outS), a + 0.05, dur);
    this.project.mediaRanges = this.project.mediaRanges || {};
    this.project.mediaRanges[m.id] = { in: a, out: b };
    if (this.sourceMediaId === m.id) { this.sourceIn = a; this.sourceOut = b; }
    this.dirty = true;
    bus.emit('ranges:changed', { id: m.id });
    bus.emit('autosave:schedule', {});
    return { in: a, out: b, duration: b - a };
  }

  clearMediaRange(mediaId) {
    if (this.project.mediaRanges) delete this.project.mediaRanges[mediaId];
    if (this.sourceMediaId === mediaId) {
      this.sourceIn = 0;
      this.sourceOut = this.media(mediaId) ? (Number(this.media(mediaId).duration) || 5) : null;
    }
    this.dirty = true;
    bus.emit('ranges:changed', { id: mediaId });
    bus.emit('autosave:schedule', {});
  }

  sourceRange() {
    const m = this.media(this.sourceMediaId);
    if (!m) return { in: 0, out: 0, duration: 0 };
    const r = this.rangeFor(m.id);
    if (r) return r;
    const dur = Math.max(0.1, Number(m.duration) || (m.kind === 'image' || m.kind === 'gif' ? 5 : 10));
    const inS = clamp(Number(this.sourceIn) || 0, 0, Math.max(0, dur - 0.05));
    const outS = this.sourceOut == null ? dur : clamp(Number(this.sourceOut) || dur, inS + 0.05, dur);
    return { in: inS, out: outS, duration: Math.max(0.04, outS - inS) };
  }

  serialize() { return cleanProject(this.project); }

  effectDefaults(effectId) {
    return (this.settings.effectDefaults || {})[effectId] || null;
  }
}
