import { fitRect, clamp } from '../core/util.js';
import { bus } from '../core/bus.js';
import { anchorsFromMediaPipePose, attachTransform } from './pose-anchors.js';
import { buildFaceIndex, queryFaceIndex, assignFaceIds } from './tracking-index.js';

/**
 * Rastreio do VortexCut — 100% MediaPipe (+ Jeeliz para pose 3D da cabeça).
 *
 * - Rosto/mão: FaceLandmarker / HandLandmarker ao vivo no elemento de vídeo.
 * - Pose: PoseLandmarker (33 pontos) para prender mídia a mãos/cabeça.
 * - Fundo/pessoa: ImageSegmenter (selfie_segmenter) gera a máscara alfa real.
 * - Jeeliz: rotação 3D da cabeça (rx/ry/rz) usada pelos efeitos de warp.
 *
 * Não existe mais YOLO, caixas COCO nem segmentação por polígonos do YOLO.
 */
const DETECTORS = new Set(['face', 'hand', 'pose']);
const SEG_DEFAULTS = { threshold: 0.5, fps: 12, feather: 6 };

const assetUrl = (base, rel) => `${String(base || '').replace(/\/+$/, '')}/${String(rel || '').replace(/^\/+/, '')}`;
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-5, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class TrackingService {
  constructor(api, state, registry, pool, init) {
    this.offline = false;
    this.api = api;
    this.state = state;
    this.registry = registry;
    this.pool = pool;
    this.init = init;
    this.tv = null;
    this.fileset = null;
    this.detectors = { face: null, hand: null, pose: null };
    this.detectorLoading = {};
    this.segmenter = null;
    this.segmenterLoading = null;
    this.modelConfig = (init && init.modelConfig) || null;
    this.live = new Map();
    this.busy = new Set();
    this._segCache = new Map();
    this._faceCache = new Map();
    this._W = 960;
    this._H = 540;
    this._jz = null;
    this._jzLoading = null;
    this._jzEl = null;
    this._jzState = null;
    this._jzReady = false;
  }

  async ensureConfig() {
    if (this.modelConfig) return this.modelConfig;
    try {
      const r = await this.api.models.config();
      this.modelConfig = (r && r.config) || {};
    } catch (e) { this.modelConfig = {}; }
    return this.modelConfig;
  }

  async ensureLib() {
    if (this.tv) return this.tv;
    const base = this.init.paths.tasksVisionBase;
    if (!base) throw new Error('MediaPipe não encontrado (tasks-vision).');
    this.tv = await import(`${base}/vision_bundle.mjs`);
    return this.tv;
  }

  async ensureFileset() {
    if (this.fileset) return this.fileset;
    const tv = await this.ensureLib();
    const base = this.init.paths.mediapipeBase;
    if (!base) throw new Error('WASM do MediaPipe indisponível.');
    this.fileset = await tv.FilesetResolver.forVisionTasks(base.replace(/\/+$/, ''));
    return this.fileset;
  }

  async ensureDetector(kind) {
    if (!DETECTORS.has(kind)) throw new Error('Detector desconhecido: ' + kind);
    if (this.detectors[kind]) return this.detectors[kind];
    if (this.detectorLoading[kind]) return this.detectorLoading[kind];
    this.detectorLoading[kind] = (async () => {
      const mc = await this.ensureConfig();
      const tv = await this.ensureLib();
      const fileset = await this.ensureFileset();
      const model = await this.api.assets.ensureModel(kind);
      const delegate = (kind === 'face' ? mc.face && mc.face.delegate : kind === 'pose' ? mc.pose && mc.pose.delegate : 'GPU') || 'GPU';
      const baseOptions = { modelAssetPath: model.url, delegate };
      let opts;
      if (kind === 'face') {
        opts = {
          baseOptions, runningMode: 'IMAGE',
          numFaces: Math.max(1, Number(mc.face && mc.face.numFaces) || 8),
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: mc.face && mc.face.outputTransformationMatrix !== false,
          minFaceDetectionConfidence: num(mc.face && mc.face.minFaceDetectionConfidence, 0.5),
          minFacePresenceConfidence: num(mc.face && mc.face.minFacePresenceConfidence, 0.5),
          minTrackingConfidence: num(mc.face && mc.face.minTrackingConfidence, 0.5),
        };
      } else if (kind === 'hand') {
        opts = { baseOptions, runningMode: 'IMAGE', numHands: Math.max(1, Number(mc.face && mc.face.numHands) || 2) };
      } else {
        opts = {
          baseOptions, runningMode: 'IMAGE',
          numPoses: Math.max(1, Number(mc.pose && mc.pose.numPoses) || 2),
          minPoseDetectionConfidence: num(mc.pose && mc.pose.minDetectionConfidence, 0.5),
          minPosePresenceConfidence: num(mc.pose && mc.pose.minTrackingConfidence, 0.5),
        };
      }
      const create = async (o) => {
        if (kind === 'face') return tv.FaceLandmarker.createFromOptions(fileset, o);
        if (kind === 'hand') return tv.HandLandmarker.createFromOptions(fileset, o);
        return tv.PoseLandmarker.createFromOptions(fileset, o);
      };
      let det;
      try { det = await create(opts); } catch (e) {
        opts.baseOptions = { ...baseOptions, delegate: 'CPU' };
        det = await create(opts);
      }
      this.detectors[kind] = det;
      bus.emit('toast', { message: `Detector ${kind === 'face' ? 'de rosto' : kind === 'hand' ? 'de mão' : 'de pose'} pronto`, kind: 'success' });
      return det;
    })().finally(() => { this.detectorLoading[kind] = null; });
    return this.detectorLoading[kind];
  }

  /**
   * FaceLandmarker em modo VÍDEO, só para a detecção AO VIVO.
   *
   * Em modo IMAGE cada quadro é independente: o detector devolve os rostos em
   * ordem arbitrária e é aí que um objeto "anda" de um rosto para o outro. Em
   * modo VIDEO o MediaPipe mantém o rastreio entre quadros, então a ordem (e a
   * identidade) dos rostos se mantém estável.
   */
  /** Timestamp monotônico (obrigatório no modo VIDEO), separado por instância. */
  stampFor(key) {
    if (!this._vtsMap) this._vtsMap = new Map();
    const next = Math.max((this._vtsMap.get(key) || 0) + 1, Math.round(performance.now()));
    this._vtsMap.set(key, next);
    return next;
  }

  /** Detecta um quadro; usa o modo VIDEO quando o detector suporta. */
  detectFaceFrame(det, useVideo, el) {
    if (!det || !el) return null;
    if (!useVideo || typeof det.detectForVideo !== 'function') return det.detect(el);
    return det.detectForVideo(el, this.stampFor('catalog'));
  }

  /**
   * Instâncias de FaceLandmarker em modo VÍDEO. `which` = 'live' (preview) ou
   * 'catalog' (análise do vídeo inteiro). São separadas porque cada uma tem seu
   * próprio estado de rastreio e a linha do tempo dos timestamps.
   */
  async ensureVideoFace(which = 'live') {
    const key = which === 'catalog' ? 'faceCatalog' : 'faceVideo';
    if (this.detectors[key]) return this.detectors[key];
    if (!this._faceVideoLoading) this._faceVideoLoading = {};
    if (this._faceVideoLoading[key]) return this._faceVideoLoading[key];
    this._faceVideoLoading[key] = (async () => {
      const mc = await this.ensureConfig();
      const tv = await this.ensureLib();
      const fileset = await this.ensureFileset();
      const model = await this.api.assets.ensureModel('face');
      const delegate = (mc.face && mc.face.delegate) || 'GPU';
      const opts = {
        baseOptions: { modelAssetPath: model.url, delegate },
        runningMode: 'VIDEO',
        numFaces: Math.max(1, Number(mc.face && mc.face.numFaces) || 8),
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: mc.face && mc.face.outputTransformationMatrix !== false,
        minFaceDetectionConfidence: num(mc.face && mc.face.minFaceDetectionConfidence, 0.4),
        minFacePresenceConfidence: num(mc.face && mc.face.minFacePresenceConfidence, 0.4),
        minTrackingConfidence: num(mc.face && mc.face.minTrackingConfidence, 0.4),
      };
      const create = (o) => tv.FaceLandmarker.createFromOptions(fileset, o);
      let det;
      try { det = await create(opts); } catch (e) {
        det = await create({ ...opts, baseOptions: { ...opts.baseOptions, delegate: 'CPU' } });
      }
      this.detectors[key] = det;
      return det;
    })().catch(() => null).finally(() => { delete this._faceVideoLoading[key]; });
    return this._faceVideoLoading[key];
  }

  /* ------------------------- segmentação (selfie) ------------------------- */

  async ensureSegmenter() {
    if (this.segmenter) return this.segmenter;
    if (this.segmenterLoading) return this.segmenterLoading;
    this.segmenterLoading = (async () => {
      const mc = await this.ensureConfig();
      const tv = await this.ensureLib();
      const fileset = await this.ensureFileset();
      const model = await this.api.assets.ensureModel('selfie');
      const delegate = (mc.selfie && mc.selfie.delegate) || 'GPU';
      const create = (del) => tv.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: model.url, delegate: del },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      let seg;
      try { seg = await create(delegate); } catch (e) { seg = await create('CPU'); }
      this.segmenter = seg;
      return seg;
    })().finally(() => { this.segmenterLoading = null; });
    return this.segmenterLoading;
  }

  /**
   * Máscara alfa da pessoa (branco = pessoa) em resolução nativa do modelo.
   * O compositor escala e aplica blur (feather) na hora de recortar.
   */
  async segment(el, opts = {}) {
    if (!el) return null;
    if (el.readyState != null && el.readyState < 2) return null;
    const mc = await this.ensureConfig();
    const cfg = { ...SEG_DEFAULTS, ...(mc.segmentation || {}), ...(mc.selfie || {}) };
    const fps = Math.max(1, num(opts.fps, cfg.maskFps || cfg.fps || 12));
    const bucket = Math.round(num(opts.time, 0) * fps);
    const key = `${opts.mediaId || 'el'}:${bucket}`;
    const hit = this._segCache.get(key);
    if (hit) return hit;
    let seg;
    try { seg = await this.ensureSegmenter(); } catch (e) { return null; }
    let res;
    try { res = seg.segment(el); } catch (e) { return null; }
    if (!res) return null;
    let values = null;
    let w = 0;
    let h = 0;
    try {
      const conf = res.confidenceMasks && res.confidenceMasks[0];
      const cat = res.categoryMasks && res.categoryMasks[0];
      if (conf && typeof conf.getAsFloat32Array === 'function') {
        values = conf.getAsFloat32Array();
        w = conf.width; h = conf.height;
      } else if (cat && typeof cat.getAsUint8Array === 'function') {
        values = cat.getAsUint8Array();
        w = cat.width; h = cat.height;
      }
    } finally {
      if (res.close) { try { res.close(); } catch (e) { /* noop */ } }
    }
    if (!values || !w || !h) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const cx = canvas.getContext('2d');
    const img = cx.createImageData(w, h);
    const soft = Math.max(0.01, num(cfg.edgeSoftness, 0.08));
    const thr = num(opts.threshold, cfg.threshold || 0.5);
    const d = img.data;
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      const a = values instanceof Uint8Array
        ? (v > 0 ? 1 : 0)
        : smoothstep(thr - soft, thr + soft, v);
      const j = i * 4;
      d[j] = 255; d[j + 1] = 255; d[j + 2] = 255; d[j + 3] = Math.round(a * 255);
    }
    cx.putImageData(img, 0, 0);
    this._segCache.set(key, canvas);
    if (this._segCache.size > 90) {
      const first = this._segCache.keys().next().value;
      this._segCache.delete(first);
    }
    return canvas;
  }

  /* ------------------------------- Jeeliz ------------------------------- */

  /** Pose 3D da cabeça via Jeeliz (rx=inclinação, ry=giro, rz=rolagem). */
  async ensureJeeliz(el) {
    const mc = await this.ensureConfig();
    if (!(mc.jeeliz && mc.jeeliz.enabled)) return null;
    if (!this._jz && !this._jzLoading) {
      this._jzLoading = (async () => {
        const base = this.init.paths.assetsBase;
        if (!base) return null;
        const mod = await import(assetUrl(base, 'vendor/jeeliz/jeelizFaceFilter.moduleES6.js'));
        const J = mod && mod.default;
        if (!J) return null;
        const canvas = document.createElement('canvas');
        canvas.width = 64; canvas.height = 64;
        J.init({
          canvas,
          NNCPath: assetUrl(base, 'vendor/jeeliz') + '/',
          videoSettings: { videoElement: el, flipX: true },
          stabilizationSettings: mc.jeeliz.stabilization || undefined,
          callbackReady: (err) => { if (!err) this._jzReady = true; },
          callbackTrack: (s) => {
            if (s && !Array.isArray(s)) this._jzState = { ...s, at: performance.now() };
          },
        });
        this._jz = J;
        return J;
      })().catch(() => null).finally(() => { this._jzLoading = null; });
    }
    const J = this._jz || await this._jzLoading;
    if (J && this._jzEl !== el) {
      this._jzEl = el;
      try { J.update_videoElement(el); } catch (e) { /* ignora */ }
    }
    return J;
  }

  jeelizHead(maxAge = 400) {
    const s = this._jzState;
    if (!s || !s.detected) return null;
    if (performance.now() - s.at > maxAge) return null;
    return { x: num(s.x), y: num(s.y), scale: num(s.s), pitch: num(s.rx), yaw: num(s.ry), roll: num(s.rz), source: 'jeeliz' };
  }

  /* ------------------------------ detecção ------------------------------ */

  /** Define o modo offline (render): nunca dispara inferência ao vivo. */
  setOffline(v) { this.offline = !!v; }

  liveBoxes(detector, clip) {
    const rec = this.live.get(`${detector}:${clip.id}`);
    if (!rec || !rec.boxes) return [];
    // 2,2 s: com dois ou mais rostos o MediaPipe pode levar mais de 1 s entre
    // inferências. O limite antigo (1,5 s) fazia o efeito sumir no meio.
    if (performance.now() - rec.at > 2200) return [];
    return rec.boxes;
  }

  facesForClip(clip, opts = {}) {
    const target = this.resolveTargetClip(clip, (clip && clip.tracking) || {}, this.state.playhead);
    if (!target) return [];
    const detector = opts.detector || 'face';
    const mediaTime = this.mediaTimeFor(target, this.state.playhead);
    let boxes = detector === 'face' ? this.faceCatalogBoxes(target.mediaId, mediaTime) : null;
    if (!boxes || !boxes.length) {
      const comp = opts.compositor || this._compositor;
      if (!comp) return [];
      this.detectLive(detector, target, comp);
      boxes = this.liveBoxes(detector, target);
    }
    return (boxes || []).map((b) => ({ id: b.id, name: detector === 'face' ? `rosto ${b.id + 1}` : `mão ${b.id + 1}`, x: b.x, y: b.y, w: b.w, h: b.h }));
  }

  adoptFaceCatalog(mediaId, faces) {
    if (!this.faceCatalogs) this.faceCatalogs = new Map();
    if (!faces || !Array.isArray(faces.frames) || !faces.frames.length) return;
    // Índice montado UMA vez: o render depois só consulta posição pronta.
    const index = faces.index || buildFaceIndex(faces);
    this.faceCatalogs.set(mediaId, { ...faces, index });
    if (this._boxCache) this._boxCache.clear();
  }

  /** Interpola números/objetos/arrays (usado entre quadros do catálogo). */
  lerpAny(a, b, k) {
    if (a == null) return b;
    if (b == null) return a;
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
      return a.map((v, i) => this.lerpAny(v, b[i], k));
    }
    if (typeof a === 'object' && typeof b === 'object') {
      const out = { ...b };
      for (const key of Object.keys(a)) if (key in b) out[key] = this.lerpAny(a[key], b[key], k);
      return out;
    }
    if (typeof a === 'boolean' || typeof b === 'boolean') return k >= 0.5 ? b : a;
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na + (nb - na) * k;
    return b;
  }

  /**
   * Rostos do catálogo INTERPOLADOS no tempo do clipe. Sem detectar de novo:
   * é isto que faz o efeito ficar colado no rosto quadro a quadro, inclusive
   * no render offline (60 fps a partir de amostras de 8 fps).
   */
  faceCatalogBoxes(mediaId, mediaTime) {
    if (!this.faceCatalogs) return null;
    const cat = this.faceCatalogs.get(mediaId);
    if (!cat || !cat.frames || !cat.frames.length) return null;
    if (!cat.index) cat.index = buildFaceIndex(cat);
    return queryFaceIndex(cat.index, mediaTime);
  }

  /** Versão antiga (varredura linear), mantida só como referência de teste. */
  faceCatalogBoxesSlow(mediaId, mediaTime) {
    if (!this.faceCatalogs) return null;
    const cat = this.faceCatalogs.get(mediaId);
    if (!cat || !cat.frames || !cat.frames.length) return null;
    const frames = cat.frames;
    let lo = -1;
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].t <= mediaTime + 1e-6) lo = i;
      else break;
    }
    const A = lo >= 0 ? frames[lo] : frames[0];
    const B = frames[Math.min(frames.length - 1, lo + 1)] || A;
    const nearest = Math.abs(A.t - mediaTime) <= Math.abs(B.t - mediaTime) ? A : B;
    if (Math.abs(nearest.t - mediaTime) > 2.5) return null;
    const span = Math.max(1e-4, B.t - A.t);
    const k = A === B ? 0 : Math.max(0, Math.min(1, (mediaTime - A.t) / span));
    const next = new Map((B.boxes || []).map((b) => [b.id, b]));
    const out = [];
    for (const a of A.boxes || []) {
      const b = next.get(a.id);
      if (!b) { out.push({ ...a }); continue; }
      out.push({
        id: a.id,
        name: a.name || b.name,
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k,
        w: a.w + (b.w - a.w) * k,
        h: a.h + (b.h - a.h) * k,
        features: a.features && b.features ? this.lerpAny(a.features, b.features, k) : (a.features || b.features),
      });
    }
    return out;
  }

  async detectLive(detector, clip, compositor) {
    if (this.offline) return;
    const key = `${detector}:${clip.id}`;
    if (this.busy.has(key)) return;
    const rec = this.live.get(key);
    // 70 ms (~14 fps): o efeito acompanha o rosto sem esperar 110 ms entre
    // inferências. O `busy` continua impedindo duas inferências ao mesmo tempo.
    if (rec && performance.now() - rec.at < 70) return;
    const poolRec = compositor.pool.ensure(clip);
    if (!poolRec) return;
    const el = poolRec.el;
    if (poolRec.kind === 'video' && el.readyState < 2) return;
    this.busy.add(key);
    try {
      // Jeeliz roda em paralelo (não bloqueia) e enriquece o rosto com pose 3D.
      if (detector === 'face') this.ensureJeeliz(el).catch(() => {});
      let res = null;
      if (detector === 'face') {
        const vdet = await this.ensureVideoFace('live');
        if (vdet) {
          try {
            res = vdet.detectForVideo(el, this.stampFor('live'));
          } catch (e) {
            // Elemento/timestamp recusado: volta para o detector de imagem.
            this.detectors.faceVideo = null;
            res = null;
          }
        }
      }
      if (!res) {
        const det = await this.ensureDetector(detector);
        if (!det) return;
        res = det.detect(el);
      }
      let boxes = [];
      const aspect = (el.videoWidth || el.width || 1) / Math.max(1, el.videoHeight || el.height || 1);
      if (detector === 'face' && res.faceLandmarks) {
        boxes = res.faceLandmarks.map((lms, idx) => {
          const matrix = res.facialTransformationMatrixes && res.facialTransformationMatrixes[idx];
          const bs = res.faceBlendshapes && res.faceBlendshapes[idx];
          return this.landmarksFace(lms, idx, aspect, matrix, this.jeelizHead(), bs);
        }).filter(Boolean);
      } else if (detector === 'hand' && res.landmarks) {
        boxes = res.landmarks.map((lms, idx) => this.landmarksBox(lms, idx));
      } else if (detector === 'pose' && res.landmarks) {
        boxes = res.landmarks.map((lms, idx) => this.poseBox(lms, idx)).filter(Boolean);
      }
      const prev = this.live.get(key);
      const old = prev && performance.now() - prev.at < 2000 ? prev.boxes : [];
      // Mesmo casamento um-para-um do catálogo: o índice do MediaPipe muda de
      // ordem a cada quadro e fazia os rostos trocarem de ID ao vivo também.
      if (!this._faceIds) this._faceIds = { next: 0 };
      assignFaceIds(boxes, old, this._faceIds);
      for (const b of boxes) {
        const match = old.find((o) => o.id === b.id);
        if (match) {
          b.x = match.x * 0.35 + b.x * 0.65;
          b.y = match.y * 0.35 + b.y * 0.65;
          b.w = match.w * 0.35 + b.w * 0.65;
          b.h = match.h * 0.35 + b.h * 0.65;
          if (b.features && match.features) b.features = this.blendFeatures(match.features, b.features, 0.45);
        }
      }
      this.live.set(key, { at: performance.now(), boxes });
    } catch (e) {
      if (!this._errShown || performance.now() - this._errShown > 8000) {
        this._errShown = performance.now();
        console.warn('[tracking] detector', detector, e.message);
      }
    } finally {
      this.busy.delete(key);
    }
  }

  /** Caixa + âncoras de uma pessoa do MediaPipe Pose (33 pontos). */
  poseBox(lms, idx) {
    const anchors = anchorsFromMediaPipePose(lms);
    const pts = Object.values(anchors).filter(Boolean);
    if (pts.length < 3) return null;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return {
      id: idx, x, y, w: Math.max(0.02, Math.max(...xs) - x), h: Math.max(0.02, Math.max(...ys) - y),
      name: 'pessoa', anchors,
    };
  }

  /** Mistura traços (olhos/boca/nariz) de duas detecções para suavizar. */
  blendFeatures(a, b, k = 0.5) {
    if (!a || !b) return b || a;
    const mix = (p, q) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
    const out = { ...b };
    if (a.eyes && b.eyes && a.eyes.length === b.eyes.length) {
      out.eyes = b.eyes.map((e, i) => ({ ...e, ...mix(a.eyes[i], e), rx: a.eyes[i].rx + (e.rx - a.eyes[i].rx) * k, ry: a.eyes[i].ry + (e.ry - a.eyes[i].ry) * k }));
    }
    if (a.mouth && b.mouth) {
      out.mouth = { ...b.mouth, ...mix(a.mouth, b.mouth), w: a.mouth.w + (b.mouth.w - a.mouth.w) * k, h: a.mouth.h + (b.mouth.h - a.mouth.h) * k };
      out.mouth.open = (Number(a.mouth.open) || 0) + ((Number(b.mouth.open) || 0) - (Number(a.mouth.open) || 0)) * k;
      out.mouth.smile = (Number(a.mouth.smile) || 0) + ((Number(b.mouth.smile) || 0) - (Number(a.mouth.smile) || 0)) * k;
      if (a.mouth.points && b.mouth.points && a.mouth.points.length === b.mouth.points.length) {
        out.mouth.points = b.mouth.points.map((p, i) => mix(a.mouth.points[i], p));
      }
    }
    if (a.nose && b.nose) out.nose = mix(a.nose, b.nose);
    // O contorno do rosto e as partes também precisam acompanhar: antes o
    // `oval` ficava parado na amostra antiga enquanto a caixa andava, e a
    // máscara/contorno "descolava" do rosto em movimento.
    for (const key of ['oval', 'face', 'hair']) {
      const av = a[key];
      const bv = b[key];
      if (!Array.isArray(av) || !Array.isArray(bv) || av.length !== bv.length) continue;
      if (Array.isArray(av[0])) {
        out[key] = bv.map((p, i) => (Array.isArray(p) && Array.isArray(av[i])
          ? [av[i][0] + (p[0] - av[i][0]) * k, av[i][1] + (p[1] - av[i][1]) * k]
          : p));
      }
    }
    if (a.parts && b.parts) out.parts = this.lerpAny(a.parts, b.parts, k);
    if (a.metrics && b.metrics) {
      out.metrics = { ...b.metrics };
      for (const key of Object.keys(b.metrics)) {
        if (Number.isFinite(Number(a.metrics[key])) && Number.isFinite(Number(b.metrics[key]))) {
          out.metrics[key] = Number(a.metrics[key]) + (Number(b.metrics[key]) - Number(a.metrics[key])) * k;
        }
      }
    }
    if (a.head3d && b.head3d) {
      out.head3d = { ...b.head3d };
      for (const key of ['yaw', 'pitch', 'roll']) {
        if (Number.isFinite(Number(a.head3d[key])) && Number.isFinite(Number(b.head3d[key]))) {
          out.head3d[key] = Number(a.head3d[key]) + (Number(b.head3d[key]) - Number(a.head3d[key])) * k;
        }
      }
    }
    return out;
  }

  /** Extrai yaw/pitch/roll de uma matriz 4x4 do FaceLandmarker. */
  matrixPose(matrix) {
    const data = matrix && (matrix.data || matrix);
    if (!data || data.length < 16) return null;
    // Matriz em ordem de coluna (column-major).
    const m00 = data[0], m01 = data[4], m02 = data[8];
    const m10 = data[1], m11 = data[5], m12 = data[9];
    const m20 = data[2], m21 = data[6], m22 = data[10];
    const pitch = Math.atan2(-m21, Math.sqrt(m10 * m10 + m20 * m20 + 1e-9));
    const yaw = Math.atan2(m20, m22);
    const roll = Math.atan2(m10, m11);
    void m00; void m01; void m02; void m12;
    return { pitch, yaw, roll, z: Number(data[14]) || 0, source: 'mediapipe' };
  }

  /**
   * Rosto a partir dos 478 landmarks do MediaPipe. Guarda olhos, boca, nariz,
   * contorno e a pose 3D (yaw/pitch/roll) para os efeitos acompanharem a cabeça.
   */
  landmarksFace(lms, idx, aspect = 1, matrix = null, jeeliz = null, blendshapes = null) {
    if (!Array.isArray(lms) || lms.length < 100) return null;
    const box = this.landmarksBox(lms, idx);
    // Rosto minúsculo (ou caixa inválida) é falso positivo do detector. Antes
    // ele entrava no catálogo com w/h negativos e quebrava os efeitos.
    if (!box || !(box.w > 0.005) || !(box.h > 0.005)) return null;
    const bw = Math.max(1e-4, box.w);
    const bh = Math.max(1e-4, box.h);
    const rel = (p) => ({ x: (p.x - box.x) / bw, y: (p.y - box.y) / bh });
    const pick = (ids) => ids.map((i) => lms[i]).filter(Boolean).map(rel);
    const bounds = (pts) => {
      if (!pts.length) return { x: 0, y: 0, w: 1, h: 1 };
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    };
    const dist = (a, b) => (a && b ? Math.hypot((a.x - b.x) * aspect, a.y - b.y) : 0);
    const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const eyeRset = [33, 7, 163, 144, 145, 153, 154, 155, 133];
    const eyeLset = [263, 249, 390, 373, 374, 380, 381, 382, 362];
    const mouthPts = pick([61, 291, 13, 14, 78, 308, 82, 312, 87, 317, 0, 17]);
    const nose = pick([1, 2, 98, 327, 168, 6, 197, 195]);
    const eyeR = pick(eyeRset);
    const eyeL = pick(eyeLset);
    const ebR = bounds(eyeR);
    const ebL = bounds(eyeL);
    const mb = bounds(mouthPts);
    const nb = bounds(nose);
    const ovalIds = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
    const oval = pick(ovalIds);
    const face = bounds(pick([10, 152, 234, 454, 127, 356]));
    const ear = (set) => {
      const a = lms[set[0]];
      const b = lms[set[8]];
      const p1 = lms[set[1]];
      const p2 = lms[set[2]];
      const p3 = lms[set[3]];
      const p4 = lms[set[4]];
      const p5 = lms[set[5]];
      const p6 = lms[set[6]];
      const p7 = lms[set[7]];
      const w = Math.max(1e-5, dist(a, b));
      return ((dist(p2, p7) + dist(p3, p6) + dist(p1, p5)) / 2) / w;
    };
    const openR = clamp01(ear(eyeRset) / 0.34);
    const openL = clamp01(ear(eyeLset) / 0.34);
    const browR = pick([70, 63, 105, 66, 107]);
    const browL = pick([336, 296, 334, 293, 300]);
    const bbR = bounds(browR);
    const bbL = bounds(browL);
    const browY = Math.min(bbR.y + bbR.h, bbL.y + bbL.h);
    const mouthLoop = pick([61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]);
    const eyeLoopR = pick([33, 7, 163, 144, 145, 153, 154, 155, 133]);
    const eyeLoopL = pick([263, 249, 390, 373, 374, 380, 381, 382, 362]);
    const up = lms[13];
    const low = lms[14];
    const cornerA = lms[61];
    const cornerB = lms[291];
    const mouthW = Math.max(1e-5, dist(cornerA, cornerB));
    const gap = dist(up, low);
    const open = clamp01(gap / Math.max(mouthW * 0.62, 1e-5));
    const centerY = ((up && up.y) + (low && low.y)) / 2;
    const cornerY = ((cornerA && cornerA.y) + (cornerB && cornerB.y)) / 2;
    const smile = clamp01((centerY - cornerY) / Math.max(0.012, mb.h * 0.7));
    const eyeMid = (() => {
      const a = lms[33];
      const b = lms[263];
      return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
    })();
    const eyeDist = Math.max(1e-5, dist(lms[33], lms[263]));
    const noseTip = lms[1];
    const yaw2d = noseTip && eyeMid ? clamp01(Math.abs((noseTip.x * aspect - eyeMid.x * aspect) / eyeDist) * 2) * Math.sign(noseTip.x - eyeMid.x) : 0;
    // Pose 3D: Jeeliz (quando pronto) tem prioridade; senão a matriz do MediaPipe.
    const pose = jeeliz || this.matrixPose(matrix) || null;
    const yaw = pose ? clamp(pose.yaw, -1.2, 1.2) : yaw2d;
    const pitch = pose ? clamp(pose.pitch, -1, 1) : 0;
    const roll = pose ? clamp(pose.roll, -1.2, 1.2) : 0;
    const hairline = Math.max(0.14, Math.min(0.62, browY - 0.04));
    const hair = [
      [-0.1, -0.16], [0.5, -0.24], [1.1, -0.16], [1.12, hairline + 0.05],
      [0.9, hairline - 0.02], [0.7, hairline + 0.02], [0.5, hairline - 0.04], [0.3, hairline + 0.02], [0.1, hairline - 0.02], [-0.1, hairline + 0.05],
    ];
    // Blendshapes do MediaPipe: boca/sorriso/piscada reais, sem depender só
    // da geometria dos landmarks (é o que dá a precisão de filtro TikTok).
    const bs = {};
    if (Array.isArray(blendshapes)) {
      for (const c of blendshapes) {
        if (!c || !c.categoryName) continue;
        bs[c.categoryName] = Math.max(0, Math.min(1, Number(c.score) || 0));
      }
    }
    const hasBS = Object.keys(bs).length > 0;
    const bsMouth = hasBS && bs.jawOpen != null ? clamp01(bs.jawOpen) : open;
    const bsSmile = hasBS && (bs.mouthSmileLeft != null || bs.mouthSmileRight != null)
      ? clamp01(((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) / 2) : smile;
    const blinkL = hasBS && bs.eyeBlinkLeft != null ? clamp01(bs.eyeBlinkLeft) : 1 - openL;
    const blinkR = hasBS && bs.eyeBlinkRight != null ? clamp01(bs.eyeBlinkRight) : 1 - openR;
    const metrics = {
      mouthOpen: bsMouth,
      smile: bsSmile,
      eyeLeftOpen: clamp01(1 - blinkL),
      eyeRightOpen: clamp01(1 - blinkR),
      eyesOpen: clamp01(1 - Math.max(blinkL, blinkR)),
      blink: clamp01(Math.max(blinkL, blinkR)),
      browRaise: clamp01(((bs.browInnerUp || 0) + (bs.browOuterUpLeft || 0) + (bs.browOuterUpRight || 0)) / 3),
      squint: clamp01(((bs.cheekSquintLeft || 0) + (bs.cheekSquintRight || 0)) / 2),
      headYaw: yaw,
      headPitch: pitch,
      headRoll: roll,
    };
    const head3d = {
      yaw, pitch, roll,
      z: pose ? num(pose.z) : 0,
      scale: pose && pose.scale != null ? num(pose.scale, 1) : 1,
      source: pose ? pose.source : 'landmarks',
    };
    const features = {
      eyes: [
        { x: ebR.x + ebR.w / 2, y: ebR.y + ebR.h / 2, rx: Math.max(0.02, ebR.w * 0.75), ry: Math.max(0.02, ebR.h * 0.85), angle: 0, open: openR, closed: openR < 0.35, loop: eyeLoopR.map((p) => [p.x, p.y]), brow: bbR },
        { x: ebL.x + ebL.w / 2, y: ebL.y + ebL.h / 2, rx: Math.max(0.02, ebL.w * 0.75), ry: Math.max(0.02, ebL.h * 0.85), angle: 0, open: openL, closed: openL < 0.35, loop: eyeLoopL.map((p) => [p.x, p.y]), brow: bbL },
      ],
      mouth: { x: mb.x + mb.w / 2, y: mb.y + mb.h / 2, w: Math.max(0.02, mb.w), h: Math.max(0.01, mb.h), points: mouthPts.map((p) => [p.x, p.y]), loop: mouthLoop.map((p) => [p.x, p.y]), inner: pick([78, 82, 87, 312, 317, 308, 13, 14]).map((p) => [p.x, p.y]), open: bsMouth, smile: bsSmile },
      nose: { x: nb.x + nb.w / 2, y: nb.y + nb.h / 2, tip: rel(noseTip || nb) },
      face,
      oval: oval.map((p) => [p.x, p.y]),
      head: { x: -0.08, y: -0.16, w: 1.16, h: 1.2, roll, yaw, pitch },
      head3d,
      parts: {
        face: oval.map((p) => [p.x, p.y]),
        skin: { outer: oval.map((p) => [p.x, p.y]), holes: [eyeLoopR.map((p) => [p.x, p.y]), eyeLoopL.map((p) => [p.x, p.y]), mouthLoop.map((p) => [p.x, p.y])] },
        eyes: [eyeLoopR.map((p) => [p.x, p.y]), eyeLoopL.map((p) => [p.x, p.y])],
        brows: [browR.map((p) => [p.x, p.y]), browL.map((p) => [p.x, p.y])],
        mouth: mouthLoop.map((p) => [p.x, p.y]),
        hair,
        head: [[-0.08, -0.16], [1.08, -0.16], [1.08, 1.04], [-0.08, 1.04]],
      },
      metrics,
      blendshapes: bs,
    };
    return { ...box, name: 'rosto', features };
  }

  landmarksBox(lms, idx) {
    if (!Array.isArray(lms) || !lms.length) return null;
    let minX = 1, minY = 1, maxX = 0, maxY = 0;
    let n = 0;
    for (const p of lms) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
      n++;
    }
    if (!n || maxX <= minX || maxY <= minY) return null;
    const padX = (maxX - minX) * 0.12;
    const padY = (maxY - minY) * 0.16;
    return { id: idx, x: minX - padX, y: minY - padY, w: (maxX - minX) + padX * 2, h: (maxY - minY) + padY * 2 };
  }

  iou(a, b) {
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.w, b.x + b.w);
    const y2 = Math.min(a.y + a.h, b.y + b.h);
    const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
    const ua = a.w * a.h + b.w * b.h - inter;
    return ua > 0 ? inter / ua : 0;
  }

  /* --------------------------- caixas e máscaras --------------------------- */

  effectRects(clip, time, compositor, opts = {}) {
    if (!clip) return [];
    const mod = this.registry.get(clip.effectId || clip.lutId);
    const tcfg = (mod && mod.tracking) || {};
    const cfg = clip.tracking || {};
    const detector = cfg.type || tcfg.detector;
    if (!detector || detector === 'selfie') return [];
    const target = this.resolveTargetClip(clip, cfg, time);
    if (!target) return [];
    const mediaTime = this.mediaTimeFor(target, time);
    if (detector === 'face' || detector === 'hand' || detector === 'pose') {
      let boxes = this._facesFor(clip, detector, target, mediaTime, compositor).map((b) => ({ ...b }));
      const disabled = cfg.faceDisabled || clip.faceDisabled || [];
      const allowed = cfg.faceIds || clip.faceIds;
      boxes = boxes.filter((b) => !disabled.includes(b.id) && (!allowed || !allowed.length || allowed.includes(b.id)));
      boxes = boxes.slice(0, detector === 'hand' ? 2 : detector === 'pose' ? 2 : 8);
      const off = cfg.detectOffset || clip.detectOffset || {};
      const dx = Number(off.x) || 0;
      const dy = Number(off.y) || 0;
      const sc = Math.max(0.2, Number(off.scale) || 1);
      return boxes.map((b) => {
        const r = this.mapBoxToCanvas(b, target, compositor.W, compositor.H, opts);
        if (!r) return null;
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        const w = r.w * sc;
        const h = r.h * sc;
        return { ...r, x: cx - w / 2 + dx, y: cy - h / 2 + dy, w, h, id: b.id, features: b.features ? { ...b.features } : null };
      }).filter(Boolean);
    }
    if (detector === 'skin') {
      const box = this.skinBox(target, compositor);
      if (!box) return [];
      const r = this.mapBoxToCanvas(box, target, compositor.W, compositor.H, opts);
      return r ? [r] : [];
    }
    return [];
  }

  _facesFor(clip, detector, target, mediaTime, compositor) {
    const ck = `${detector}:${clip.id}`;
    let boxes = null;
    // 1º: catálogo do vídeo (análise feita uma única vez), interpolado.
    if (detector === 'face') {
      const cat = this.faceCatalogs && this.faceCatalogs.get(target.mediaId);
      if (cat) {
        // Vários efeitos no mesmo quadro compartilham a mesma consulta.
        if (!this._boxCache) this._boxCache = new Map();
        const frameKey = Math.round(mediaTime * Math.max(1, Number(this.state.fps) || 30));
        const key = `${target.mediaId}:${frameKey}`;
        const hit = this._boxCache.get(key);
        if (hit) return hit;
        const out = this.faceCatalogBoxes(target.mediaId, mediaTime) || [];
        if (this._boxCache.size > 240) this._boxCache.clear();
        this._boxCache.set(key, out);
        return out;
      }
      if (this.offline) return [];
    }
    // Sem catálogo (ainda analisando): detecção ao vivo limitada, só no preview.
    if (compositor) this.detectLive(detector, target, compositor);
    boxes = this.liveBoxes(detector, target);
    if (!this._faceCache) this._faceCache = new Map();
    if (boxes.length) {
      this._faceCache.set(ck, { at: performance.now(), boxes: boxes.map((b) => ({ ...b })) });
    } else {
      const prev = this._faceCache.get(ck);
      if (prev && performance.now() - prev.at < 1200) boxes = prev.boxes.map((b) => ({ ...b }));
    }
    return boxes || [];
  }

  async ensureForEffect(clip) {
    if (!clip || !clip.tracking) return null;
    const cfg = clip.tracking;
    if (cfg.type === 'selfie' || (cfg.useSegmentation && !cfg.type)) { this.ensureSegmenter().catch(() => {}); return null; }
    if (DETECTORS.has(cfg.type)) { this.ensureDetector(cfg.type).catch(() => {}); return null; }
    return null;
  }

  /** Recorta a máscara da pessoa de um clipe de vídeo (autoSubject). */
  async autoSubjectMask(clip, time) {
    if (!clip || !clip.mediaId) return null;
    const comp = this._compositor;
    if (!comp) return null;
    const rec = comp.pool.ensure(clip);
    if (!rec || (rec.kind === 'video' && rec.el.readyState < 2)) return null;
    const mediaTime = this.mediaTimeFor(clip, time);
    return this.segment(rec.el, { mediaId: clip.mediaId, time: mediaTime });
  }

  async segmentationMaskForClip(clip, time) {
    return this.autoSubjectMask(clip, time);
  }

  /* ------------------------------ geometria ------------------------------ */

  resolveTargetClip(effectClip, cfg = {}, atTime) {
    const tracks = this.state.project.tracks;
    const effectTrack = tracks.find((t) => t.clips.includes(effectClip));
    const startIdx = effectTrack ? tracks.indexOf(effectTrack) + 1 : 0;
    const time = atTime == null ? this.state.playhead : atTime;
    const candidates = [];
    for (let i = startIdx; i < tracks.length; i++) {
      const t = tracks[i];
      if (t.type !== 'video' || t.hidden) continue;
      for (const c of t.clips) {
        if (!c.enabled || c.type === 'text' || !c.mediaId) continue;
        if (time < c.start - 0.001 || time >= c.start + c.duration) continue;
        if (cfg.targetClipId && c.id === cfg.targetClipId) return c;
        if (cfg.mediaId && c.mediaId === cfg.mediaId) return c;
        const media = this.state.media(c.mediaId);
        if (!media) continue;
        const cat = this.faceCatalogs && this.faceCatalogs.get(c.mediaId);
        // O catálogo guarda amostras VAZIAS também (para saber quando o rosto
        // saiu de quadro), então "tem rosto" é ter linha de rosto, não quadro.
        const hasFaces = !!(cat && cat.index && cat.index.rows && cat.index.rows.length);
        // Prefere o vídeo REAL que tem rostos analisados; depois o vídeo mais
        // ao fundo (base). Assim um overlay/PNG por cima não "rouba" o efeito.
        candidates.push({ clip: c, video: media.kind === 'video' ? 1 : 0, hasFaces: hasFaces ? 1 : 0, order: i });
      }
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => (b.hasFaces - a.hasFaces) || (b.video - a.video) || (b.order - a.order));
    return candidates[0].clip;
  }

  mapBoxToCanvas(box, clip, W, H, opts = {}) {
    const media = this.state.media(clip.mediaId);
    if (!media) return null;
    const size = this.sourceSizeFor(clip, media);
    const fit = fitRect(size.width, size.height, W, H, 'contain');
    const tr = clip.transform || {};
    const scale = Number(tr.scale) || 1;
    const rot = ((Number(tr.rotation) || 0) * Math.PI) / 180;
    const ox = (Number(tr.x) || 0) * W;
    const oy = (Number(tr.y) || 0) * H;
    const cx = W / 2;
    const cy = H / 2;
    const local = !!opts.local;
    const pt = local
      ? (px, py) => ({ x: px, y: py })
      : (px, py) => {
        const x0 = px - cx;
        const y0 = py - cy;
        const sx = x0 * scale * (tr.flipH ? -1 : 1);
        const sy = y0 * scale * (tr.flipV ? -1 : 1);
        const xr = sx * Math.cos(rot) - sy * Math.sin(rot);
        const yr = sx * Math.sin(rot) + sy * Math.cos(rot);
        return { x: xr + cx + ox, y: yr + cy + oy };
      };
    const x1 = fit.x + box.x * fit.w;
    const y1 = fit.y + box.y * fit.h;
    const x2 = x1 + box.w * fit.w;
    const y2 = y1 + box.h * fit.h;
    const pts = [pt(x1, y1), pt(x2, y1), pt(x1, y2), pt(x2, y2)];
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    return { x: minX / W, y: minY / H, w: (maxX - minX) / W, h: (maxY - minY) / H };
  }

  mapPointToCanvas(x, y, clip, W, H, opts = {}) {
    const media = this.state.media(clip.mediaId);
    if (!media) return null;
    const size = this.sourceSizeFor(clip, media);
    const fit = fitRect(size.width, size.height, W, H, 'contain');
    const px = fit.x + x * fit.w;
    const py = fit.y + y * fit.h;
    if (opts.local) return { x: px, y: py };
    const tr = clip.transform || {};
    const scale = Number(tr.scale) || 1;
    const rot = ((Number(tr.rotation) || 0) * Math.PI) / 180;
    const ox = (Number(tr.x) || 0) * W;
    const oy = (Number(tr.y) || 0) * H;
    const cx = W / 2;
    const cy = H / 2;
    const x0 = px - cx;
    const y0 = py - cy;
    const sx = x0 * scale * (tr.flipH ? -1 : 1);
    const sy = y0 * scale * (tr.flipV ? -1 : 1);
    const xr = sx * Math.cos(rot) - sy * Math.sin(rot);
    const yr = sx * Math.sin(rot) + sy * Math.cos(rot);
    return { x: xr + cx + ox, y: yr + cy + oy };
  }

  /**
   * Tamanho REAL do quadro desenhado (e não só o metadado do ffprobe).
   * Vídeo de celular em pé chega com 1920x1080 + rotação 90 no metadado;
   * o elemento toca 1080x1920. Mapear o rosto com a largura/altura trocadas
   * era o que jogava TODOS os efeitos para o lugar errado e os achatava.
   */
  sourceSizeFor(clip, media) {
    try {
      const rec = this.pool && this.pool.ensure ? this.pool.ensure(clip) : null;
      const el = rec && rec.el;
      if (el) {
        const w = rec.kind === 'video' ? el.videoWidth : el.naturalWidth;
        const h = rec.kind === 'video' ? el.videoHeight : el.naturalHeight;
        if (w > 1 && h > 1) return { width: w, height: h };
      }
    } catch (e) { /* sem elemento ainda */ }
    const w = Number(media && media.width) || 0;
    const h = Number(media && media.height) || 0;
    const rot = Math.abs(Number(media && media.rotation) || 0) % 180;
    if (rot === 90 && w > 1 && h > 1) return { width: h, height: w };
    return { width: w, height: h };
  }

  partPolygons(features, region) {
    const parts = features && features.parts;
    if (!parts) return [];
    switch (region) {
      case 'face':
      case 'skin': return parts.face ? [parts.face] : [];
      case 'mouth': return parts.mouth ? [parts.mouth] : [];
      case 'eyes': return parts.eyes || [];
      case 'brows': return parts.brows || [];
      case 'hair': return parts.hair ? [parts.hair] : [];
      case 'head': return parts.head ? [parts.head] : [];
      case 'body':
      case 'clothes': return [[[0, 0], [1, 0], [1, 1], [0, 1]]];
      default: return [];
    }
  }

  effectRegionPolygons(clip, time, compositor) {
    const cfg = (clip && clip.tracking) || {};
    if (!this.registry) return [];
    const mod = this.registry.get(clip.effectId || clip.lutId);
    const region = cfg.region || (mod && mod.tracking && mod.tracking.region);
    if (!region) return [];
    const target = this.resolveTargetClip(clip, cfg, time);
    if (!target) return [];
    const rect = this.effectRects(clip, time, compositor)[0];
    if (!rect) return [];
    const regions = rect.features ? this.partPolygons(rect.features, region) : [];
    if (!regions.length && (region === 'body' || region === 'face' || region === 'skin')) {
      return [[[rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x + rect.w, rect.y + rect.h], [rect.x, rect.y + rect.h]]];
    }
    const out = [];
    for (const poly of regions) {
      if (!poly || poly.length < 3) continue;
      const flat = [];
      for (const pt of poly) {
        const x = Array.isArray(pt) ? pt[0] : pt.x;
        const y = Array.isArray(pt) ? pt[1] : pt.y;
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        flat.push(clamp(rect.x + x * rect.w, -0.15, 1.15), clamp(rect.y + y * rect.h, -0.15, 1.15));
      }
      if (flat.length >= 6) out.push(flat);
    }
    return out;
  }

  effectRect(clip, time, compositor, opts = {}) {
    const rects = this.effectRects(clip, time, compositor, opts);
    return rects.length ? rects[0] : null;
  }

  /** Estado de um item preso a uma âncora de pose (deteção ao vivo). */
  attachState(cfg, mediaTime, clip) {
    if (!cfg) return null;
    const comp = this._compositor;
    if (!comp) return null;
    const target = (cfg.targetClipId && this.state.clip(cfg.targetClipId)) || clip;
    if (!target) return null;
    this.detectLive('pose', target, comp);
    const key = `pose:${target.id}`;
    const rec = this.live.get(key);
    if (!rec || performance.now() - rec.at > 1200 || !rec.boxes || !rec.boxes.length) return null;
    let person = null;
    if (cfg.personId != null) person = rec.boxes.find((b) => b.id === cfg.personId) || null;
    else {
      const anchor = cfg.anchor || 'rightWrist';
      person = rec.boxes.find((b) => b.anchors && b.anchors[anchor]) || rec.boxes[0];
    }
    if (!person) return null;
    const anchors = person.anchors || {};
    const p = anchors[cfg.anchor || 'rightWrist'];
    if (!p) return null;
    const ref = Math.max(0.04, p.conf * 0.2 || 0.08);
    return {
      person: { id: person.id, anchors, angles: {}, scaleRef: { default: ref } },
      transform: attachTransform({ id: person.id, anchors, angles: {}, scaleRef: { default: ref } }, cfg),
      series: null,
      mediaTime,
    };
  }

  mediaTimeFor(target, time) {
    if (!target) return time;
    const speed = Math.max(0.01, Number(target.speed) || 1);
    const inPoint = Math.max(0, Number(target.in) || 0);
    const local = Math.max(0, Math.min(Number(target.duration) || 0, time - target.start));
    // Vídeo invertido: o quadro visível anda de trás para frente.
    if (target.reverse) return inPoint + Math.max(0, (Number(target.duration) || 0) - local) * speed;
    return inPoint + local * speed;
  }

  skinBox(clip, compositor) {
    const key = `skin:${clip.id}`;
    const rec = this.live.get(key);
    if (rec && performance.now() - rec.at < 250) return rec.boxes && rec.boxes[0];
    if (this.busy.has(key)) return rec && rec.boxes ? rec.boxes[0] : null;
    const poolRec = compositor.pool.ensure(clip);
    if (!poolRec) return null;
    const el = poolRec.el;
    if (poolRec.kind === 'video' && el.readyState < 2) return null;
    this.busy.add(key);
    try {
      const w = 160, h = 90;
      let c = this._skinCanvas;
      if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; this._skinCanvas = c; }
      const cx = c.getContext('2d', { willReadFrequently: true });
      cx.clearRect(0, 0, w, h);
      cx.drawImage(el, 0, 0, w, h);
      const data = cx.getImageData(0, 0, w, h).data;
      const cells = 10;
      const cw = Math.floor(w / cells), ch = Math.floor(h / cells);
      let best = null;
      for (let gy = 0; gy < cells; gy++) {
        for (let gx = 0; gx < cells; gx++) {
          let count = 0;
          for (let y = gy * ch; y < (gy + 1) * ch; y++) {
            for (let x = gx * cw; x < (gx + 1) * cw; x++) {
              const i = (y * w + x) * 4;
              const r = data[i], g = data[i + 1], b = data[i + 2];
              const max = Math.max(r, g, b), min = Math.min(r, g, b);
              if (r > 95 && g > 40 && b > 20 && max - min > 15 && Math.abs(r - g) > 15 && r > g && r > b) count++;
            }
          }
          if (count > cw * ch * 0.35) {
            if (!best) best = { x0: gx, y0: gy, x1: gx, y1: gy };
            else { best.x0 = Math.min(best.x0, gx); best.y0 = Math.min(best.y0, gy); best.x1 = Math.max(best.x1, gx); best.y1 = Math.max(best.y1, gy); }
          }
        }
      }
      const box = best ? { id: 0, x: best.x0 / cells, y: best.y0 / cells, w: (best.x1 - best.x0 + 1) / cells, h: (best.y1 - best.y0 + 1) / cells } : null;
      this.live.set(key, { at: performance.now(), boxes: box ? [box] : [] });
      return box;
    } catch (e) { return null; }
    finally { this.busy.delete(key); }
  }

  setFrameSize(w, h) { this._W = w; this._H = h; }
  setPreview(preview) { this.preview = preview; }
  clearPreview() { this.preview = null; }

  /** Caixas do overlay de depuração (pré-visualização do rastreio). */
  overlayBoxes(time, compositor) {
    const out = [];
    if (!this.preview || !this.preview.result) return out;
    const result = this.preview.result;
    const target = this.preview.targetClipId ? this.state.clip(this.preview.targetClipId) : null;
    if (!target) return out;
    const frames = result.frames || [];
    if (!frames.length) return out;
    const mediaTime = this.mediaTimeFor(target, time);
    let nearest = frames[0];
    for (const f of frames) if (Math.abs(f.t - mediaTime) < Math.abs(nearest.t - mediaTime)) nearest = f;
    if (Math.abs(nearest.t - mediaTime) > 1.2) return out;
    for (const b of nearest.boxes || []) {
      const r = this.mapBoxToCanvas(b, target, compositor.W, compositor.H);
      if (!r) continue;
      out.push({ ...r, id: b.id, label: b.name || `#${b.id}` });
    }
    return out;
  }
}

export const TRACKING_DETECTORS = [...DETECTORS];
export { SEG_DEFAULTS };
