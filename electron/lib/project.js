'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getPaths, ensureDir } = require('./paths');
const ff = require('./ffmpeg');
const { Store } = require('./settings');

const uid = (p = 'id') => `${p}_${crypto.randomBytes(6).toString('hex')}`;
const safeName = (n) => String(n || 'midia').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'midia';

function newTrack(type, name, extra = {}) {
  return {
    id: uid('trk'), type, name, clips: [], height: type === 'audio' ? 56 : 64,
    muted: false, hidden: false, locked: false, ...extra,
  };
}

function createProject(name = 'Sem título') {
  return {
    version: 1,
    id: uid('prj'),
    name,
    fps: 30,
    width: 1920,
    height: 1080,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    media: [],
    tracks: [
      newTrack('effect', 'Efeitos', { height: 52 }),
      newTrack('video', 'V2', { height: 64 }),
      newTrack('video', 'V1', { height: 64 }),
      newTrack('audio', 'A1'),
      newTrack('audio', 'A2'),
    ],
    markers: [],
    mediaRanges: {},
    settings: { snap: true, masterVolume: 1 },
  };
}

function normalizeClip(c) {
  const out = {
    id: c.id || uid('clip'),
    type: c.type || 'video',
    mediaId: c.mediaId || null,
    start: Math.max(0, Number(c.start) || 0),
    duration: Math.max(0.04, Number(c.duration) || 1),
    in: Math.max(0, Number(c.in) || 0),
    out: c.out != null ? Number(c.out) : null,
    speed: Number(c.speed) || 1,
    volume: c.volume != null ? Number(c.volume) : 1,
    opacity: c.opacity != null ? Number(c.opacity) : 1,
    blend: c.blend || 'normal',
    enabled: c.enabled !== false,
    locked: !!c.locked,
    label: c.label || '',
    color: c.color && typeof c.color === 'object'
      ? { brightness: 0, contrast: 0, saturation: 0, hue: 0, ...c.color }
      : { brightness: 0, contrast: 0, saturation: 0, hue: 0 },
    transform: { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false, ...(c.transform || {}) },
    eq: { low: 0, mid: 0, high: 0, ...(c.eq || {}) },
    keyframes: c.keyframes && typeof c.keyframes === 'object' ? { ...c.keyframes } : {},
    volumePoints: Array.isArray(c.volumePoints) ? c.volumePoints.map((p) => ({ t: Number(p.t) || 0, v: Number(p.v) || 0 })) : null,
    reverse: !!c.reverse,
    effects: Array.isArray(c.effects) ? c.effects.map(normalizeEffectRef) : [],
    audioFx: Array.isArray(c.audioFx) ? c.audioFx.map(normalizeEffectRef) : [],
    text: c.text || null,
    detector: c.detector || null,
    effectId: c.effectId || null,
    lutId: c.lutId || null,
    params: c.params && typeof c.params === 'object' ? { ...c.params } : {},
    mods: c.mods && typeof c.mods === 'object' ? { ...c.mods } : {},
    tracking: c.tracking || null,
    autoSubject: c.autoSubject || null,
    faceDisabled: Array.isArray(c.faceDisabled) ? c.faceDisabled.slice() : null,
    detectOffset: c.detectOffset || null,
    segmentation: c.segmentation || null,
    attach: c.attach || null,
    transitionIn: c.transitionIn && typeof c.transitionIn === 'object'
      ? {
        id: c.transitionIn.id || uid('transition'),
        effectId: String(c.transitionIn.effectId || ''),
        fromClipId: String(c.transitionIn.fromClipId || ''),
        duration: Math.max(0.08, Number(c.transitionIn.duration) || 1.2),
        params: c.transitionIn.params && typeof c.transitionIn.params === 'object' ? { ...c.transitionIn.params } : {},
        keyframes: c.transitionIn.keyframes && typeof c.transitionIn.keyframes === 'object' ? { ...c.transitionIn.keyframes } : {},
        manualProgress: !!c.transitionIn.manualProgress,
      }
      : null,
    ai: c.ai && typeof c.ai === 'object' ? { ...c.ai } : null,
    fadeIn: Math.max(0, Number(c.fadeIn) || 0),
    fadeOut: Math.max(0, Number(c.fadeOut) || 0),
    muteAudio: !!c.muteAudio,
    audioEffect: !!c.audioEffect,
    meta: c.meta || {},
  };
  if (c.out != null) out.out = Number(c.out);
  else out.out = out.in + out.duration * out.speed;
  return out;
}

