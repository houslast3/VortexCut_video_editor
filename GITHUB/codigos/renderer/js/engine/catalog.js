import { bus } from '../core/bus.js';
import { assignFaceIds } from './tracking-index.js';

/** Versão do catálogo em cache. Subir isto força refazer a análise. */
const CATALOG_VERSION = 8;

/** Caixa de rosto pequena demais é ruído do detector (não dá para desenhar). */
function validFace(b) {
  return !!b && Number.isFinite(b.x) && Number.isFinite(b.y)
    && Number(b.w) > 0.005 && Number(b.h) > 0.005;
}

/**
 * Catálogo automático por vídeo — apenas MediaPipe.
 *
 * Guarda os rostos (478 landmarks + pose 3D) de cada vídeo em
 * cache/auto/<mediaId>.json para os efeitos não precisarem detectar do zero.
 * A segmentação (fundo/pessoa) é gerada ao vivo pelo ImageSegmenter selfie.
 */
export class AutoCatalog {
  constructor(api, state, tracking, pool, registry) {
    this.api = api;
    this.state = state;
    this.tracking = tracking;
    this.pool = pool;
    this.registry = registry;
    this.queue = [];
    this.queued = new Set();
    this.running = false;
    this.catalogs = new Map();
  }

  status(mediaId) {
    const c = this.catalogs.get(mediaId);
    if (!c) return 'pending';
    return c.status || 'ready';
  }

  has(mediaId) { return this.catalogs.has(mediaId); }

  schedule(mediaId) {
    const media = this.state.media(mediaId);
    if (!media || media.kind !== 'video') return;
    if (!(Number(media.duration) > 0.2)) return;
    if (this.queued.has(mediaId) || this.catalogs.has(mediaId)) return;
    this.queued.add(mediaId);
    this.queue.push(mediaId);
    this.pump();
  }

  scheduleAll() {
    for (const m of this.state.project.media || []) if (m.kind === 'video') this.schedule(m.id);
  }

