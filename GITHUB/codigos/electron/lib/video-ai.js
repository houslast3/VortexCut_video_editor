'use strict';
/*
 * Geração de vídeo local com LTX-Video 0.9.6 (2B destilado) via ComfyUI.
 *
 * - Usa o ComfyUI instalado na máquina (nativo, sem serviço de terceiros).
 * - Parte do frame exato do playhead (image-to-video): a cena continua de onde
 *   o usuário parou, com 8 passos — segundos em vez dos ~10 min do Wan 5B.
 * - Baixa os modelos abertos do LTX (sem acesso restrito) para a pasta do
 *   ComfyUI, com progresso, uma única vez.
 * - Roda em SEGUNDO PLANO (fila com concorrência 1, prioridade baixa) para
 *   não travar a edição; o renderer reserva o espaço na timeline na hora.
 * - Modelos/parâmetros ficam em config/video-ai.json e podem ser trocados
 *   sem mexer no código.
 */
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { getPaths, ensureDir } = require('./paths');

const ROOT = path.join(__dirname, '..', '..');
const CONFIG_FILE = path.join(ROOT, 'config', 'video-ai.json');
const COMMON_COMFY = [
  path.join(os.homedir(), 'ComfyUI'),
  path.join(os.homedir(), 'Documents', 'ComfyUI'),
  path.join(os.homedir(), 'Desktop', 'ComfyUI'),
  'C:\\ComfyUI',
  'C:\\ComfyUI_windows_portable\\ComfyUI',
  'D:\\ComfyUI',
];

function normalizeComfyUrl(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch (e) {
    throw new Error('Informe um endereço completo do ComfyUI, como http://127.0.0.1:8188.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.search || url.hash) {
    throw new Error('O endereço do ComfyUI deve usar HTTP(S), sem credenciais, parâmetros ou fragmento.');
  }
  if (url.hostname === '0.0.0.0') {
    throw new Error('Use o IP real do computador que hospeda o ComfyUI; 0.0.0.0 é apenas um endereço de escuta.');
  }
  return url.toString().replace(/\/+$/, '');
}

function isLocalComfyUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'localhost' || host === '::1' || host === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(host);
  } catch (e) { return false; }
}

function readConfigFile() {
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch (e) { return null; }
}

function deepMerge(base, extra) {
  if (!extra || typeof extra !== 'object') return base;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [k, v] of Object.entries(extra)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base && typeof base[k] === 'object'
      ? deepMerge(base[k], v) : v;
  }
  return out;
}

class VideoAiService {
  constructor(project, store, server) {
    this.project = project;
    this.store = store;
    this.server = server;
    this.onEvent = () => {};
    this.jobs = new Map();
    this.active = 0;
    this.queue = [];
    this.comfyProc = null;
    this.downloading = null;
  }

  config() {
    const file = readConfigFile() || {};
    const saved = (this.store && this.store.get('videoAi')) || {};
    const overrides = { ...saved };
    delete overrides.running;
    const cfg = deepMerge(file, overrides);
    if (!cfg.comfyPath) cfg.comfyPath = this.detectComfy() || '';
    return cfg;
  }

  saveConfig(patch) {
    if (!this.store) return this.config();
    const clean = { ...(patch || {}) };
    delete clean.apiKey;
    if (Object.prototype.hasOwnProperty.call(clean, 'comfyUrl')) clean.comfyUrl = normalizeComfyUrl(clean.comfyUrl);
    if (Object.prototype.hasOwnProperty.call(clean, 'comfyPath')) clean.comfyPath = String(clean.comfyPath || '').trim();
    if (Object.prototype.hasOwnProperty.call(clean, 'autoStart')) clean.autoStart = !!clean.autoStart;
    this.store.set('videoAi', deepMerge(this.store.get('videoAi') || {}, clean));
    return this.config();
  }

  detectComfy() {
    for (const p of COMMON_COMFY) {
      try { if (fs.existsSync(path.join(p, 'main.py'))) return p; } catch (e) { /* noop */ }
    }
    return '';
  }

  comfyRoot() {
    const cfg = this.config();
    return cfg.comfyPath || this.detectComfy();
  }