function normalizeEffectRef(e) {
  return {
    id: e.id || uid('fx'),
    effectId: e.effectId || '',
    params: e.params && typeof e.params === 'object' ? { ...e.params } : {},
    mods: e.mods && typeof e.mods === 'object' ? { ...e.mods } : {},
    enabled: e.enabled !== false,
    tracking: e.tracking || null,
    keyframes: e.keyframes && typeof e.keyframes === 'object' ? { ...e.keyframes } : {},
    faceDisabled: Array.isArray(e.faceDisabled) ? e.faceDisabled.slice() : null,
    detectOffset: e.detectOffset || null,
  };
}

function normalizeProject(p, dir) {
  const base = createProject(p && p.name ? p.name : 'Sem título');
  const out = { ...base, ...(p || {}) };
  out.version = 1;
  out.fps = Number(out.fps) || 30;
  out.width = Number(out.width) || 1920;
  out.height = Number(out.height) || 1080;
  out.media = Array.isArray(out.media) ? out.media : [];
  out.tracks = Array.isArray(out.tracks) && out.tracks.length ? out.tracks : base.tracks;
  out.tracks = out.tracks.map((t) => ({
    ...newTrack(t.type || 'video', t.name || 'Faixa'),
    ...t,
    id: t.id || uid('trk'),
    clips: (Array.isArray(t.clips) ? t.clips : []).map(normalizeClip),
  }));
  out.markers = Array.isArray(out.markers) ? out.markers : [];
  out.mediaRanges = out.mediaRanges && typeof out.mediaRanges === 'object' && !Array.isArray(out.mediaRanges) ? out.mediaRanges : {};
  out.media = out.media.map((m) => ({ ...m, id: m.id || uid('med'), muted: !!m.muted }));
  return out;
}

class ProjectManager {
  constructor(server, store) {
    this.server = server;
    this.store = store;
    this.current = null;
    this.dir = '';
    this.file = '';
    this.dirty = false;
    this.proxyQueue = [];
    this.proxyRunning = false;
    this.onEvent = () => {};
    this._saveTimer = null;
    const p = getPaths();
    this.server.addRoot(p.projectsDir);
    this.server.addRoot(p.workspaceDir);
  }

  emit(type, data) {
    try { this.onEvent(type, data); } catch (e) { console.error('[project] event', e); }
  }

  absPath(rel) {
    if (!rel) return '';
    if (path.isAbsolute(rel)) return rel;
    return path.join(this.dir, rel);
  }

  relPath(abs) {
    try { return path.relative(this.dir, abs); } catch (e) { return abs; }
  }

  /* Cache genérico de catálogos automáticos (rostos MediaPipe) por projeto. */
  autoCachePath(name) {
    const dir = path.join(this.dir, 'cache', 'auto');
    ensureDir(dir);
    return path.join(dir, `${safeName(name)}.json`);
  }

  readAutoCache(name) {
    try {
      const file = this.autoCachePath(name);
      if (!fs.existsSync(file)) return null;
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) { return null; }
  }

  writeAutoCache(name, data) {
    try {
      const file = this.autoCachePath(name);
      fs.writeFileSync(file, JSON.stringify(data), 'utf8');
      return true;
    } catch (e) { return false; }
  }

