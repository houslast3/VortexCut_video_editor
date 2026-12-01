'use strict';
/*
 * Extração de quadros para o rastreio.
 *
 * Analisar o rosto com <video> + seek é lento: cada amostra é um acesso
 * aleatório ao arquivo. Aqui o FFmpeg decodifica o vídeo UMA vez e escreve os
 * JPEGs em sequência; o MediaPipe depois só lê imagens — muito mais rápido
 * para pré-calcular as posições quando a cena entra na timeline.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { getPaths, ensureDir } = require('./paths');
const ff = require('./ffmpeg');

function runFfmpeg(bin, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true });
    let err = '';
    child.stderr.on('data', (d) => { err += d.toString(); if (err.length > 12000) err = err.slice(-6000); });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('ffmpeg código ' + code + ': ' + err.slice(-1200)))));
  });
}

class FrameExtractor {
  constructor(server) {
    this.server = server;
    this.dirs = new Set();
  }

  tmpRoot() {
    try { return getPaths().tempDir; } catch (e) { return path.join(os.tmpdir(), 'VortexCut'); }
  }

  async extract(opts = {}) {
    const file = opts.file;
    if (!file || !fs.existsSync(file)) throw new Error('Arquivo não encontrado para extrair quadros.');
    // Sem servidor os arquivos existem no disco mas o renderer não tem como
    // abrir nenhum deles (url vazia) — melhor falhar aqui, com aviso no catálogo,
    // do que devolver quadros inúteis em silêncio.
    if (!this.server) throw new Error('Servidor de mídia indisponível para os quadros do rastreio.');
    const fps = Math.max(1, Math.min(30, Number(opts.fps) || 8));
    const height = Math.max(120, Math.min(1080, Number(opts.height) || 480));
    const dir = path.join(this.tmpRoot(), 'track-frames', `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`);
    ensureDir(dir);
    let bin;
    try { bin = ff.resolveFfmpeg(); } catch (e) { try { bin = require('ffmpeg-static'); } catch (e2) { bin = 'ffmpeg'; } }
    await runFfmpeg(bin, ['-y', '-hide_banner', '-loglevel', 'error',
      '-i', file,
      '-vf', `fps=${fps},scale=-2:${height}`,
      '-q:v', '4', path.join(dir, 'f_%05d.jpg')]);
    const names = fs.readdirSync(dir).filter((n) => /\.jpe?g$/i.test(n)).sort();
    this.dirs.add(dir);
    return {
      dir, fps, height,
      files: names.map((name, i) => {
        const full = path.join(dir, name);
        return { name, path: full, url: this.server ? this.server.url(full) : '', t: i / fps };
      }),
    };
  }

  cleanup(dir) {
    if (!dir) return false;
    try { fs.rmSync(dir, { recursive: true, force: true }); this.dirs.delete(dir); return true; } catch (e) { return false; }
  }
}

module.exports = { FrameExtractor };