  async pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const mediaId = this.queue.shift();
        this.queued.delete(mediaId);
        if (this.catalogs.has(mediaId)) continue;
        await new Promise((r) => setTimeout(r, 900));
        try {
          await this.build(mediaId);
        } catch (e) {
          this.catalogs.set(mediaId, { mediaId, status: 'error', error: e.message });
          console.warn('[catalog]', mediaId, e.message);
        }
      }
    } finally {
      this.running = false;
    }
  }

  cacheName(mediaId) { return `catalog-${mediaId}`; }

  async build(mediaId) {
    const media = this.state.media(mediaId);
    if (!media) return;
    const duration = Math.max(0.5, Number(media.duration) || 5);
    let mc = {};
    try { const r = await this.api.models.config(); mc = (r && r.config) || {}; } catch (e) { mc = {}; }
    const catCfg = mc.catalog || {};
    const faceCfg = mc.face || {};
    let saved = null;
    try { saved = await this.api.auto.read(this.cacheName(mediaId)); } catch (e) { saved = null; }
    // v5: catálogos antigos foram gerados com numFaces=1 (só o primeiro rosto).
    // v6: os IDs eram o índice do MediaPipe, que muda de ordem a cada quadro —
    // o efeito pulava de um rosto para o outro.
    // v7: análise agora roda no FaceLandmarker em modo VÍDEO (rastreio entre
    // amostras) com fechamento de buracos curtos — sem o efeito piscando.
    // v8: extração rápida por FFmpeg realmente usa o modo VÍDEO (antes o
    // `useVideo` nem existia no escopo e a amostra era descartada em silêncio);
    // amostras vazias e rostos minúsculos são filtrados, e a taxa sobe para 15.
    if (saved && saved.version >= CATALOG_VERSION && saved.duration && Math.abs(saved.duration - duration) < 0.5) {
      this.adopt(saved);
      return;
    }
    this.catalogs.set(mediaId, { mediaId, status: 'building' });
    bus.emit('catalog:status', { mediaId, status: 'building' });
    const cat = {
      version: CATALOG_VERSION, mediaId, duration, width: media.width, height: media.height,
      faces: null, status: 'ready',
    };
    try {
      cat.faces = await this.detectFaces(media, duration, {
        fps: Number(catCfg.facesFps) || Number(faceCfg.catalogFps) || 15,
        maxFrames: Number(faceCfg.maxCatalogFrames) || 4800,
      });
    } catch (e) { console.warn('[catalog] faces', e.message); }
    this.adopt(cat);
    try { await this.api.auto.write(this.cacheName(mediaId), cat); } catch (e) { /* sem cache */ }
    bus.emit('catalog:status', { mediaId, status: 'ready', catalog: cat });
  }

  adopt(cat) {
    this.catalogs.set(cat.mediaId, { ...cat, status: 'ready' });
    if (cat.faces && cat.faces.frames && cat.faces.frames.length) {
      this.tracking.adoptFaceCatalog(cat.mediaId, cat.faces);
    }
  }

  async detectFaces(media, duration, opts = {}) {
    const src = this.pool.urlFor(media, false);
    if (!src) return null;
    // Modo VÍDEO: o MediaPipe mantém o rastreio entre amostras, o que reduz
    // muito as falhas de detecção e mantém a identidade dos rostos.
    let det = null;
    let useVideo = false;
    try { det = await this.tracking.ensureVideoFace('catalog'); } catch (e) { det = null; }
    if (det) useVideo = true;
    else {
      try { det = await this.tracking.ensureDetector('face'); } catch (e) { return null; }
    }
    if (!det) return null;
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    video.src = src;
    const ready = await new Promise((resolve) => {
      const t = setTimeout(() => resolve(false), 15000);
      video.addEventListener('loadeddata', () => { clearTimeout(t); resolve(true); }, { once: true });
      video.addEventListener('error', () => { clearTimeout(t); resolve(false); }, { once: true });
    });
    if (!ready) return null;
    const maxFrames = Math.max(24, Number(opts.maxFrames) || 4800);
    // 15 fps por padrão: o rastreio fica colado no rosto mesmo em movimento.
    const fps = Math.max(1, Math.min(Number(opts.fps) || 15, maxFrames / Math.max(1, duration)));
    const step = 1 / fps;

    // Caminho RÁPIDO: o FFmpeg decodifica o vídeo uma única vez e escreve os
    // quadros em sequência (sem seek). As posições ficam pré-calculadas aqui,
    // quando a cena entra na timeline — o render só lê o resultado.
    try {
      const source = media.path || media.src;
      if (source) {
        const extracted = await this.api.media.extractFrames({ file: source, fps, height: 480 });
        if (extracted && extracted.files && extracted.files.length) {
          const frames = await this.detectOnImages(det, extracted, media, useVideo);
          try { await this.api.media.cleanupFrames(extracted.dir); } catch (e) { /* noop */ }
          if (frames.length) return { frames: this.smoothFrames(frames), fps, width: media.width, height: media.height };
        }
      }
    } catch (e) {
      console.warn('[catalog] extração rápida indisponível, usando seek:', e.message);
    }
    const frames = [];
    let lastBoxes = [];
    const ids = { next: 0 };
    for (let t = 0; t < duration; t += step) {
      const ok = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve(false), 4000);
        const onSeek = () => { clearTimeout(timer); resolve(true); };
        video.addEventListener('seeked', onSeek, { once: true });
        try { video.currentTime = Math.min(t, Math.max(0, duration - 0.05)); } catch (e) { clearTimeout(timer); resolve(false); }
      });
      if (!ok) continue;
      try {
        const res = this.tracking.detectFaceFrame(det, useVideo, video);
        const aspect = (video.videoWidth || media.width || 1) / Math.max(1, video.videoHeight || media.height || 1);
        const boxes = res && res.faceLandmarks
          ? res.faceLandmarks.map((lms, i) => this.tracking.landmarksFace(
            lms, i, aspect,
            res.facialTransformationMatrixes && res.facialTransformationMatrixes[i],
            null,
            res.faceBlendshapes && res.faceBlendshapes[i],
          )).filter(validFace)
          : [];
        // Identidade presa ao ROSTO, não ao índice que o detector devolveu.
        assignFaceIds(boxes, lastBoxes, ids);
        lastBoxes = boxes;
        // Amostra vazia também entra no catálogo: é o que avisa o render que o
        // rosto saiu do enquadramento (sem isso sobrava um efeito fantasma).
        frames.push({ t: Math.min(t, duration), boxes });
      } catch (e) { /* frame ruim */ }
      await new Promise((r) => setTimeout(r, 0));
    }
    return { frames: this.smoothFrames(frames), fps, width: media.width, height: media.height };
  }

  /**
   * Detecta em imagens já extraídas (sem seek, uma por amostra).
   *
   * `useVideo` PRECISA vir por parâmetro: quando o detector é o FaceLandmarker
   * em modo VÍDEO, `detectFaceFrame` chama `detectForVideo` (com timestamp
   * monotônico) e o rastreio entre amostras mantém a identidade dos rostos.
   * A versão anterior referenciava uma variável inexistente aqui, o `catch`
   * engolia o erro e TODAS as amostras eram descartadas — o catálogo caía no
   * caminho lento (seek) sem ninguém perceber.
   */
  async detectOnImages(det, extracted, media, useVideo = false) {
    const frames = [];
    let lastBoxes = [];
    let loaded = 0;
    let failed = 0;
    let lastError = null;
    const ids = { next: 0 };
    for (const f of extracted.files) {
      const img = new Image();
      const ok = await new Promise((resolve) => {
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = f.url;
      });
      if (!ok) {
        // Mantém o instante na linha do tempo (sem rosto) para o índice não
        // inventar um buraco onde só faltou a imagem.
        frames.push({ t: f.t, boxes: [] });
        continue;
      }
      loaded++;
      try {
        const res = this.tracking.detectFaceFrame(det, useVideo, img);
        const aspect = (img.naturalWidth || media.width || 1) / Math.max(1, img.naturalHeight || media.height || 1);
        const boxes = res && res.faceLandmarks
          ? res.faceLandmarks.map((lms, i) => this.tracking.landmarksFace(
            lms, i, aspect,
            res.facialTransformationMatrixes && res.facialTransformationMatrixes[i],
            null,
            res.faceBlendshapes && res.faceBlendshapes[i],
          )).filter(validFace)
          : [];
        // Identidade presa ao ROSTO, não ao índice que o detector devolveu.
        assignFaceIds(boxes, lastBoxes, ids);
        lastBoxes = boxes;
        // Amostra vazia também entra: marca o instante em que o rosto saiu.
        frames.push({ t: f.t, boxes });
      } catch (e) {
        // Amostra ruim não pode sumir: o índice usa o tempo dela para fechar
        // buracos curtos em vez de esticar a amostra anterior até o fim.
        failed++;
        lastError = e;
        frames.push({ t: f.t, boxes: [] });
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    // Falha em TODAS as amostras não é "vídeo sem rosto": é o detector quebrado.
    // Sem este aviso o erro ficava invisível e o catálogo saía vazio.
    if (loaded && failed === loaded) {
      console.warn('[catalog] detecção falhou em todas as amostras:', lastError && lastError.message);
    }
    // Nenhuma imagem abriu: aí sim vale voltar para o caminho lento.
    return loaded ? frames : [];
  }

  /** Suaviza a trajetória (média móvel) sem perder a resposta dos gestos. */
  smoothFrames(frames) {
    if (frames.length > 2) {
      for (let i = 1; i < frames.length - 1; i++) {
        const prev = frames[i - 1];
        const next = frames[i + 1];
        const cur = frames[i];
        const ids = new Map((cur.boxes || []).map((b) => [b.id, b]));
        for (const a of prev.boxes || []) {
          const c = ids.get(a.id);
          if (!c) continue;
          const b = (next.boxes || []).find((o) => o.id === a.id);
          const kc = b ? 0.5 : 0.6;
          const ka = b ? 0.25 : 0.4;
          const kb = b ? 0.25 : 0;
          const other = b || a;
          c.x = c.x * kc + a.x * ka + other.x * kb;
          c.y = c.y * kc + a.y * ka + other.y * kb;
          c.w = c.w * kc + a.w * ka + other.w * kb;
          c.h = c.h * kc + a.h * ka + other.h * kb;
          if (c.features && a.features) c.features = this.tracking.lerpAny(a.features, c.features, 0.35);
        }
      }
    }
    return frames;
  }
}

export function initAutoCatalog(ctx) {
  const catalog = new AutoCatalog(ctx.api, ctx.state, ctx.tracking, ctx.pool, ctx.registry);
  ctx.catalog = catalog;
  catalog.scheduleAll();
  bus.on('catalog:ensure', (d) => { if (d && d.mediaId) catalog.schedule(d.mediaId); });
  bus.on('media:changed', () => catalog.scheduleAll());
  ctx.api.on('project:loaded', () => { catalog.catalogs.clear(); catalog.scheduleAll(); });
  return catalog;
}