  decorate(m) {
    const abs = this.absPath(m.file);
    const thumb = this.absPath(m.thumbRel);
    const proxy = this.absPath(m.proxyRel);
    const audio = this.absPath(m.audioRel);
    const peaks = this.absPath(m.peaksRel);
    return {
      ...m,
      path: abs,
      src: this.server.url(abs),
      thumbUrl: thumb && fs.existsSync(thumb) ? this.server.url(thumb) : this.server.url(abs),
      proxyUrl: proxy && fs.existsSync(proxy) ? this.server.url(proxy) : this.server.url(abs),
      audioUrl: audio && fs.existsSync(audio) ? this.server.url(audio) : (m.hasAudio ? this.server.url(abs) : ''),
      peaksUrl: peaks && fs.existsSync(peaks) ? this.server.url(peaks) : '',
      proxyReady: !!(proxy && fs.existsSync(proxy)),
    };
  }

  decorateProject() {
    if (!this.current) return null;
    return {
      ...this.current,
      media: this.current.media.map((m) => this.decorate(m)),
      dir: this.dir,
      file: this.file,
      dirty: this.dirty,
    };
  }

  async newProject(name = 'Sem título', dir) {
    const p = getPaths();
    const baseDir = dir || path.join(p.projectsDir, safeName(name));
    let target = baseDir;
    let i = 2;
    while (fs.existsSync(path.join(target, 'project.vcut')) && !dir) {
      target = `${baseDir} ${i++}`;
    }
    ensureDir(target);
    ensureDir(path.join(target, 'media'));
    ensureDir(path.join(target, 'cache'));
    this.dir = target;
    this.file = path.join(target, 'project.vcut');
    this.current = createProject(name);
    this.server.addRoot(target);
    this.dirty = false;
    await this.save();
    return this.decorateProject();
  }

  async open(file) {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    this.dir = path.dirname(file);
    this.file = file;
    this.server.addRoot(this.dir);
    this.current = normalizeProject(parsed, this.dir);
    this.dirty = false;
    this.store.set('lastProject', file);
    const recents = (this.store.get('recentProjects') || []).filter((r) => r.file !== file);
    recents.unshift({ file, name: this.current.name, at: Date.now() });
    this.store.set('recentProjects', recents.slice(0, 12));
    return this.decorateProject();
  }

  async openOrCreateLast() {
    const last = this.store.get('lastProject');
    if (last && fs.existsSync(last)) {
      try { return await this.open(last); } catch (e) { console.error('[project] open last failed', e); }
    }
    const p = getPaths();
    const dir = path.join(p.workspaceDir, 'Untitled');
    if (fs.existsSync(path.join(dir, 'project.vcut'))) {
      try { return await this.open(path.join(dir, 'project.vcut')); } catch (e) { /* fall through */ }
    }
    return this.newProject('Sem título', dir);
  }

