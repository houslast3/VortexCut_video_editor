'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getPaths, ensureDir } = require('./paths');

const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 20);

class Providers {
  constructor(store, project, server) {
    this.store = store;
    this.project = project;
    this.server = server;
    this.cacheDir = path.join(getPaths().userData, 'provider-cache');
    ensureDir(this.cacheDir);
    this.giphyRequests = [];
    this.prefetching = null;
  }

  get api() { return this.store.get('api') || {}; }

  async fetchJson(url, opts = {}) {
    const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(opts.timeout || 25000) });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`API ${res.status}: ${text.slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  cacheGet(key, ttlMs) {
    try {
      const f = path.join(this.cacheDir, hash(key) + '.json');
      const st = fs.statSync(f);
      if (Date.now() - st.mtimeMs > ttlMs) return null;
      return JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (e) { return null; }
  }

  cacheSet(key, data) {
    try {
      const f = path.join(this.cacheDir, hash(key) + '.json');
      fs.writeFileSync(f, JSON.stringify({ at: Date.now(), key, data }));
    } catch (e) { /* noop */ }
  }

  async pexelsSearch(kind, query, page = 1) {
    const key = this.api.pexels;
    if (!key) throw new Error('Chave da Pexels não configurada.');
    const q = (query || '').trim();
    const cacheKey = `pexels:${kind}:${q}:${page}`;
    const cached = this.cacheGet(cacheKey, 60 * 60 * 1000);
    if (cached) return cached;
    let url;
    if (kind === 'photo') {
      url = q
        ? `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=24&page=${page}`
        : `https://api.pexels.com/v1/curated?per_page=24&page=${page}`;
    } else {
      url = q
        ? `https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&per_page=24&page=${page}`
        : `https://api.pexels.com/videos/popular?per_page=24&page=${page}`;
    }
    const json = await this.fetchJson(url, { headers: { Authorization: key } });
    let items = [];
    if (kind === 'photo') {
      items = (json.photos || []).map((p) => ({
        provider: 'pexels', type: 'image', id: `pexels_photo_${p.id}`,
        title: p.alt || `Foto ${p.id}`, thumb: p.src.medium, preview: p.src.large,
        url: p.src.original || p.src.large2x, width: p.width, height: p.height,
        duration: 5, author: p.photographer, pageUrl: p.url, license: 'Pexels License',
        ext: '.jpg',
      }));
    } else {
      items = (json.videos || []).map((v) => {
        const files = (v.video_files || []).filter((f) => f.file_type === 'video/mp4');
        files.sort((a, b) => (b.width || 0) - (a.width || 0));
        const best = files.find((f) => (f.width || 0) <= 1920) || files[0] || {};
        const small = files.slice().sort((a, b) => (a.width || 0) - (b.width || 0)).find((f) => (f.width || 0) >= 480) || files[files.length - 1] || {};
        return {
          provider: 'pexels', type: 'video', id: `pexels_video_${v.id}`,
          title: (v.url || '').split('/').filter(Boolean).pop() || `Vídeo ${v.id}`,
          thumb: v.image, preview: small.link, url: best.link,
          width: v.width, height: v.height, duration: v.duration,
          author: v.user && v.user.name, pageUrl: v.url, license: 'Pexels License',
          ext: '.mp4',
        };
      });
    }
    const out = { items, page, total: json.total_results || items.length, hasMore: !!(json.next_page || items.length >= 24) };
    this.cacheSet(cacheKey, out);
    return out;
  }

  async freesoundSearch(query, page = 1, sort = 'score') {
    const key = this.api.freesoundKey || this.api.freesoundClientId;
    if (!key) throw new Error('Chave do Freesound não configurada.');
    const q = (query || 'explosion').trim();
    const cacheKey = `freesound:${q}:${page}:${sort}`;
    const cached = this.cacheGet(cacheKey, 60 * 60 * 1000);
    if (cached) return cached;
    const fields = 'id,name,previews,duration,license,username,description,tags';
    const url = `https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(q)}&fields=${fields}&page_size=24&page=${page}&sort=${sort}&token=${encodeURIComponent(key)}`;
    const json = await this.fetchJson(url);
    const items = (json.results || []).map((s) => ({
      provider: 'freesound', type: 'audio', id: `freesound_${s.id}`,
      title: s.name, thumb: '', preview: (s.previews && (s.previews['preview-hq-mp3'] || s.previews['preview-lq-mp3'])) || '',
      url: (s.previews && (s.previews['preview-hq-mp3'] || s.previews['preview-lq-mp3'])) || '',
      duration: s.duration, author: s.username, pageUrl: `https://freesound.org/s/${s.id}/`,
      license: s.license || 'Creative Commons', ext: '.mp3', description: (s.description || '').slice(0, 200),
      tags: s.tags || [],
    })).filter((s) => s.url);
    const out = { items, page, total: json.count || items.length, hasMore: !!json.next };
    this.cacheSet(cacheKey, out);
    return out;
  }

  giphyRateOk() {
    const now = Date.now();
    this.giphyRequests = this.giphyRequests.filter((t) => now - t < 3600 * 1000);
    return this.giphyRequests.length < 90;
  }

  async giphySearch(query, page = 0, kind = 'search') {
    const key = this.api.giphy;
    if (!key) throw new Error('Chave do GIPHY não configurada.');
    const q = (query || '').trim();
    const cacheKey = `giphy:${kind}:${q}:${page}`;
    const cached = this.cacheGet(cacheKey, 24 * 60 * 60 * 1000);
    if (cached) return cached;
    if (!this.giphyRateOk()) {
      const fallback = this.cacheGet(`giphy:search::0`, 7 * 24 * 60 * 60 * 1000) || this.cacheGet(`giphy:trending::0`, 7 * 24 * 60 * 60 * 1000);
      if (fallback) return { ...fallback, cachedOnly: true, warning: 'Limite de 100 requisições/hora do GIPHY atingido. Mostrando cache.' };
      throw new Error('Limite de 100 requisições/hora do GIPHY atingido. Tente novamente mais tarde.');
    }
    this.giphyRequests.push(Date.now());
    let url;
    if (kind === 'trending' || !q) {
      url = `https://api.giphy.com/v1/gifs/trending?api_key=${key}&limit=24&offset=${page * 24}&rating=pg-13`;
    } else {
      url = `https://api.giphy.com/v1/gifs/search?api_key=${key}&q=${encodeURIComponent(q)}&limit=24&offset=${page * 24}&rating=pg-13&lang=pt`;
    }
    const json = await this.fetchJson(url);
    const items = (json.data || []).map((g) => {
      const images = g.images || {};
      const mp4 = images.original_mp4 || images.original || {};
      const small = images.fixed_height || images.downsized || {};
      return {
        provider: 'giphy', type: 'gif', id: `giphy_${g.id}`,
        title: g.title || `GIF ${g.id}`, thumb: small.url || (images.preview_gif || {}).url,
        preview: (images.preview_mp4 || images.downsized_small || {}).mp4 || small.url,
        url: mp4.mp4 || (images.original || {}).url, width: Number(mp4.width || small.width || 480),
        height: Number(mp4.height || small.height || 270), duration: 0,
        author: g.username || 'GIPHY', pageUrl: g.url, license: 'GIPHY', ext: '.mp4',
      };
    }).filter((g) => g.url);
    const out = { items, page, total: json.pagination ? json.pagination.total_count : items.length, hasMore: items.length >= 24 };
    this.cacheSet(cacheKey, out);
    this.store.set('giphy.lastFetch', Date.now());
    return out;
  }

  async giphyPrefetch() {
    if (this.prefetching) return this.prefetching;
    this.prefetching = (async () => {
      const key = this.api.giphy;
      if (!key) return { ok: false, reason: 'sem chave' };
      const results = {};
      try {
        results.trending = await this.giphySearch('', 0, 'trending');
      } catch (e) { results.trendingError = e.message; }
      const queries = ['gato', 'fogo', 'confete'];
      for (const q of queries) {
        if (!this.giphyRateOk()) break;
        try { results[q] = await this.giphySearch(q, 0, 'search'); } catch (e) { /* noop */ }
      }
      this.store.set('giphy.prefetched', true);
      return { ok: true, results };
    })().finally(() => { this.prefetching = null; });
    return this.prefetching;
  }

  async download(item) {
    if (!item || !item.url) throw new Error('Item sem URL para download.');
    const existing = this.project.current.media.find((m) => m.source && m.source.url === item.url);
    if (existing) return { ...this.project.decorate(existing), alreadyExists: true };
    const tmpDir = path.join(getPaths().tempDir, 'downloads');
    ensureDir(tmpDir);
    const ext = item.ext || (item.type === 'audio' ? '.mp3' : item.type === 'image' ? '.jpg' : '.mp4');
    const tmp = path.join(tmpDir, `${hash(item.url)}${ext}`);
    await this.downloadFile(item.url, tmp, (pct) => {
      this.project.emit('download:progress', { id: item.id, progress: pct });
    });
    const name = `${String(item.title || item.id).replace(/[^\w\-. ]+/g, '_').slice(0, 80)}${ext}`;
    const media = await this.project.importOne(tmp, {
      source: {
        provider: item.provider, url: item.url, pageUrl: item.pageUrl,
        author: item.author, license: item.license, title: item.title,
      },
      tags: item.tags || [],
    });
    try { fs.unlinkSync(tmp); } catch (e) { /* noop */ }
    const decorated = this.project.decorate(media);
    this.project.emit('media:added', [decorated]);
    await this.project.save();
    return decorated;
  }

  async downloadFile(url, dest, onProgress) {
    const res = await fetch(url, { signal: AbortSignal.timeout(10 * 60 * 1000), redirect: 'follow' });
    if (!res.ok) throw new Error(`Download falhou (${res.status})`);
    const total = Number(res.headers.get('content-length') || 0);
    const file = fs.createWriteStream(dest);
    let received = 0;
    const reader = res.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.length;
        if (!file.write(Buffer.from(value))) await new Promise((r) => file.once('drain', r));
        if (onProgress && total) onProgress(Math.round((received / total) * 100));
      }
    } finally {
      await new Promise((r) => file.end(r));
    }
    if (!received) throw new Error('Download vazio.');
    return dest;
  }
}

module.exports = { Providers };
