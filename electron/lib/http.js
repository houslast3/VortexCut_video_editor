'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getPaths } = require('./paths');

const MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo', '.gif': 'image/gif', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.json': 'application/json',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.js': 'text/javascript',
  '.mjs': 'text/javascript', '.wasm': 'application/wasm',
  '.css': 'text/css', '.html': 'text/html', '.task': 'application/octet-stream', '.onnx': 'application/octet-stream',
};

class MediaServer {
  constructor() {
    this.server = null;
    this.port = 0;
    this.secret = crypto.randomBytes(16).toString('hex');
    this.allowedRoots = new Set();
    this.allowedFiles = new Set();
  }

  addRoot(root) {
    if (!root) return;
    this.allowedRoots.add(path.resolve(root).toLowerCase());
  }

  allowFile(file) {
    if (file) this.allowedFiles.add(path.resolve(file).toLowerCase());
  }

  isAllowed(file) {
    const resolved = path.resolve(file);
    const lower = resolved.toLowerCase();
    if (this.allowedFiles.has(lower)) return true;
    for (const root of this.allowedRoots) {
      if (lower === root || lower.startsWith(root + path.sep)) return true;
    }
    return false;
  }

  url(file) {
    if (!file) return '';
    this.allowFile(file);
    const b = Buffer.from(path.resolve(file), 'utf8').toString('base64url');
    return `http://127.0.0.1:${this.port}/${this.secret}/f/${b}`;
  }

  dirUrl(dir) {
    if (!dir) return '';
    this.addRoot(dir);
    const b = Buffer.from(path.resolve(dir), 'utf8').toString('base64url');
    return `http://127.0.0.1:${this.port}/${this.secret}/d/${b}`;
  }

  start() {
    if (this.server) return Promise.resolve(this.baseUrl());
    const p = getPaths();
    [p.userData, p.assetsDir, p.tempDir, p.modelsDir, p.giphyCacheDir, p.workspaceDir, p.userEffectsDir].forEach((r) => this.addRoot(r));
    this.server = http.createServer((req, res) => this.handle(req, res));
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', () => {
        this.port = this.server.address().port;
        resolve(this.baseUrl());
      });
    });
  }

  baseUrl() { return `http://127.0.0.1:${this.port}/${this.secret}`; }

  handle(req, res) {
    try {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Range,Content-Type');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Range,Accept-Ranges,Content-Length');
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      const u = new URL(req.url, 'http://127.0.0.1');
      const prefix = `/${this.secret}`;
      if (!u.pathname.startsWith(prefix)) { res.writeHead(403); res.end('forbidden'); return; }
      if (u.pathname === `${prefix}/health`) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      if (u.pathname.startsWith(`${prefix}/d/`)) {
        const rest = u.pathname.slice(prefix.length + 3);
        const slash = rest.indexOf('/');
        if (slash < 0) { res.writeHead(404); res.end('not found'); return; }
        let dir;
        try { dir = Buffer.from(rest.slice(0, slash), 'base64url').toString('utf8'); } catch (e) { res.writeHead(400); res.end('bad path'); return; }
        // Alguns loaders (MediaPipe) pedem caminhos com barra dupla ("//arquivo").
        // Sem normalizar, path.resolve trataria o caminho como absoluto e daria 403.
        const rel = decodeURIComponent(rest.slice(slash + 1)).replace(/^[\\/]+/, '');
        const file = path.resolve(dir, rel);
        if (!file.toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }
        if (!this.isAllowed(file)) { res.writeHead(403); res.end('forbidden file'); return; }
        this.serveFile(file, req, res);
        return;
      }
      if (!u.pathname.startsWith(`${prefix}/f/`)) { res.writeHead(404); res.end('not found'); return; }
      const b64 = u.pathname.slice(prefix.length + 3);
      let file;
      try { file = Buffer.from(b64, 'base64url').toString('utf8'); } catch (e) { res.writeHead(400); res.end('bad path'); return; }
      if (!file || !this.isAllowed(file)) { res.writeHead(403); res.end('forbidden file'); return; }
      this.serveFile(file, req, res);
    } catch (e) {
      try { res.writeHead(500); res.end('server error'); } catch (e2) { /* noop */ }
    }
  }

  serveFile(file, req, res) {
    let stat;
    try { stat = fs.statSync(file); } catch (e) { res.writeHead(404); res.end('missing'); return; }
    if (!stat.isFile()) { res.writeHead(404); res.end('not a file'); return; }
    try {
      const ext = path.extname(file).toLowerCase();
      const mime = MIME[ext] || 'application/octet-stream';
      const range = req.headers.range;
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        if (m) {
          let start = m[1] ? parseInt(m[1], 10) : 0;
          let end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
          if (Number.isNaN(start)) start = 0;
          if (Number.isNaN(end) || end >= stat.size) end = stat.size - 1;
          if (start > end || start >= stat.size) {
            res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
            res.end();
            return;
          }
          res.writeHead(206, {
            'Content-Type': mime,
            'Content-Length': end - start + 1,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-cache',
          });
          fs.createReadStream(file, { start, end }).pipe(res);
          return;
        }
      }
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': stat.size,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      try { res.writeHead(500); res.end('server error'); } catch (e2) { /* noop */ }
    }
  }

  stop() {
    if (this.server) { this.server.close(); this.server = null; }
  }
}

module.exports = { MediaServer };