  async save(data) {
    if (!this.current) return null;
    if (data && data.tracks) {
      this.current = normalizeProject({ ...this.current, ...data }, this.dir);
    }
    this.current.updatedAt = Date.now();
    const persist = JSON.parse(JSON.stringify(this.current));
    persist.media = persist.media.map((m) => {
      const { path: _p, src: _s, thumbUrl: _t, proxyUrl: _pr, audioUrl: _a, peaksUrl: _pk, proxyReady: _r, ...rest } = m;
      return rest;
    });
    ensureDir(path.dirname(this.file));
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(persist, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
    this.dirty = false;
    this.store.set('lastProject', this.file);
    return this.decorateProject();
  }

  markDirty() {
    this.dirty = true;
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      if (this.current) this.save().catch((e) => console.error('[project] autosave', e));
    }, 4000);
  }

  async saveAs(file) {
    const dir = path.dirname(file);
    if (path.resolve(dir) !== path.resolve(this.dir)) {
      ensureDir(dir);
      ensureDir(path.join(dir, 'media'));
      ensureDir(path.join(dir, 'cache'));
      const oldDir = this.dir;
      for (const m of this.current.media) {
        const abs = path.isAbsolute(m.file) ? m.file : path.join(oldDir, m.file);
        if (fs.existsSync(abs)) {
          const dest = path.join(dir, 'media', path.basename(abs));
          if (path.resolve(abs) !== path.resolve(dest)) fs.copyFileSync(abs, dest);
          m.file = path.relative(dir, dest);
        }
        for (const key of ['thumbRel', 'proxyRel', 'audioRel', 'peaksRel']) {
          if (m[key]) {
            const a = path.isAbsolute(m[key]) ? m[key] : path.join(oldDir, m[key]);
            if (fs.existsSync(a)) {
              const sub = key === 'thumbRel' ? 'cache/thumbs' : key === 'proxyRel' ? 'cache/proxy' : key === 'audioRel' ? 'cache/audio' : 'cache/peaks';
              ensureDir(path.join(dir, sub));
              const dest = path.join(dir, sub, path.basename(a));
              if (path.resolve(a) !== path.resolve(dest)) fs.copyFileSync(a, dest);
              m[key] = path.relative(dir, dest);
            }
          }
        }
      }
      this.dir = dir;
      this.file = file;
      this.server.addRoot(dir);
    }
    return this.save();
  }

  findMedia(id) { return this.current.media.find((m) => m.id === id); }

  async importFiles(files, meta = {}) {
    const items = [];
    for (const file of files) {
      try {
        const item = await this.importOne(file, meta);
        if (item) items.push(item);
      } catch (e) {
        console.error('[import] failed', file, e);
        this.emit('import:error', { file, message: e.message });
      }
    }
    if (items.length) {
      await this.save();
      this.emit('media:added', items.map((i) => this.decorate(i)));
    }
    return items.map((i) => this.decorate(i));
  }

  async importOne(sourceFile, meta = {}) {
    const stat = fs.statSync(sourceFile);
    if (!stat.isFile()) return null;
    const base = safeName(path.parse(sourceFile).name);
    const ext = path.extname(sourceFile).toLowerCase();
    let name = base + ext;
    let dest = path.join(this.dir, 'media', name);
    let n = 2;
    while (fs.existsSync(dest)) {
      name = `${base} (${n++})${ext}`;
      dest = path.join(this.dir, 'media', name);
    }
    ensureDir(path.dirname(dest));
    fs.copyFileSync(sourceFile, dest);
    return this.registerMedia(dest, name, meta);
  }

  async importBuffer(buffer, filename, meta = {}) {
    const base = safeName(path.parse(filename).name);
    const ext = path.extname(filename).toLowerCase() || '.bin';
    let name = base + ext;
    let dest = path.join(this.dir, 'media', name);
    let n = 2;
    while (fs.existsSync(dest)) { name = `${base} (${n++})${ext}`; dest = path.join(this.dir, 'media', name); }
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, buffer);
    return this.registerMedia(dest, name, meta);
  }

  async registerMedia(abs, name, meta = {}) {
    const info = await ff.probe(abs);
    const id = uid('med');
    let kind = info.kind;
    const ext = path.extname(abs).toLowerCase();
    if (['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.svg', '.gif'].includes(ext)) kind = ext === '.gif' ? 'gif' : 'image';
    if (!info.duration && (kind === 'image' || kind === 'gif')) info.duration = 5;
    if (kind === 'gif' && !info.duration) info.duration = 5;
    const item = {
      id, name, kind,
      file: this.relPath(abs),
      ext,
      size: info.size,
      duration: info.duration,
      width: info.width,
      height: info.height,
      rotation: info.rotation || 0,
      fps: info.fps || 30,
      hasAudio: info.hasAudio,
      muted: false,
      videoCodec: info.videoCodec,
      audioCodec: info.audioCodec,
      importedAt: Date.now(),
      source: meta.source || null,
      tags: meta.tags || [],
      thumbRel: '', proxyRel: '', audioRel: '', peaksRel: '',
      status: { thumb: 'pending', proxy: 'pending', audio: 'pending', peaks: 'pending' },
    };
    this.current.media.push(item);
    this.emit('media:added', [this.decorate(item)]);
    this.prepareMedia(item).catch((e) => console.error('[media] prepare', e));
    return item;
  }

  async prepareMedia(item) {
    const abs = this.absPath(item.file);
    const cache = path.join(this.dir, 'cache');
    ensureDir(path.join(cache, 'thumbs'));
    ensureDir(path.join(cache, 'proxy'));
    ensureDir(path.join(cache, 'audio'));
    ensureDir(path.join(cache, 'peaks'));
    try {
      if (item.kind === 'video' || item.kind === 'gif') {
        const thumb = path.join(cache, 'thumbs', `${item.id}.jpg`);
        const ss = item.kind === 'video' ? Math.min(Math.max(0, item.duration * 0.1), 8) : 0;
        try { await ff.thumbnail(abs, thumb, { ss, width: 480 }); item.thumbRel = this.relPath(thumb); item.status.thumb = 'ready'; } catch (e) { item.status.thumb = 'error'; }
      } else if (item.kind === 'image') {
        item.status.thumb = 'ready';
      } else if (item.kind === 'audio') {
        const wave = path.join(cache, 'thumbs', `${item.id}.png`);
        try { await ff.waveImage(abs, wave, { width: 480, height: 120 }); item.thumbRel = this.relPath(wave); item.status.thumb = 'ready'; } catch (e) { item.status.thumb = 'error'; }
      }
      if (item.kind === 'video') {
        try {
          const proxy = path.join(cache, 'proxy', `${item.id}.mp4`);
          // Vídeos 4K/8K ganham um proxy ainda menor para a edição não travar.
          const proxyH = Number(item.height) > 1440 ? 360 : 540;
          await ff.proxy(abs, proxy, { height: proxyH });
          item.proxyRel = this.relPath(proxy);
          item.status.proxy = 'ready';
        } catch (e) { item.status.proxy = 'error'; }
        if (item.hasAudio) {
          try {
            const aud = path.join(cache, 'audio', `${item.id}.m4a`);
            await ff.extractAudio(abs, aud);
            item.audioRel = this.relPath(aud);
            item.status.audio = 'ready';
          } catch (e) { item.status.audio = 'error'; }
        } else item.status.audio = 'skipped';
        if (item.hasAudio) {
          try {
            const pk = path.join(cache, 'peaks', `${item.id}.json`);
            const data = await ff.peaks(this.absPath(item.audioRel) || abs);
            fs.writeFileSync(pk, JSON.stringify(data));
            item.peaksRel = this.relPath(pk);
            item.status.peaks = 'ready';
          } catch (e) { item.status.peaks = 'error'; }
        }
      } else if (item.kind === 'audio') {
        try {
          const pk = path.join(cache, 'peaks', `${item.id}.json`);
          const data = await ff.peaks(abs);
          fs.writeFileSync(pk, JSON.stringify(data));
          item.peaksRel = this.relPath(pk);
          item.status.peaks = 'ready';
        } catch (e) { item.status.peaks = 'error'; }
        item.status.proxy = 'skipped';
        item.status.audio = 'skipped';
      } else {
        item.status.proxy = 'skipped';
        item.status.audio = 'skipped';
        item.status.peaks = 'skipped';
      }
    } finally {
      this.emit('media:updated', this.decorate(item));
      this.markDirty();
    }
  }

  async deleteMedia(id) {
    const idx = this.current.media.findIndex((m) => m.id === id);
    if (idx < 0) return false;
    const m = this.current.media[idx];
    const files = [m.file, m.thumbRel, m.proxyRel, m.audioRel, m.peaksRel].filter(Boolean).map((r) => this.absPath(r));
    for (const f of files) { try { fs.unlinkSync(f); } catch (e) { /* noop */ } }
    this.current.media.splice(idx, 1);
    this.markDirty();
    this.emit('media:removed', { id });
    return true;
  }

  async cleanupCache() {
    const cache = path.join(this.dir, 'cache');
    for (const sub of ['proxy', 'thumbs', 'audio', 'peaks']) {
      const d = path.join(cache, sub);
      if (!fs.existsSync(d)) continue;
      for (const f of fs.readdirSync(d)) {
        const used = this.current.media.some((m) => [m.thumbRel, m.proxyRel, m.audioRel, m.peaksRel].filter(Boolean).some((r) => r.includes(f)));
        if (!used) { try { fs.unlinkSync(path.join(d, f)); } catch (e) { /* noop */ } }
      }
    }
  }
}

module.exports = { ProjectManager, createProject, normalizeProject, normalizeClip, uid, safeName, newTrack };
