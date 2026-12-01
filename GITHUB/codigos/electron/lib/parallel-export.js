'use strict';
/*
 * Render paralelo.
 *
 * Divide a timeline em N faixas de quadros. Cada faixa é renderizada por uma
 * janela oculta (processo próprio do Chromium) usando o mesmo motor do editor
 * — compositor, efeitos, textos, partículas, warps e OfflineAudioContext — e
 * devolve H.264 + WAV. No fim o FFmpeg emenda tudo sem recodificar o vídeo.
 *
 * O ganho é grande porque o gargalo do render offline é decodificar/seekar o
 * vídeo e codificar quadros: com N processos isso acontece em paralelo.
 */
const path = require('path');
const { BrowserWindow } = require('electron');

class ParallelExport {
  constructor(exporter, server) {
    this.exporter = exporter;
    this.server = server;
    this.running = false;
    this.cancelled = false;
    this.jobs = new Map();     // webContents.id -> job
    this.workers = new Map();  // webContents.id -> registro
    this.streamIds = [];
    this.onEvent = () => {};
    this._total = 1;
    this._doneFrames = 0;
    this._lastPct = -1;
  }

  emit(type, data) {
    try { this.onEvent(type, data); } catch (e) { console.error('[parallel]', e); }
  }

  jobFor(webContentsId) {
    return this.jobs.get(webContentsId) || null;
  }

  onProgress(webContentsId, data) {
    const rec = this.workers.get(webContentsId);
    if (!rec) return;
    rec.frames = Math.max(rec.frames, Number(data && data.frames) || 0);
    let sum = 0;
    for (const w of this.workers.values()) sum += w.frames || 0;
    this._doneFrames = sum;
    const pct = Math.max(0, Math.min(99, Math.round((sum / Math.max(1, this._total)) * 100)));
    if (pct !== this._lastPct) {
      this._lastPct = pct;
      this.emit('export:progress', {
        progress: pct,
        time: sum / Math.max(1, this._fps || 30),
        total: this._totalSeconds,
      });
    }
  }

  onLog(webContentsId, data) {
    const rec = this.workers.get(webContentsId);
    const msg = data && data.message;
    if (msg) this.emit('export:log', { message: `Parte ${(rec ? rec.index : 0) + 1}: ${msg}` });
  }

  onDone(webContentsId, data) {
    const rec = this.workers.get(webContentsId);
    if (!rec) return;
    rec.frames = Math.max(rec.frames, Number(data && data.frames) || 0);
    rec.done = true;
    this.onProgress(webContentsId, { frames: rec.frames });
    rec.finish(null);
  }

  onError(webContentsId, data) {
    const rec = this.workers.get(webContentsId);
    if (!rec) return;
    rec.finish(new Error((data && data.message) || 'Falha na parte do render.'));
  }

  spawn(url, range, shared) {
    return new Promise((resolve, reject) => {
      const win = new BrowserWindow({
        show: false,
        width: 640,
        height: 400,
        backgroundColor: '#000000',
        skipTaskbar: true,
        webPreferences: {
          preload: path.join(__dirname, '..', 'preload.js'),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
          webSecurity: true,
          backgroundThrottling: false,
          spellcheck: false,
        },
      });
      const stream = this.exporter.streamStart();
      this.streamIds.push(stream.id);
      const rec = {
        index: range.index,
        win,
        streamId: stream.id,
        first: range.first,
        last: range.last,
        frames: 0,
        done: false,
        settled: false,
      };
      const wcId = win.webContents.id;
      this.workers.set(wcId, rec);
      this.jobs.set(wcId, {
        index: range.index,
        first: range.first,
        last: range.last,
        fps: shared.fps,
        width: shared.width,
        height: shared.height,
        total: shared.total,
        sampleRate: shared.sampleRate,
        streamId: stream.id,
        project: shared.project,
      });
      rec.finish = (err) => {
        if (rec.settled) return;
        rec.settled = true;
        this.workers.delete(wcId);
        this.jobs.delete(wcId);
        setImmediate(() => { try { win.destroy(); } catch (e) { /* noop */ } });
        if (err) { reject(err); return; }
        const s = this.exporter.streams.get(stream.id);
        resolve({ video: s ? s.video : null, audio: s ? s.audio : null });
      };
      win.on('closed', () => { if (!rec.done) rec.finish(new Error('Janela de render fechada antes de terminar.')); });
      win.webContents.on('render-process-gone', (e, details) => {
        rec.finish(new Error('Processo de render caiu: ' + ((details && details.reason) || 'desconhecido')));
      });
      win.loadURL(url).catch((e) => rec.finish(e));
    });
  }

  async start(opts = {}) {
    if (this.running) throw new Error('Já existe um render em andamento.');
    const p = this.exporter.project.current;
    if (!p) throw new Error('Nenhum projeto aberto.');
    const fps = Math.max(1, Number(opts.fps) || Number(p.fps) || 30);
    const width = Math.max(2, Math.round(Number(opts.width) || Number(p.width) || 1920));
    const height = Math.max(2, Math.round(Number(opts.height) || Number(p.height) || 1080));
    const total = Math.max(0.05, Number(opts.total) || this.exporter.duration());
    const frames = Math.max(1, Math.round(total * fps));
    const parts = Math.max(1, Math.min(12, Math.round(Number(opts.parts) || 4)));

    this.running = true;
    this.cancelled = false;
    this.workers.clear();
    this.jobs.clear();
    this.streamIds = [];
    this._doneFrames = 0;
    this._lastPct = -1;
    this._fps = fps;
    this._total = frames;
    this._totalSeconds = total;

    const per = Math.ceil(frames / parts);
    const ranges = [];
    for (let i = 0; i < parts; i++) {
      const a = i * per;
      const b = Math.min(frames, (i + 1) * per);
      if (b > a) ranges.push({ index: ranges.length, first: a, last: b });
    }
    const shared = {
      fps, width, height, total, sampleRate: 48000,
      project: this.exporter.project.decorateProject(),
    };
    const rendererDir = path.join(__dirname, '..', '..', 'renderer');
    const url = this.server.dirUrl(rendererDir) + '/render-worker.html';

    this.emit('export:log', { message: `Render paralelo: ${ranges.length} partes, ${frames} quadros a ${fps} fps (${width}×${height}).` });
    this.emit('export:progress', { progress: 0, time: 0, total });

    try {
      const results = await Promise.all(ranges.map((r) => this.spawn(url, r, shared)));
      if (this.cancelled) throw new Error('Exportação cancelada.');
      this.emit('export:progress', { progress: 96, time: total, total });
      this.emit('export:log', { message: 'Juntando as partes com FFmpeg…' });
      const out = await this.exporter.parallelFinish(results, {
        filePath: opts.filePath,
        fps,
        total,
        width,
        height,
        crf: Number(opts.crf) || 16,
        preset: opts.preset || 'medium',
        encoder: opts.encoder,
        audioBitrate: opts.audioBitrate,
      });
      this.emit('export:progress', { progress: 100, time: total, total });
      return { ...out, width, height, fps, parts: results.length };
    } finally {
      for (const id of this.streamIds) {
        try { this.exporter.streamCancel(id); } catch (e) { /* noop */ }
      }
      this.streamIds = [];
      this.running = false;
    }
  }

  cancel() {
    this.cancelled = true;
    for (const rec of [...this.workers.values()]) {
      try { rec.finish(new Error('Cancelado.')); } catch (e) { /* noop */ }
    }
    this.workers.clear();
    return true;
  }
}

module.exports = { ParallelExport };
