const MAX_CACHE_W = 1280;
import { transitionAtTime } from './transitions.js';

export class MediaPool {
  constructor(state) {
    this.state = state;
    this.elements = new Map();
    this.onError = () => {};
    this.onReady = () => {};
    this.offline = false;
  }

  /** Render offline: sempre redesenha o quadro do vídeo (sem cache de 90ms). */
  setOffline(v) { this.offline = !!v; }

  mediaForClip(clip) {
    if (!clip || !clip.mediaId) return null;
    return this.state.media(clip.mediaId);
  }

  urlFor(media, preferProxy = true) {
    if (!media) return '';
    if (media.kind === 'video' && preferProxy && media.proxyReady && media.proxyUrl) return media.proxyUrl;
    return media.src || media.proxyUrl || '';
  }

  ensure(clip) {
    const media = this.mediaForClip(clip);
    if (!media) return null;
    const existing = this.elements.get(clip.id);
    if (existing && existing.mediaId === media.id) return existing;
    if (existing) this.release(clip.id);
    if (media.kind === 'image' || media.kind === 'gif') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.draggable = false;
      img.src = this.urlFor(media, false);
      const rec = { el: img, mediaId: media.id, kind: media.kind, ready: false, clip };
      const notify = () => {
        rec.ready = true;
        try { this.onReady(clip, rec); } catch (e) { /* noop */ }
      };
      img.onload = notify;
      img.onerror = () => { rec.error = true; this.onError(media); };
      this.elements.set(clip.id, rec);
      return rec;
    }
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.playsInline = true;
    v.preload = 'auto';
    v.muted = true;
    v.src = this.urlFor(media, true);
    v.load();
    const rec = { el: v, mediaId: media.id, kind: 'video', ready: false, seeking: false, seekingTo: -1, lastSnapshot: 0, cache: null, clip };
    const notify = () => {
      rec.ready = true;
      try { this.onReady(clip, rec); } catch (e) { /* noop */ }
    };
    v.addEventListener('loadeddata', notify);
    v.addEventListener('loadedmetadata', notify);
    v.addEventListener('seeked', () => {
      rec.seeking = false;
      rec.seekingTo = -1;
      try { this.onReady(clip, rec); } catch (e) { /* noop */ }
    });
    v.addEventListener('error', () => { rec.error = true; this.onError(media); });
    this.elements.set(clip.id, rec);
    return rec;
  }

  release(clipId) {
    const rec = this.elements.get(clipId);
    if (!rec) return;
    try {
      if (rec.kind === 'video') { rec.el.pause(); rec.el.removeAttribute('src'); rec.el.load(); }
      else rec.el.src = '';
    } catch (e) { /* noop */ }
    rec.cache = null;
    this.elements.delete(clipId);
  }

  releaseMedia(mediaId) {
    for (const [clipId, rec] of [...this.elements]) if (rec.mediaId === mediaId) this.release(clipId);
  }

  /** Tempo da mídia que deve estar visível no instante `time` do clipe. */
  targetTime(clip, time, extend = false) {
    const speed = Math.max(0.01, Number(clip.speed) || 1);
    const local = extend ? time - clip.start : Math.max(0, Math.min(clip.duration, time - clip.start));
    const t = clip.reverse
      ? (Number(clip.in) || 0) + (clip.duration - local) * speed
      : (Number(clip.in) || 0) + local * speed;
    const max = Number((this.mediaForClip(clip) || {}).duration) || 1e9;
    return Math.max(0, Math.min(max - 0.01, t));
  }

  /** Faz o seek só quando necessário e não cancela seeks em andamento. */
  seekTo(rec, target, tolerance = 0.04) {
    const el = rec.el;
    if (!el || rec.kind !== 'video') return;
    if (rec.seeking) {
      // Já existe um seek em andamento para perto do alvo: não cancela.
      if (Math.abs(rec.seekingTo - target) < 0.09) return;
    }
    if (Math.abs(el.currentTime - target) <= tolerance) return;
    rec.seeking = true;
    rec.seekingTo = target;
    try { el.currentTime = target; } catch (e) { rec.seeking = false; rec.seekingTo = -1; }
  }

  sync(time, playing) {
    const active = new Set();
    for (const track of this.state.project.tracks) {
      if (track.hidden) continue;
      const isVisual = track.type === 'video';
      const isAudioTrack = track.type === 'audio';
      if (!isVisual && !isAudioTrack) continue;
      const pair = isVisual ? transitionAtTime(track, time) : null;
      const transitionClipIds = pair ? new Set([pair.outgoing.id, pair.incoming.id]) : null;
      for (const clip of track.clips) {
        if (clip.type === 'text' || clip.type === 'effect' || clip.type === 'lut') continue;
        if (!clip.mediaId) continue;
        const end = clip.start + clip.duration;
        const inTransition = !!(transitionClipIds && transitionClipIds.has(clip.id));
        if (!inTransition && (time < clip.start - 0.05 || time >= end + 0.05)) continue;
        const media = this.state.media(clip.mediaId);
        if (isAudioTrack && (!media || media.kind !== 'audio')) {
          if (!(media && media.kind === 'video')) continue;
        }
        active.add(clip.id);
        const rec = this.ensure(clip);
        if (!rec || rec.kind !== 'video') continue;
        const el = rec.el;
        const target = this.targetTime(clip, time, inTransition);
        // Vídeo invertido precisa de seek contínuo (não há taxa negativa no
        // elemento de vídeo); nesse caso nunca damos play.
        if (clip.reverse) {
          if (!el.paused) el.pause();
          this.seekTo(rec, target, 0.02);
          continue;
        }
        if (playing) {
          if (el.paused && el.readyState >= 2) { el.play().catch(() => {}); }
          if (Math.abs(el.currentTime - target) > 0.22) this.seekTo(rec, target, 0.2);
        } else {
          if (!el.paused) el.pause();
          this.seekTo(rec, target, 0.035);
        }
      }
    }
    for (const [clipId, rec] of [...this.elements]) {
      if (!active.has(clipId) && rec.kind === 'video' && !rec.el.paused) rec.el.pause();
    }
    return active;
  }

  /**
   * Guarda o último quadro válido de cada clipe. Sem isso, durante um seek
   * (readyState < 2) o compositor recebia `null` e pintava a tela de preto.
   */
  snapshot(clip, rec) {
    const el = rec.el;
    const vw = rec.kind === 'video' ? el.videoWidth : el.naturalWidth;
    const vh = rec.kind === 'video' ? el.videoHeight : el.naturalHeight;
    if (!vw || !vh) return null;
    const now = performance.now();
    if (!this.offline && rec.cache && now - rec.lastSnapshot < 90) {
      return { source: rec.cache, width: rec.cache.width, height: rec.cache.height };
    }
    const scale = Math.min(1, MAX_CACHE_W / vw);
    const w = Math.max(2, Math.round(vw * scale));
    const h = Math.max(2, Math.round(vh * scale));
    if (!rec.cache) {
      rec.cache = document.createElement('canvas');
      rec.cache.width = w;
      rec.cache.height = h;
      rec.cacheCtx = rec.cache.getContext('2d');
    }
    if (rec.cache.width !== w || rec.cache.height !== h) { rec.cache.width = w; rec.cache.height = h; }
    try {
      rec.cacheCtx.drawImage(el, 0, 0, w, h);
      rec.lastSnapshot = now;
    } catch (e) { /* quadro ainda não disponível */ }
    return { source: rec.cache, width: rec.cache.width, height: rec.cache.height };
  }

  getFrame(clip) {
    const rec = this.ensure(clip);
    if (!rec) return null;
    if (rec.kind === 'video') {
      if (rec.el.readyState >= 2 && rec.el.videoWidth) {
        return this.snapshot(clip, rec);
      }
      // Em seek/abertura: usa o último quadro conhecido em vez de preto.
      if (rec.cache) return { source: rec.cache, width: rec.cache.width, height: rec.cache.height };
      return null;
    }
    if (!rec.ready || !rec.el.naturalWidth) return null;
    return this.snapshot(clip, rec);
  }

  /**
   * Offline: faz seek em todos os clipes ativos e ESPERA o quadro decodificado.
   * É o que permite renderizar mais rápido que tempo real: nada depende de
   * reprodução, só de cada quadro ficar pronto.
   */
  async syncAsync(time, timeoutMs = 8000) {
    this.sync(time, false);
    const waits = [];
    const transitionClipIds = new Set();
    for (const track of this.state.project.tracks) {
      const pair = track.type === 'video' && !track.hidden ? transitionAtTime(track, time) : null;
      if (pair) {
        transitionClipIds.add(pair.outgoing.id);
        transitionClipIds.add(pair.incoming.id);
      }
    }
    for (const rec of this.elements.values()) {
      if (!rec || rec.kind !== 'video' || !rec.clip) continue;
      const clip = rec.clip;
      const end = clip.start + clip.duration;
      const inTransition = transitionClipIds.has(clip.id);
      if (!inTransition && (time < clip.start - 0.05 || time >= end + 0.05)) continue;
      const target = this.targetTime(clip, time, inTransition);
      const el = rec.el;
      if (!el) continue;
      if (el.readyState >= 2 && Math.abs(el.currentTime - target) <= 0.015) continue;
      waits.push(new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          el.removeEventListener('seeked', finish);
          el.removeEventListener('loadeddata', finish);
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(finish, timeoutMs);
        el.addEventListener('seeked', finish);
        el.addEventListener('loadeddata', finish);
        try {
          rec.seeking = true;
          rec.seekingTo = target;
          el.currentTime = target;
        } catch (e) { finish(); }
      }));
    }
    if (waits.length) await Promise.all(waits);
    // Um tick para o novo quadro ser desenhável no canvas.
    await new Promise((r) => setTimeout(r, 0));
    return true;
  }

  clear() {
    for (const id of [...this.elements.keys()]) this.release(id);
  }
}