  async comfyAlive(url, timeout = 1500) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeout);
      const res = await fetch(`${url.replace(/\/+$/, '')}/system_stats`, { signal: ctrl.signal });
      clearTimeout(t);
      return res.ok;
    } catch (e) { return false; }
  }

  /** Variante ativa: 'quality' (13B) ou 'fast' (2B). */
  variantId(profile) {
    const cfg = this.config();
    const variants = cfg.variants || {};
    const id = String(profile || cfg.variant || 'quality');
    if (variants[id]) return id;
    return variants.fast ? 'fast' : id;
  }

  variant(profile) {
    const cfg = this.config();
    const id = this.variantId(profile);
    const v = (cfg.variants && cfg.variants[id]) || {};
    return {
      id,
      label: v.label || id,
      model: v.model || cfg.model || id,
      steps: Number(v.steps) || Number(cfg.steps) || 8,
      cfg: Number(v.cfg) || Number(cfg.cfg) || 1,
      timeoutSec: Number(v.timeoutSec) || Number(cfg.timeoutSec) || 900,
      checkpoint: v.checkpoint || (cfg.models && cfg.models.checkpoint) || null,
    };
  }

  /** Arquivos que a variante precisa ter na pasta do ComfyUI. */
  modelFiles(profile) {
    const cfg = this.config();
    const v = this.variant(profile);
    const list = [];
    if (v.checkpoint && v.checkpoint.file) list.push({ role: 'checkpoint', ...v.checkpoint });
    for (const [role, m] of Object.entries(cfg.models || {})) {
      if (!m || !m.file) continue;
      list.push({ role, ...m });
    }
    return list;
  }

  /** Configuração do áudio gerado (MMAudio: imagens do vídeo → som sincronizado). */
  audioConfig() {
    return this.config().audio || null;
  }

  audioFiles() {
    const a = this.audioConfig() || {};
    return (a.files || []).filter((m) => m && m.file).map((m) => ({ role: 'audio', ...m }));
  }

  audioReady() {
    const root = this.comfyRoot();
    if (!root) return false;
    const files = this.audioFiles();
    if (!files.length) return false;
    return files.every((m) => fs.existsSync(path.join(root, 'models', m.dir || '', m.file)));
  }

  missingModels(profile, opts = {}) {
    const root = this.comfyRoot();
    const files = opts.audio === true ? this.modelFiles(profile).concat(this.audioFiles()) : this.modelFiles(profile);
    if (!root) return files;
    const out = [];
    for (const m of files) {
      const file = path.join(root, 'models', m.dir || '', m.file);
      if (!fs.existsSync(file)) out.push({ ...m, path: file });
    }
    return out;
  }

  async status(profile) {
    const cfg = this.config();
    const root = this.comfyRoot();
    const v = this.variant(profile);
    const alive = await this.comfyAlive(cfg.comfyUrl);
    const missing = this.missingModels(profile);
    const missingAudio = this.missingModels(profile, { audio: true }).filter((m) => m.role === 'audio');
    return {
      provider: 'ltx-local',
      model: v.model,
      variant: v.id,
      variants: Object.entries(cfg.variants || {}).map(([id, x]) => ({
        id,
        label: x.label || id,
        note: x.note || '',
        size: Number(x.checkpoint && x.checkpoint.size) || 0,
      })),
      comfyUrl: cfg.comfyUrl,
      comfyPath: root,
      comfyFound: !!root,
      comfyRemote: !isLocalComfyUrl(cfg.comfyUrl),
      comfyAlive: alive,
      modelsMissing: missing.concat(missingAudio).map((m) => ({ file: m.file, dir: m.dir, size: m.size })),
      ready: !!(root && alive && !missing.length),
      audioReady: !!root && !missingAudio.length && this.audioFiles().length > 0,
      audio: (() => {
        const a = this.audioConfig() || {};
        return { label: a.label || '', note: a.note || '', enabled: a.enabled !== false };
      })(),
      frames: cfg.frames,
      fps: cfg.fps,
      width: cfg.width,
      height: cfg.height,
      steps: v.steps,
      gpuHint: `${v.label}: ${v.steps} passos, image-to-video a partir do frame do playhead.`,
    };
  }

  async ensureComfy() {
    const cfg = this.config();
    if (await this.comfyAlive(cfg.comfyUrl)) return true;
    if (!cfg.autoStart || !isLocalComfyUrl(cfg.comfyUrl)) return false;
    const root = this.comfyRoot();
    if (!root || !fs.existsSync(path.join(root, 'main.py'))) return false;
    if (this.comfyProc) {
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        if (await this.comfyAlive(cfg.comfyUrl)) return true;
      }
      return false;
    }
    // Procura o Python do ComfyUI portable ou usa o do sistema.
    const candidates = [
      path.join(root, '..', 'python_embeded', 'python.exe'),
      path.join(root, 'python_embeded', 'python.exe'),
      path.join(root, 'venv', 'Scripts', 'python.exe'),
      path.join(root, '.venv', 'Scripts', 'python.exe'),
      path.join(root, 'venv', 'bin', 'python'),
      path.join(root, '.venv', 'bin', 'python'),
      'python',
    ];
    const python = candidates.find((p) => p === 'python' || fs.existsSync(p)) || 'python';
    const args = ['main.py', '--disable-auto-launch'];
    if (cfg.lowVram) args.push('--lowvram');
    this.comfyProc = spawn(python, args, {
      cwd: root,
      windowsHide: true,
      env: { ...process.env, PYTORCH_CUDA_ALLOC_CONF: 'expandable_segments:True' },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    this.comfyProc.stderr.on('data', (d) => {
      const line = d.toString();
      if (/error|out of memory|Traceback/i.test(line)) this.onEvent('videoai:log', { message: line.slice(-800) });
    });
    this.comfyProc.on('exit', () => { this.comfyProc = null; });
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      if (await this.comfyAlive(cfg.comfyUrl)) return true;
    }
    return false;
  }

  /** Baixa um arquivo com progresso e retomada simples. */
  async download(url, dest, onProgress) {
    ensureDir(path.dirname(dest));
    const part = dest + '.part';
    let start = 0;
    try { start = fs.statSync(part).size; } catch (e) { start = 0; }
    const headers = start > 0 ? { Range: `bytes=${start}-` } : {};
    const res = await fetch(url, { headers, redirect: 'follow' });
    if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status} ao baixar ${path.basename(dest)}`);
    // Se o servidor ignorou o Range, recomeça do zero para não corromper.
    if (start > 0 && res.status !== 206) start = 0;
    const total = Number(res.headers.get('content-length')) + start;
    const stream = fs.createWriteStream(part, { flags: start > 0 ? 'a' : 'w' });
    let done = start;
    let last = 0;
    for await (const chunk of res.body) {
      done += chunk.length;
      if (!stream.write(chunk)) await new Promise((r) => stream.once('drain', r));
      const now = Date.now();
      if (now - last > 400) {
        last = now;
        onProgress && onProgress(done, total);
      }
    }
    await new Promise((r) => stream.end(r));
    await fsp.rename(part, dest);
    return dest;
  }

  /** Configura tudo: baixa os modelos que faltam para o ComfyUI. */
  async setup(comfyPath, profile) {
    const cfg = this.config();
    if (comfyPath) this.saveConfig({ comfyPath });
    if (!this.comfyRoot()) throw new Error('ComfyUI não encontrado. Instale o ComfyUI e informe a pasta nas configurações.');
    const missing = this.missingModels(profile, { audio: this.config().audio && this.config().audio.enabled !== false });
    if (!missing.length) return { ok: true, downloaded: 0 };
    if (this.downloading) return { ok: false, busy: true };
    this.downloading = (async () => {
      const list = [];
      for (const m of missing) {
        const dest = path.join(this.comfyRoot(), 'models', m.dir || '', m.file);
        this.onEvent('videoai:setup', { file: m.file, done: 0, total: m.size || 0, status: 'downloading' });
        await this.download(m.url, dest, (done, total) => {
          this.onEvent('videoai:setup', { file: m.file, done, total, status: 'downloading' });
        });
        this.onEvent('videoai:setup', { file: m.file, done: 1, total: 1, status: 'done' });
        list.push(m.file);
      }
      return { ok: true, downloaded: list.length };
    })().finally(() => { this.downloading = null; });
    return this.downloading;
  }

  async uploadImage(base, dataUrl) {
    const m = /^data:image\/(\w+);base64,(.+)$/.exec(String(dataUrl || ''));
    if (!m) return '';
    const buf = Buffer.from(m[2], 'base64');
    const form = new FormData();
    form.append('image', new Blob([buf], { type: `image/${m[1]}` }), `vcut_start_${Date.now()}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`);
    form.append('overwrite', 'true');
    const res = await fetch(`${base}/upload/image`, { method: 'POST', body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.name) throw new Error('Falha ao enviar o frame inicial ao ComfyUI: ' + JSON.stringify(data).slice(0, 200));
    return data.subfolder ? `${data.subfolder}/${data.name}` : data.name;
  }

  /**
   * Fluxo do LTX-Video (image-to-video a partir do frame do playhead).
   *
   * A variante escolhida define o checkpoint: `quality` usa o 13B destilado em
   * fp8 (muito mais detalhe no rosto/movimento) e `fast` o 2B destilado. As
   * dimensões vão em múltiplos de 32 e a contagem de quadros em (N-1) múltiplo
   * de 8, como o nó LTXVImgToVideo exige.
   */
  workflow(job, startImage = '') {
    const cfg = this.config();
    const v = this.variant(job && job.profile);
    const fps = Math.max(8, Math.min(30, Number(cfg.fps) || 24));
    const dur = Math.max(1, Math.min(15, Number(job.duration) || 5));
    const r32 = (v, d) => Math.max(256, Math.round((Number(v) || d) / 32) * 32);
    const width = r32(job.width, cfg.width);
    const height = r32(job.height, cfg.height);
    const want = Math.round(dur * fps);
    const length = Math.max(9, Math.round((want - 1) / 8) * 8 + 1);
    const seed = Number(job.seed) >= 0 ? Number(job.seed) : Math.floor(Math.random() * 2 ** 31);
    const wf = {
      // O checkpoint do LTX traz só difusor + VAE; o T5 entra pelo CLIPLoader.
      1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: (v.checkpoint && v.checkpoint.file) || (cfg.models.checkpoint && cfg.models.checkpoint.file) } },
      12: { class_type: 'CLIPLoader', inputs: { clip_name: cfg.models.textEncoder.file, type: 'ltxv', device: 'default' } },
      2: { class_type: 'CLIPTextEncode', inputs: { text: String(job.prompt || ''), clip: ['12', 0] } },
      3: { class_type: 'CLIPTextEncode', inputs: { text: String(job.negative || cfg.negative || ''), clip: ['12', 0] } },
    };
    let cond = ['2', 0];
    let neg = ['3', 0];
    let latent;
    if (startImage) {
      wf[4] = { class_type: 'LoadImage', inputs: { image: startImage } };
      wf[5] = { class_type: 'LTXVImgToVideo', inputs: {
        positive: cond, negative: neg, vae: ['1', 2], image: ['4', 0],
        width, height, length, batch_size: 1,
        strength: Number(job.strength == null ? 1 : job.strength),
      } };
      cond = ['5', 0];
      neg = ['5', 1];
      latent = ['5', 2];
    } else {
      wf[5] = { class_type: 'EmptyLTXVLatentVideo', inputs: { width, height, length, batch_size: 1 } };
      latent = ['5', 0];
    }
    wf[6] = { class_type: 'LTXVConditioning', inputs: { positive: cond, negative: neg, frame_rate: fps } };
    wf[7] = { class_type: 'ModelSamplingLTXV', inputs: { model: ['1', 0], max_shift: 2.05, base_shift: 0.95, latent } };
    wf[8] = { class_type: 'KSampler', inputs: {
      model: ['7', 0], positive: ['6', 0], negative: ['6', 1], latent_image: latent,
      seed, steps: Math.max(4, Math.min(40, Number(job.steps) || v.steps || 8)),
      cfg: Number(job.cfg) || v.cfg || 1,
      sampler_name: job.sampler || cfg.sampler || 'euler',
      scheduler: job.scheduler || cfg.scheduler || 'simple', denoise: 1,
    } };
    wf[9] = { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['1', 2] } };
    // Áudio: o MMAudio "assiste" aos quadros gerados e cria o som sincronizado
    // (passos, vento, impacto, ambiente). O MP4 sai com a trilha junto.
    const aCfg = this.audioConfig() || {};
    const useAudio = job.audio === true;
    const audioFiles = this.audioFiles();
    let audioRef = null;
    if (useAudio && audioFiles.length >= 3) {
      const pick = (re) => (audioFiles.find((f) => re.test(f.file)) || {}).file || '';
      wf[20] = { class_type: 'MMAudioModelLoader', inputs: {
        mmaudio_model: pick(/mmaudio_large/i), base_precision: 'fp16',
      } };
      wf[21] = { class_type: 'MMAudioFeatureUtilsLoader', inputs: {
        vae_model: pick(/mmaudio_vae/i),
        synchformer_model: pick(/synchformer/i),
        clip_model: pick(/DFN5B/i),
        mode: '44k',
        precision: 'fp16',
      } };
      wf[22] = { class_type: 'MMAudioSampler', inputs: {
        mmaudio_model: ['20', 0], feature_utils: ['21', 0], images: ['9', 0],
        duration: Math.round((length / fps) * 100) / 100,
        steps: Math.max(8, Math.min(60, Number(aCfg.steps) || 25)),
        cfg: Number(aCfg.cfg) || 4.5,
        seed,
        prompt: String(aCfg.prompt || ''),
        negative_prompt: String(aCfg.negative || ''),
        mask_away_clip: false,
        force_offload: true,
      } };
      audioRef = ['22', 0];
      // O MMAudio sai baixo; um ganho fixo deixa o som audível na timeline.
      const gain = Number(aCfg.gainDb);
      if (Number.isFinite(gain) && gain !== 0) {
        wf[23] = { class_type: 'AudioAdjustVolume', inputs: { audio: audioRef, volume: Math.round(gain) } };
        audioRef = ['23', 0];
      }
    }
    wf[10] = { class_type: 'CreateVideo', inputs: audioRef ? { images: ['9', 0], fps, audio: audioRef } : { images: ['9', 0], fps } };
    wf[11] = { class_type: 'SaveVideo', inputs: { video: ['10', 0], filename_prefix: 'vcut_ai', format: 'mp4', codec: 'h264' } };
    return { workflow: wf, frames: length, seed, hasAudio: !!audioRef };
  }

  start(job = {}) {
    const id = `ai${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const entry = { id, job, status: 'queued', createdAt: Date.now(), progress: 0 };
    this.jobs.set(id, entry);
    this.queue.push(entry);
    this.pump();
    return { id, status: 'queued', frames: this.workflow(job).frames };
  }

  async pump() {
    const cfg = this.config();
    const max = Math.max(1, Number(cfg.maxConcurrent) || 1);
    while (this.active < max && this.queue.length) {
      // Trabalhos cancelados enquanto esperavam na fila não devem rodar.
      let entry = this.queue.shift();
      while (entry && entry.canceled) entry = this.queue.shift();
      if (!entry) break;
      this.active++;
      this.run(entry).catch((e) => {
        entry.status = 'error';
        entry.error = e.message;
        this.onEvent('videoai:error', { id: entry.id, error: e.message });
      }).finally(() => {
        this.active--;
        this.pump();
      });
    }
  }

  async run(entry) {
    const cfg = this.config();
    entry.status = 'starting';
    this.onEvent('videoai:progress', { id: entry.id, status: 'starting', progress: 0 });
    if (!this.comfyRoot()) throw new Error('ComfyUI não encontrado. Configure a pasta do ComfyUI.');
    const missing = this.missingModels(entry.job && entry.job.profile, { audio: !!(entry.job && entry.job.audio) });
    if (missing.length) throw new Error('Modelos ausentes: ' + missing.map((m) => m.file).join(', ') + '. Use "Configurar IA de vídeo" para baixar.');
    if (!(await this.ensureComfy())) throw new Error('ComfyUI não respondeu em ' + cfg.comfyUrl + '. Abra o ComfyUI ou configure o caminho.');
    const base = cfg.comfyUrl.replace(/\/+$/, '');
    let startImage = '';
    if (entry.job.imageData) {
      try { startImage = await this.uploadImage(base, entry.job.imageData); } catch (e) { this.onEvent('videoai:log', { message: e.message }); }
    }
    const { workflow, frames, seed } = this.workflow(entry.job, startImage);
    entry.frames = frames;
    entry.seed = seed;
    const clientId = 'vcut_' + process.pid;
    const res = await fetch(`${base}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow, client_id: clientId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.prompt_id) throw new Error('ComfyUI recusou o trabalho: ' + JSON.stringify(data).slice(0, 500));
    entry.promptId = data.prompt_id;
    entry.status = 'generating';
    this.onEvent('videoai:progress', { id: entry.id, status: 'generating', progress: 5 });
    const started = Date.now();
    let output = null;
    while (Date.now() - started < (Number(entry.job && entry.job.timeoutSec) || this.variant(entry.job && entry.job.profile).timeoutSec || 1800) * 1000) {
      await new Promise((r) => setTimeout(r, Math.max(1000, Number(cfg.pollMs) || 2500)));
      const hist = await fetch(`${base}/history/${encodeURIComponent(entry.promptId)}`).then((r) => r.json()).catch(() => null);
      const item = hist && hist[entry.promptId];
      if (!item) {
        if (entry.canceled) throw new Error('Geração cancelada.');
        // Posição real na fila do ComfyUI (0 = rodando agora).
        const q = await fetch(`${base}/queue`).then((r) => r.json()).catch(() => null);
        let queuePos = 0;
        let queueTotal = 0;
        if (q) {
          const running = Array.isArray(q.queue_running) ? q.queue_running : [];
          const pending = Array.isArray(q.queue_pending) ? q.queue_pending : [];
          queueTotal = running.length + pending.length;
          const isRunning = running.some((it) => Array.isArray(it) && it[1] === entry.promptId);
          const idx = pending.findIndex((it) => Array.isArray(it) && it[1] === entry.promptId);
          queuePos = isRunning ? 0 : idx >= 0 ? idx + 1 : 0;
        }
        const pct = Math.min(90, 5 + Math.round(((Date.now() - started) / 60000) * 12));
        entry.progress = pct;
        entry.queuePos = queuePos;
        this.onEvent('videoai:progress', {
          id: entry.id, status: 'generating', progress: pct,
          elapsed: Math.round((Date.now() - started) / 1000), queuePos, queueTotal,
        });
        continue;
      }
      const st = item.status && item.status.status_str;
      if (st === 'error') throw new Error('ComfyUI falhou: ' + JSON.stringify(item.status).slice(0, 500));
      output = this.pickOutput(item);
      if (output) break;
    }
    if (!output) throw new Error('Tempo esgotado esperando o vídeo. Verifique o ComfyUI.');
    entry.status = 'downloading';
    this.onEvent('videoai:progress', { id: entry.id, status: 'downloading', progress: 95 });
    const url = `${base}/view?filename=${encodeURIComponent(output.filename)}&subfolder=${encodeURIComponent(output.subfolder || '')}&type=${encodeURIComponent(output.type || 'output')}`;
    let tmpDir;
    try { tmpDir = path.join(getPaths().tempDir, 'videoai'); } catch (e) { tmpDir = path.join(os.tmpdir(), 'vortexcut-videoai'); }
    ensureDir(tmpDir);
    const tmpFile = path.join(tmpDir, `${entry.id}.mp4`);
    await this.download(url, tmpFile, (done, total) => {
      this.onEvent('videoai:progress', { id: entry.id, status: 'downloading', progress: 95, done, total });
    });
    const imported = await this.project.importOne(tmpFile, { source: { provider: 'ltx', title: 'LTX-Video 2B', prompt: entry.job.prompt || '' } });
    const media = imported ? this.project.decorate(imported) : null;
    try { fs.unlinkSync(tmpFile); } catch (e) { /* noop */ }
    entry.status = 'done';
    entry.progress = 100;
    entry.media = media;
    await this.project.save().catch(() => {});
    this.onEvent('videoai:done', { id: entry.id, media, frames, seed });
  }

  pickOutput(item) {
    const outs = item.outputs || {};
    for (const node of Object.values(outs)) {
      for (const key of ['images', 'videos', 'gifs']) {
        const list = node && node[key];
        if (Array.isArray(list) && list.length) {
          const f = list[0];
          if (f && f.filename) return f;
        }
      }
    }
    return null;
  }

  cancel(id) {
    const entry = this.jobs.get(id);
    if (!entry) return false;
    entry.canceled = true;
    entry.status = 'canceled';
    // Se ainda está na fila, sai dela de vez.
    this.queue = this.queue.filter((e) => e.id !== id);
    this.onEvent('videoai:progress', { id: entry.id, status: 'canceled', progress: entry.progress || 0 });
    return true;
  }

  list() {
    return [...this.jobs.values()].map((j) => ({
      id: j.id, status: j.status, progress: j.progress, prompt: j.job.prompt,
      error: j.error || null, queuePos: j.queuePos || 0, media: j.media || null,
    }));
  }
}

module.exports = { VideoAiService, normalizeComfyUrl, isLocalComfyUrl };
