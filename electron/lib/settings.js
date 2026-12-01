'use strict';
const fs = require('fs');
const path = require('path');
const { getPaths } = require('./paths');

const DEFAULTS = {
  version: 1,
  theme: 'dark',
  language: 'pt-BR',
  api: {
    pexels: '8joeso7RFWh3vcp0JGZRrjIGKPzmVE0pva6Oy27dHc9YjhsiU7pLMO9B',
    freesoundClientId: '5lr2NsaiLZEP4rSZNMzz',
    freesoundKey: 'tc0y70dmNljLi6uzbbmPgjSTwVavuS31tVOA1Qfy',
    giphy: 'fajR441OcVqUbrHc1Wr4pcOBdezcIjCi',
  },
  preview: {
    quality: '540p',
    fps: 30,
    autoQuality: true,
    playbackQuality: '480p',
    proxies: true,
  },
  export: {
    encoder: 'auto',
    crf: 18,
    preset: 'medium',
    audioBitrate: 192,
    lastDir: '',
  },
  audio: { masterVolume: 1 },
  autosave: { enabled: true, seconds: 60 },
  effectDefaults: {},
  // Áudio personalizado por efeito: { [effectId]: { mediaId, in, out, volume, offset } }
  effectSounds: {},
  recentProjects: [],
  lastProject: '',
  giphy: { prefetched: false, lastFetch: 0, queryCache: {} },
  ui: { leftTab: 'media', rightTab: 'props', timelineZoom: 80, snap: true },
};

function deepMerge(base, extra) {
  if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (extra && typeof extra === 'object') {
      for (const k of Object.keys(extra)) out[k] = deepMerge(base[k], extra[k]);
    }
    return out;
  }
  return extra === undefined ? base : extra;
}

class Store {
  constructor() {
    this.file = getPaths().settingsFile;
    this.data = this.load();
    this._timer = null;
  }
  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      return deepMerge(DEFAULTS, JSON.parse(raw));
    } catch (e) {
      return JSON.parse(JSON.stringify(DEFAULTS));
    }
  }
  get(key) {
    if (!key) return this.data;
    return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), this.data);
  }
  set(key, value) {
    if (key === null || key === undefined) this.data = deepMerge(this.data, value);
    else {
      const parts = key.split('.');
      let o = this.data;
      for (let i = 0; i < parts.length - 1; i++) {
        if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {};
        o = o[parts[i]];
      }
      o[parts[parts.length - 1]] = value;
    }
    this.saveDebounced();
    return this.data;
  }
  saveDebounced() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.save(), 250);
  }
  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (e) {
      console.error('[settings] save failed', e);
    }
  }
}

module.exports = { Store, DEFAULTS };
