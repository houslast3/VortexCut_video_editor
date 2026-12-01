import { fitRect, clamp } from '../core/util.js';
import { keyframeValue } from './keyframes.js';
import { evaluateConditions, metricsFromRects } from './conditions.js';
import { subjectPlans } from './subjects.js';
import { GpuEngine } from './gpu.js';
import { transitionAtTime } from './transitions.js';

const BLEND = {
  normal: 'source-over', multiply: 'multiply', screen: 'screen', add: 'lighter',
  overlay: 'overlay', softlight: 'soft-light', hardlight: 'hard-light',
  difference: 'difference', darken: 'darken', lighten: 'lighten',
  colorburn: 'color-burn', colordodge: 'color-dodge', exclusion: 'exclusion',
  hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity',
};

class CanvasPool {
  constructor() { this.free = []; this.all = []; }
  acquire(w, h) {
    let c = this.free.pop();
    if (!c) {
      c = document.createElement('canvas');
      // Sem willReadFrequently: mantém as camadas aceleradas por GPU.
      // Sem `desynchronized`: em algumas GPUs do Windows esse modo deixa o
      // canvas preto até o próximo vsync (a "tela preta" do preview).
      c._ctx = c.getContext('2d');
      this.all.push(c);
    }
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const ctx = c._ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.clearRect(0, 0, w, h);
    return c;
  }
  release(c) { if (c && !this.free.includes(c)) this.free.push(c); }
}

export class Compositor {
  constructor(canvas, overlay, state, registry, pool, audio, tracking) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.overlay = overlay;
    this.octx = overlay ? overlay.getContext('2d') : null;
    if (this.ctx) this.ctx.imageSmoothingQuality = 'high';
    this.state = state;
    this.registry = registry;
    this.pool = pool;
    this.audio = audio;
    this.tracking = tracking;
    this.layers = new CanvasPool();
    this.W = 960;
    this.H = 540;
    this.showGuides = false;
    this.showTracking = true;
    this.lastRender = 0;
    this.frameNo = 0;
    this.stats = { clips: 0, effects: 0, ms: 0 };
    this._activeTracking = [];
    this._scripts = new Map();
    this._segState = new WeakMap();
    // Pós-processamento nativo (WebGL2 -> ANGLE/Direct3D no Windows).
    this.gpu = new GpuEngine();
  }

  /** Executa o script do usuário (filtro personalizado) no canvas atual. */
  runScript(code, target, w, h, env, params) {
    if (!code || !String(code).trim()) return false;
    let fn = this._scripts.get(code);
    if (!fn) {
      fn = new Function('ctx', 'w', 'h', 'p', 'env', 'helpers', code);
      this._scripts.set(code, fn);
    }
    const helpers = {
      clamp,
      rect: env.rect || null,
      features: (env.rect && env.rect.features) || null,
      region: env.regionPolys || [],
      metrics: env.metrics || {},
      time: env.time,
      seeded: (i) => env.rand(i),
    };
    try { fn(target, w, h, params || {}, env, helpers); return true; } catch (e) {
      if (!this._scriptErr || performance.now() - this._scriptErr > 5000) {
        this._scriptErr = performance.now();
        console.warn('[script do efeito]', e.message);
      }
      return false;
    }
  }

  resize(w, h) {
    this.W = Math.max(64, Math.round(w));
    this.H = Math.max(36, Math.round(h));
    if (this._maskCache) {
      for (const c of this._maskCache.values()) this.layers.release(c);
      this._maskCache.clear();
    }
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    if (this.overlay) { this.overlay.width = this.W; this.overlay.height = this.H; }
  }

  envFor(clip, time, extra = {}) {
    const local = time - clip.start;
    const audioEnv = this.audio ? this.audio.audioEnv : { level: 0, bass: 0, mid: 0, treble: 0, beat: 0 };
    return {
      state: this.state,
      clip,
      time,
      localTime: local,
      duration: clip.duration,
      progress: clamp(local / Math.max(0.001, clip.duration), 0, 1),
      w: this.W,
      h: this.H,
      fps: this.state.fps,
      frame: this.frameNo,
      audio: audioEnv,
      assetsBase: this.registry.assetsBase,
      rand: (i) => {
        const x = Math.sin(i * 127.1 + this.frameNo * 311.7 + local * 74.7) * 43758.5453;
        return x - Math.floor(x);
      },
      ...extra,
    };
  }

  blendMode(name) { return BLEND[name] || 'source-over'; }

  /** Transformação efetiva (base + keyframes) no instante dado. */
  transformAt(clip, time) {
    const tr = clip.transform || {};
    return {
      x: Number(keyframeValue(clip, 'transform.x', time, Number(tr.x) || 0)) || 0,
      y: Number(keyframeValue(clip, 'transform.y', time, Number(tr.y) || 0)) || 0,
      scale: Math.max(0.01, Number(keyframeValue(clip, 'transform.scale', time, Number(tr.scale) || 1)) || 1),
      rotation: Number(keyframeValue(clip, 'transform.rotation', time, Number(tr.rotation) || 0)) || 0,
      flipH: !!tr.flipH,
      flipV: !!tr.flipV,
      opacity: clamp(Number(keyframeValue(clip, 'opacity', time, clip.opacity == null ? 1 : clip.opacity)), 0, 1),
    };
  }

  /** Ajustes de cor simples (brilho/contraste/saturação/matiz) por clipe. */
  colorFilter(clip, time) {
    const c = clip.color || {};
    const b = Number(keyframeValue(clip, 'color.brightness', time, Number(c.brightness) || 0));
    const ct = Number(keyframeValue(clip, 'color.contrast', time, Number(c.contrast) || 0));
    const s = Number(keyframeValue(clip, 'color.saturation', time, Number(c.saturation) || 0));
    const hue = Number(keyframeValue(clip, 'color.hue', time, Number(c.hue) || 0));
    const parts = [];
    if (b) parts.push(`brightness(${Math.max(0, 1 + b).toFixed(3)})`);
    if (ct) parts.push(`contrast(${Math.max(0, 1 + ct).toFixed(3)})`);
    if (s) parts.push(`saturate(${Math.max(0, 1 + s).toFixed(3)})`);
    if (hue) parts.push(`hue-rotate(${hue.toFixed(1)}deg)`);
    return parts.length ? parts.join(' ') : 'none';
  }

  /** Retângulo ocupado pelo clipe na tela (0..1), para seleção/arraste. */
  clipRect(clip, time) {
    const media = clip.mediaId ? this.state.media(clip.mediaId) : null;
    const W = this.W;
    const H = this.H;
    // Usa o tamanho REAL do quadro (vídeo de celular em pé tem rotação no
    // metadado e aparece trocado se usarmos media.width/height direto).
    const size = media && this.tracking && this.tracking.sourceSizeFor
      ? this.tracking.sourceSizeFor(clip, media)
      : media;
    const fit = size && size.width && size.height
      ? fitRect(size.width, size.height, W, H, 'contain')
      : { x: 0, y: 0, w: W, h: H };
    const tr = this.transformAt(clip, time);
    const cx = W / 2 + tr.x * W;
    const cy = H / 2 + tr.y * H;
    const w = Math.abs(fit.w * tr.scale);
    const h = Math.abs(fit.h * tr.scale);
    const rad = (tr.rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const bw = w * cos + h * sin;
    const bh = w * sin + h * cos;
    return {
      x: (cx - bw / 2) / W, y: (cy - bh / 2) / H, w: bw / W, h: bh / H,
      cx: cx / W, cy: cy / H, scale: tr.scale, rotation: tr.rotation,
    };
  }

  activeClips(track, time) {
    return track.clips.filter((c) => c.enabled && time >= c.start - 1e-4 && time < c.start + c.duration - 1e-4);
  }

  render(time, { playing = false } = {}) {
    if (this.tracking && this.tracking.setFrameSize) this.tracking.setFrameSize(this.W, this.H);
    const t0 = performance.now();
    this.frameNo++;
    const m = this.ctx;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalAlpha = 1;
    m.globalCompositeOperation = 'source-over';
    m.filter = 'none';
    m.fillStyle = '#000';
    m.fillRect(0, 0, this.W, this.H);
    this._activeTracking = [];
    let clipCount = 0;
    let effectCount = 0;
    const tracks = this.state.project.tracks;
    // bottom -> top
    for (let ti = tracks.length - 1; ti >= 0; ti--) {
      const track = tracks[ti];
      if (track.hidden) continue;
      if (track.type === 'video') {
        const transition = transitionAtTime(track, time);
        if (transition) {
          if (this.drawTransition(transition, time, playing)) clipCount += 2;
        }
        const transitionClipIds = transition
          ? new Set([transition.outgoing.id, transition.incoming.id])
          : null;
        for (const clip of this.activeClips(track, time)) {
          if (transitionClipIds && transitionClipIds.has(clip.id)) continue;
          if (this.drawClip(clip, time, playing)) clipCount++;
        }
      } else if (track.type === 'effect') {
        for (const clip of this.activeClips(track, time)) {
          if (this.applyEffectLayer(clip, time)) effectCount++;
        }
      } else if (track.type === 'lut') {
        for (const clip of this.activeClips(track, time)) {
          if (this.applyLutLayer(clip, time)) effectCount++;
        }
      }
    }
    this.drawOverlay(time);
    this.stats = { clips: clipCount, effects: effectCount, ms: performance.now() - t0 };
    return this.stats;
  }

  drawTransition(pair, time, playing) {
    const target = this.ctx;
    const outgoingLayer = this.layers.acquire(this.W, this.H);
    const incomingLayer = this.layers.acquire(this.W, this.H);
    let outgoingReady = false;
    let incomingReady = false;
    try {
      this.ctx = outgoingLayer.getContext('2d');
      outgoingReady = this.drawClip(pair.outgoing, time, playing);
      this.ctx = incomingLayer.getContext('2d');
      incomingReady = this.drawClip(pair.incoming, time, playing);
    } finally {
      this.ctx = target;
    }

    if (!outgoingReady || !incomingReady) {
      const available = outgoingReady ? outgoingLayer : incomingReady ? incomingLayer : null;
      if (available) target.drawImage(available, 0, 0);
      this.layers.release(outgoingLayer);
      this.layers.release(incomingLayer);
      return !!available;
    }

    const output = this.layers.acquire(this.W, this.H);
    const outputCtx = output.getContext('2d');
    const mod = this.registry.get(pair.transition.effectId);
    const progress = clamp((time - pair.start) / pair.duration, 0, 1);
    const host = { ...pair.incoming, id: pair.transition.id, start: pair.start, duration: pair.duration };
    const env = this.envFor(host, time, {
      localTime: time - pair.start,
      duration: pair.duration,
      progress: pair.transition.manualProgress ? clamp(Number(pair.transition.params && pair.transition.params.progress) || 0, 0, 1) : progress,
      transition: pair.transition,
      outgoingClip: pair.outgoing,
      incomingClip: pair.incoming,
    });
    const ref = {
      ...pair.transition,
      params: pair.transition.params || {},
      keyframes: pair.transition.keyframes || {},
    };
    const params = mod
      ? this.registry.evalParams(pair.transition.effectId, ref, env)
      : { kind: 0, softness: 0.08 };
    params.progress = env.progress;

    let rendered = false;
    try {
      if (mod && typeof mod.transition === 'function') {
        mod.transition(outputCtx, this.W, this.H, env.progress, env, outgoingLayer, incomingLayer, params);
        rendered = true;
      } else if (mod && mod.gpu === 'transition') {
        rendered = this.gpu.applyTransition(outgoingLayer, incomingLayer, outputCtx, this.W, this.H, {
          ...params,
          kind: params.kind == null ? Number(mod.gpuKind) || 0 : Number(params.kind),
          progress: env.progress,
        }, env);
      }
    } catch (e) {
      console.error('[transition]', pair.transition.effectId, e);
    }
    if (!rendered) {
      outputCtx.globalAlpha = 1 - env.progress;
      outputCtx.drawImage(outgoingLayer, 0, 0);
      outputCtx.globalAlpha = env.progress;
      outputCtx.drawImage(incomingLayer, 0, 0);
      outputCtx.globalAlpha = 1;
    }
    target.drawImage(output, 0, 0);
    this.layers.release(output);
    this.layers.release(outgoingLayer);
    this.layers.release(incomingLayer);
    return true;
  }

  sourceFrame(clip) {
    if (clip.type === 'text') return null;
    return this.pool.getFrame(clip);
  }

  drawSourceToLayer(clip, layerCtx, frame, env) {
    const { W, H } = this;
    const fit = fitRect(frame.width, frame.height, W, H, 'contain');
    const filter = this.colorFilter(clip, env.time);
    layerCtx.save();
    if (filter !== 'none') layerCtx.filter = filter;
    // A camada é desenhada SEM a transformação do clipe. A transformação é
    // aplicada uma única vez em compositeLayer; antes ela era aplicada duas
    // vezes (aqui e lá), o que deslocava/escurecia clipes transformados.
    layerCtx.drawImage(frame.source, (W - fit.w) / 2, (H - fit.h) / 2, fit.w, fit.h);
    layerCtx.restore();
  }

  applyFilterToLayer(layer, filters) {
    if (!filters.length) return layer;
    const tmp = this.layers.acquire(this.W, this.H);
    const tctx = tmp.getContext('2d');
    tctx.filter = filters.join(' ');
    tctx.drawImage(layer, 0, 0);
    this.layers.release(layer);
    return tmp;
  }

  applyPixelEffects(layer, effects, env) {
    if (!effects.length) return layer;
    const ctx = layer.getContext('2d');
    let img;
    try { img = ctx.getImageData(0, 0, this.W, this.H); } catch (e) { return layer; }
    for (const { ref, params } of effects) {
      img = this.registry.runPixels(ref.effectId, img, params, env);
      if (!img) break;
    }
    if (img) { try { ctx.putImageData(img, 0, 0); } catch (e) { /* noop */ } }
    return layer;
  }

  drawClip(clip, time, playing) {
    if (clip.type === 'ai') return this.drawAiClip(clip, time);
    if (clip.type === 'text') return this.drawTextClip(clip, time);
    const frame = this.sourceFrame(clip);
    if (!frame) return false;
    const attached = !!clip.attach;
    let layer = this.layers.acquire(this.W, this.H);
    const lctx = layer.getContext('2d');
    const env = this.envFor(clip, time);
    if (attached) {
      if (!this.drawAttachedSource(clip, lctx, frame, time)) {
        this.layers.release(layer);
        return false;
      }
    } else {
      this.drawSourceToLayer(clip, lctx, frame, env);
    }
    const effects = [];
    for (const ref of clip.effects || []) {
      if (!ref.enabled) continue;
      const mod = this.registry.get(ref.effectId);
      if (!mod) continue;
      const params = this.registry.evalParams(ref.effectId, ref, env);
      effects.push({ ref, mod, params });
    }
    const filters = effects.map((e) => this.registry.buildFilter(e.ref.effectId, e.params, env)).filter(Boolean);
    if (filters.length) layer = this.applyFilterToLayer(layer, filters);
    const pixelFx = effects.filter((e) => typeof e.mod.pixels === 'function');
    if (pixelFx.length) layer = this.applyPixelEffects(layer, pixelFx, env);
    const drawFx = effects.filter((e) => typeof e.mod.draw === 'function' || typeof e.mod.apply === 'function' || typeof e.mod.applyToComposite === 'function');
    if (drawFx.length) {
      const c = layer.getContext('2d');
      for (const e of drawFx) {
        const needsTrack = (e.ref.tracking && e.ref.tracking.type) || (e.mod.tracking && e.mod.tracking.detector);
        const pseudo = { ...clip, effectId: e.ref.effectId, tracking: e.ref.tracking };
        if (e.ref.faceDisabled) pseudo.faceDisabled = e.ref.faceDisabled;
        const rects = needsTrack && this.tracking
          ? this.tracking.effectRects(pseudo, time, this, { local: true })
          : [];
        if (needsTrack && !rects.length) continue;
        const refDet = (e.ref.tracking && e.ref.tracking.type) || (e.mod.tracking && e.mod.tracking.detector) || '';
        // Um efeito aplicado ao clipe vale para TODOS os rostos/mãos do quadro,
        // cada um com as métricas daquele sujeito (boca/olhos dele).
        const plans = subjectPlans(rects, refDet, e.ref.conditions, { clipId: e.ref.id || `${clip.id}:${e.ref.effectId}`, time });
        for (const plan of plans) {
          const one = plan.rect;
          const refEnv = { ...env, layer, rect: one, rects, metrics: plan.metrics, condition: plan.condition, power: clamp(plan.condition.level == null ? 1 : plan.condition.level, 0, 1) };
          this.registry.runDraw(e.ref.effectId, c, this.W, this.H, e.params, refEnv);
          if (e.ref.script) this.runScript(e.ref.script, c, this.W, this.H, refEnv, e.params);
        }
      }
    }
    // Recorte segmentado: a máscara é aplicada depois dos efeitos para que
    // nada "vaze" para fora do objeto (pessoa, animal, carro...).
    if (clip.segmentation) layer = this.maskSegmentedClip(layer, clip, time);
    if (clip.autoSubject && clip.autoSubject.enabled && clip.mediaId) layer = this.maskAutoSubjects(layer, clip, time);
    this.compositeLayer(layer, clip, time, { skipTransform: attached });
    this.layers.release(layer);
    return true;
  }

  /** Desenha a mídia presa a uma âncora de pose (mão, cabeça, etc.). */
  drawAttachedSource(clip, layerCtx, frame, time) {
    const cfg = clip.attach || {};
    const target = (cfg.targetClipId && this.state.clip(cfg.targetClipId))
      || this.state.clips().find((c) => c.type === 'video' && !c.attach && c.mediaId === cfg.mediaId && c.enabled);
    if (!target || !this.tracking) return false;
    const mediaTime = this.tracking.mediaTimeFor(target, time);
    let st = null;
    try { st = this.tracking.attachState({ ...cfg, mode: 'pose' }, mediaTime); } catch (e) { st = null; }
    if (!st || !st.transform) return false;
    const tr = st.transform;
    const targetMedia = this.state.media(target.mediaId);
    if (!targetMedia) return false;
    const fit = fitRect(targetMedia.width, targetMedia.height, this.W, this.H, 'contain');
    const ttr = this.transformAt(target, time);
    const pt = this.tracking.mapPointToCanvas(tr.x, tr.y, target, this.W, this.H);
    if (!pt) return false;
    const targetScale = Math.max(0.01, ttr.scale || 1);
    const width = Math.max(2, Math.abs(tr.width * fit.w * targetScale));
    const aspect = frame.height && frame.width ? frame.height / frame.width : 1;
    const height = Math.max(2, width * aspect * (cfg.aspect || 1));
    const angle = (Number(tr.angle) || 0) + ((Number(ttr.rotation) || 0) * Math.PI) / 180 + ((Number(cfg.angle) || 0) * Math.PI) / 180;
    layerCtx.save();
    layerCtx.translate(pt.x, pt.y);
    layerCtx.rotate(angle);
    if (cfg.flipH) layerCtx.scale(-1, 1);
    if (cfg.flipV) layerCtx.scale(1, -1);
    try { layerCtx.drawImage(frame.source, -width / 2, -height / 2, width, height); } catch (e) { /* quadro instável */ }
    layerCtx.restore();
    return true;
  }

  /** Recorte por segmentação MediaPipe (máscara alfa real, não polígonos). */
  maskSegmentedClip(layer, clip, time) {
    if (!this.tracking || !this.tracking.segmentationMaskForClip) return layer;
    const feather = clip.segmentation && clip.segmentation.feather != null ? Number(clip.segmentation.feather) : 6;
    return this.maskWithSelfie(layer, clip, time, { invert: false, feather });
  }

  /** Máscara automática do MediaPipe: mostra só a pessoa ou remove o fundo. */
  maskAutoSubjects(layer, clip, time) {
    if (!this.tracking || !this.tracking.autoSubjectMask) return layer;
    const feather = Number(clip.autoSubject && clip.autoSubject.feather != null ? clip.autoSubject.feather : 6);
    const invert = clip.autoSubject.mode === 'remove';
    return this.maskWithSelfie(layer, clip, time, { invert, feather });
  }

  /** Aplica a máscara da pessoa (segmentação selfie) com borda suave. */
  maskWithSelfie(layer, clip, time, { invert = false, feather = 6 } = {}) {
    const pending = this.tracking.segmentationMaskForClip(clip, time);
    if (!pending || typeof pending.then !== 'function') return layer;
    let st = this._segState.get(clip);
    if (!st) { st = { key: -1, mask: null }; this._segState.set(clip, st); }
    const key = Math.round(time * 15);
    if (st.key !== key) {
      st.key = key;
      pending.then((mask) => {
        if (mask && st.key === key) {
          st.mask = mask;
          if (this.onMaskReady) this.onMaskReady();
        }
      }).catch(() => { /* sem máscara */ });
    }
    const mask = st.mask;
    if (!mask) return layer;
    const m = this.layers.acquire(this.W, this.H);
    const mc = m.getContext('2d');
    mc.save();
    mc.filter = feather > 0 ? `blur(${Math.max(0, feather)}px)` : 'none';
    // A máscara vem do quadro de ORIGEM. Desenhá-la esticada no canvas inteiro
    // recortava o fundo no lugar errado em vídeo de outra proporção (celular em
    // pé, 4:3, 21:9): ela precisa seguir o mesmo "contain" do quadro desenhado.
    const media = this.state.media(clip.mediaId);
    const size = media && this.tracking.sourceSizeFor ? this.tracking.sourceSizeFor(clip, media) : null;
    const fit = size && size.width && size.height
      ? fitRect(size.width, size.height, this.W, this.H, 'contain')
      : { x: 0, y: 0, w: this.W, h: this.H };
    if (invert) {
      mc.fillStyle = '#fff';
      mc.fillRect(fit.x, fit.y, fit.w, fit.h);
      mc.globalCompositeOperation = 'destination-out';
    }
    try { mc.drawImage(mask, fit.x, fit.y, fit.w, fit.h); } catch (e) { /* máscara vazia */ }
    mc.restore();
    const lc = layer.getContext('2d');
    lc.save();
    lc.globalCompositeOperation = 'destination-in';
    lc.filter = 'none';
    lc.drawImage(m, 0, 0);
    lc.restore();
    this.layers.release(m);
    return layer;
  }

  applyInversePolygonMask(layer, polygons, feather = 0) {
    if (!polygons || !polygons.length) return layer;
    const mask = this.layers.acquire(this.W, this.H);
    const mc = mask.getContext('2d');
    mc.filter = feather > 0 ? `blur(${feather}px)` : 'none';
    mc.fillStyle = '#fff';
    mc.fillRect(0, 0, this.W, this.H);
    mc.globalCompositeOperation = 'destination-out';
    for (const poly of polygons) {
      if (!poly || poly.length < 6) continue;
      mc.beginPath();
      mc.moveTo(poly[0] * this.W, poly[1] * this.H);
      for (let i = 2; i < poly.length - 1; i += 2) mc.lineTo(poly[i] * this.W, poly[i + 1] * this.H);
      mc.closePath();
      mc.fill();
    }
    const lc = layer.getContext('2d');
    lc.save();
    lc.globalCompositeOperation = 'destination-in';
    lc.filter = 'none';
    lc.drawImage(mask, 0, 0);
    lc.restore();
    this.layers.release(mask);
    return layer;
  }

  applyPolygonMask(layer, polygons, feather = 0) {
    if (!polygons || !polygons.length) return layer;
    const mask = this.layers.acquire(this.W, this.H);
    const mc = mask.getContext('2d');
    mc.filter = feather > 0 ? `blur(${feather}px)` : 'none';
    mc.fillStyle = '#fff';
    for (const poly of polygons) {
      if (!poly || poly.length < 6) continue;
      mc.beginPath();
      mc.moveTo(poly[0] * this.W, poly[1] * this.H);
      for (let i = 2; i < poly.length - 1; i += 2) mc.lineTo(poly[i] * this.W, poly[i + 1] * this.H);
      mc.closePath();
      mc.fill();
    }
    const lc = layer.getContext('2d');
    lc.save();
    lc.globalCompositeOperation = 'destination-in';
    lc.filter = 'none';
    lc.drawImage(mask, 0, 0);
    lc.restore();
    this.layers.release(mask);
    return layer;
  }

  drawTextClip(clip, time) {
    const text = clip.text || {};
    const templateId = text.templateId || clip.effectId || 'text-neon';
    const renderer = this.registry.textRenderer(templateId);
    if (!renderer) return false;
    let layer = this.layers.acquire(this.W, this.H);
    const lctx = layer.getContext('2d');
    const params = { ...this.registry.defaults(templateId, this.state), ...(text.params || {}), text: text.text || 'Texto' };
    // Keyframes dos parâmetros do texto (prefixo text.param.).
    for (const path of Object.keys(clip.keyframes || {})) {
      if (!path.startsWith('text.param.')) continue;
      const key = path.slice('text.param.'.length);
      params[key] = keyframeValue(clip, path, time, params[key]);
    }
    const env = this.envFor(clip, time, { text: text.text || 'Texto' });
    try { renderer.render(lctx, this.W, this.H, params, env); } catch (e) { console.error('[text]', templateId, e); }
    const effects = [];
    for (const ref of clip.effects || []) {
      if (!ref.enabled) continue;
      const mod = this.registry.get(ref.effectId);
      if (!mod) continue;
      const p = this.registry.evalParams(ref.effectId, ref, env);
      effects.push({ ref, mod, params: p });
    }
    const filters = effects.map((e) => this.registry.buildFilter(e.ref.effectId, e.params, env)).filter(Boolean);
    if (filters.length) layer = this.applyFilterToLayer(layer, filters);
    const drawFx = effects.filter((e) => typeof e.mod.draw === 'function' || typeof e.mod.apply === 'function' || typeof e.mod.applyToComposite === 'function');
    if (drawFx.length) {
      const c = layer.getContext('2d');
      for (const e of drawFx) {
        const needsTrack = (e.ref.tracking && e.ref.tracking.type) || (e.mod.tracking && e.mod.tracking.detector);
        const pseudo = { ...clip, effectId: e.ref.effectId, tracking: e.ref.tracking };
        if (e.ref.faceDisabled) pseudo.faceDisabled = e.ref.faceDisabled;
        const rects = needsTrack && this.tracking
          ? this.tracking.effectRects(pseudo, time, this, { local: true })
          : [];
        if (needsTrack && !rects.length) continue;
        const refDet = (e.ref.tracking && e.ref.tracking.type) || (e.mod.tracking && e.mod.tracking.detector) || '';
        // Um efeito aplicado ao clipe vale para TODOS os rostos/mãos do quadro,
        // cada um com as métricas daquele sujeito (boca/olhos dele).
        const plans = subjectPlans(rects, refDet, e.ref.conditions, { clipId: e.ref.id || `${clip.id}:${e.ref.effectId}`, time });
        for (const plan of plans) {
          const one = plan.rect;
          const refEnv = { ...env, layer, rect: one, rects, metrics: plan.metrics, condition: plan.condition, power: clamp(plan.condition.level == null ? 1 : plan.condition.level, 0, 1) };
          this.registry.runDraw(e.ref.effectId, c, this.W, this.H, e.params, refEnv);
          if (e.ref.script) this.runScript(e.ref.script, c, this.W, this.H, refEnv, e.params);
        }
      }
    }
    this.compositeLayer(layer, clip, time);
    this.layers.release(layer);
    return true;
  }

  /** Placeholder animado enquanto a IA de vídeo gera o trecho em segundo plano. */
  drawAiClip(clip, time) {
    const layer = this.layers.acquire(this.W, this.H);
    const c = layer.getContext('2d');
    const { W, H } = this;
    const local = Math.max(0, (time || 0) - clip.start);
    const ai = clip.ai || {};
    const pct = Math.max(0, Math.min(100, Number(ai.progress) || 0));
    c.fillStyle = '#0b0d16';
    c.fillRect(0, 0, W, H);
    c.save();
    c.strokeStyle = 'rgba(120,140,255,.16)';
    c.lineWidth = 2;
    const off = (local * 40) % 48;
    for (let x = -H; x < W + H; x += 48) {
      c.beginPath(); c.moveTo(x + off, 0); c.lineTo(x + off - H, H); c.stroke();
    }
    c.restore();
    const cx = W / 2;
    const cy = H / 2;
    c.save();
    c.fillStyle = 'rgba(150,165,255,.95)';
    c.font = `600 ${Math.round(W * 0.026)}px Inter, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.fillText('Gerando vídeo · LTX-Video', cx, cy - W * 0.02);
    c.fillStyle = 'rgba(255,255,255,.62)';
    c.font = `400 ${Math.round(W * 0.017)}px Inter, system-ui, sans-serif`;
    const label = ai.status === 'error' ? (ai.error || 'Falha na geração') : (ai.status === 'queued' ? 'Na fila…' : `${pct}% · ${(ai.elapsed || 0) > 0 ? Math.round(ai.elapsed) + 's' : 'preparando'}`);
    c.fillText(label, cx, cy + W * 0.022);
    const bw = Math.min(W * 0.44, 560);
    const bh = Math.max(6, Math.round(W * 0.005));
    c.fillStyle = 'rgba(255,255,255,.12)';
    c.fillRect(cx - bw / 2, cy + W * 0.04, bw, bh);
    c.fillStyle = ai.status === 'error' ? '#ff6b6b' : '#8a7dff';
    c.fillRect(cx - bw / 2, cy + W * 0.04, bw * (pct / 100), bh);
    c.restore();
    this.compositeLayer(layer, clip, time);
    this.layers.release(layer);
    return true;
  }

  compositeLayer(layer, clip, time, opts = {}) {
    const m = this.ctx;
    const tr = this.transformAt(clip, time);
    let op = tr.opacity;
    const local = (time == null ? 0 : time) - clip.start;
    if (clip.fadeIn > 0 && local < clip.fadeIn) op *= clamp(local / clip.fadeIn, 0, 1);
    if (clip.fadeOut > 0 && clip.duration - local < clip.fadeOut) op *= clamp((clip.duration - local) / clip.fadeOut, 0, 1);
    if (op <= 0.001) return;
    m.save();
    m.globalAlpha = op;
    m.globalCompositeOperation = this.blendMode(clip.blend);
    if (!opts.skipTransform && (tr.scale !== 1 || tr.rotation || tr.x || tr.y || tr.flipH || tr.flipV)) {
      m.translate(this.W / 2 + tr.x * this.W, this.H / 2 + tr.y * this.H);
      m.rotate((tr.rotation * Math.PI) / 180);
      m.scale((tr.flipH ? -1 : 1) * tr.scale, (tr.flipV ? -1 : 1) * tr.scale);
      m.drawImage(layer, -this.W / 2, -this.H / 2);
    } else {
      m.drawImage(layer, 0, 0);
    }
    m.restore();
  }

  maskRectForEffect(clip, time, opts = {}) {
    if (!this.tracking) return null;
    try { return this.tracking.effectRect(clip, time, this, opts); } catch (e) { console.warn('[tracking]', e.message); return null; }
  }

  /**
   * Máscara em cache: o `blur()` do canvas é caro e a caixa do rosto fica
   * praticamente igual entre quadros. Reaproveita a mesma máscara (arredondada
   * ao pixel) em vez de recriar por quadro.
   */
  maskCanvas(rect, shape = 'rect', feather = 12, expand = 0) {
    const W = this.W;
    const H = this.H;
    if (!this._maskCache) this._maskCache = new Map();
    const key = [W, H, shape, feather, expand,
      Math.round(rect.x * W), Math.round(rect.y * H),
      Math.round(rect.w * W), Math.round(rect.h * H)].join('|');
    const hit = this._maskCache.get(key);
    if (hit) {
      // Reinsere no fim da fila (LRU).
      this._maskCache.delete(key);
      this._maskCache.set(key, hit);
      return hit;
    }
    const mask = this.layers.acquire(W, H);
    const mc = mask.getContext('2d');
    mc.filter = 'none';
    // `expand` engorda (+) ou afina (-) a borda do recorte em pixels.
    const ex = Number(expand) || 0;
    const x = rect.x * W - ex;
    const y = rect.y * H - ex;
    const w = Math.max(1, rect.w * W + ex * 2);
    const h = Math.max(1, rect.h * H + ex * 2);
    // Máscara-modelo já desfocada UMA vez; aqui só é escalada (drawImage),
    // sem rodar blur por quadro/efeito.
    const tpl = this.maskTemplate(shape, feather);
    const pad = tpl._pad;
    const inner = 512 - pad * 2;
    const sx = w / inner;
    const sy = h / inner;
    mc.drawImage(tpl, x - pad * sx, y - pad * sy, 512 * sx, 512 * sy);
    this._maskCache.set(key, mask);
    while (this._maskCache.size > 24) {
      const oldest = this._maskCache.keys().next().value;
      const canvas = this._maskCache.get(oldest);
      this._maskCache.delete(oldest);
      this.layers.release(canvas);
    }
    return mask;
  }

  /** Modelo de máscara 512×512 desfocado uma única vez por forma/pena. */
  maskTemplate(shape, feather) {
    if (!this._maskTemplates) this._maskTemplates = new Map();
    const key = `${shape}|${feather}`;
    const hit = this._maskTemplates.get(key);
    if (hit) return hit;
    const S = 512;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const mc = c.getContext('2d');
    const pad = Math.max(4, Math.round(Number(feather) || 0) * 3);
    const inner = S - pad * 2;
    mc.filter = Number(feather) > 0 ? `blur(${Number(feather)}px)` : 'none';
    mc.fillStyle = '#fff';
    if (shape === 'ellipse') {
      mc.beginPath();
      mc.ellipse(S / 2, S / 2, inner / 2, inner / 2, 0, 0, Math.PI * 2);
      mc.fill();
    } else if (shape === 'rounded') {
      mc.beginPath();
      const r = inner * 0.18;
      if (mc.roundRect) mc.roundRect(pad, pad, inner, inner, r); else mc.rect(pad, pad, inner, inner);
      mc.fill();
    } else {
      mc.fillRect(pad, pad, inner, inner);
    }
    c._pad = pad;
    this._maskTemplates.set(key, c);
    return c;
  }

  applyMask(layer, rect, shape = 'rect', feather = 12, expand = 0) {
    if (!rect) return layer;
    // A máscara fica em cache (não devolver ao pool: ele limparia o canvas).
    const mask = this.maskCanvas(rect, shape, feather, expand);
    const lc = layer.getContext('2d');
    lc.save();
    lc.globalCompositeOperation = 'destination-in';
    lc.filter = 'none';
    lc.drawImage(mask, 0, 0);
    lc.restore();
    return layer;
  }

  applyEffectLayer(clip, time) {
    const mod = this.registry.get(clip.effectId);
    if (!mod) return false;
    const env0 = this.envFor(clip, time);
    const params = this.registry.evalParams(clip.effectId, clip, env0);
    const tcfg = mod.tracking || {};
    let rects = tcfg.detector ? this.tracking.effectRects(clip, time, this) : [];
    const detector = (clip.tracking && clip.tracking.type) || tcfg.detector || '';
    const metrics = metricsFromRects(rects, detector);
    const cond = evaluateConditions(clip.conditions, metrics, { clipId: clip.id, time });
    // VÁRIOS rostos/mãos no mesmo quadro: o efeito é aplicado uma vez por
    // sujeito, com as âncoras daquele rosto. Antes só rects[0] era usado, então
    // o segundo rosto em diante nunca recebia nada.
    const perSubject = rects.length > 1 && (detector === 'face' || detector === 'hand' || detector === 'pose');
    if (!cond.active && !perSubject) {
      this._activeTracking.push({ clip, missing: true, label: mod.name, conditions: false });
      return false;
    }
    // A intensidade do gatilho (env.power) vai por sujeito, mais abaixo.
    let regionPolys = [];
    if ((clip.tracking && clip.tracking.region) || (tcfg && tcfg.region)) {
      try { regionPolys = this.tracking.effectRegionPolygons(clip, time, this); } catch (e) { regionPolys = []; }
      if (!regionPolys.length) return false;
      // A máscara de região pode ser usada mesmo sem detector dedicado.
      if (!rects.length) rects = [{ x: 0, y: 0, w: 1, h: 1 }];
    }
    const rect = rects[0] || null;
    if (tcfg.detector && !rect) {
      // effect needs tracking but none available: do nothing (keep transparent behavior)
      this._activeTracking.push({ clip, missing: true, label: mod.name });
      return false;
    }
    const mode = tcfg.mode || 'full';
    const maskShape = tcfg.shape || (tcfg.detector === 'face' ? 'ellipse' : 'rounded');
    const feather = params.chromaFeather != null ? Number(params.chromaFeather)
      : params.feather != null ? Number(params.feather)
        : tcfg.feather != null ? tcfg.feather : 14;
    const expand = params.chromaExpand != null ? Number(params.chromaExpand)
      : params.expand != null ? Number(params.expand) : (tcfg.expand || 0);
    const hasComposite = typeof mod.applyToComposite === 'function' || typeof mod.apply === 'function';
    const hasFilter = typeof mod.filter === 'function';
    const hasPixels = typeof mod.pixels === 'function';
    const multi = perSubject && !regionPolys.length;
    // Uma passada por rosto/mão (métricas daquele sujeito). `first` marca a
    // primeira que desenha: filtro/pixels/script valem para o quadro inteiro.
    const plans = subjectPlans(multi ? rects : (rect ? [rect] : []), detector, clip.conditions, { clipId: clip.id, time });
    let applied = false;
    for (const plan of plans) {
      const one = plan.rect;
      const first = plan.first;
      const onePower = clamp(plan.condition.level == null ? 1 : plan.condition.level, 0, 1);
      const env = { ...env0, params, rect: one, rects, effect: clip, metrics: plan.metrics, condition: plan.condition, power: onePower, regionPolys };
      let target = this.ctx;
      let temp = null;
      if (mode === 'mask' || mode === 'object' || regionPolys.length || onePower < 0.999) {
        temp = this.layers.acquire(this.W, this.H);
        temp.getContext('2d').drawImage(this.canvas, 0, 0);
        target = temp.getContext('2d');
      }
      // Filtro/pixels valem para o quadro: só na primeira passada.
      if (first && hasFilter && !hasComposite) {
        const f = this.registry.buildFilter(clip.effectId, params, env);
        if (f) {
          const filtered = this.layers.acquire(this.W, this.H);
          const fc = filtered.getContext('2d');
          fc.filter = f;
          fc.drawImage(this.canvas, 0, 0);
          target.clearRect(0, 0, this.W, this.H);
          target.drawImage(filtered, 0, 0);
          this.layers.release(filtered);
        }
      }
      if (first && hasPixels) {
        try {
          let img = target.getImageData(0, 0, this.W, this.H);
          img = this.registry.runPixels(clip.effectId, img, params, env);
          target.putImageData(img, 0, 0);
        } catch (e) { /* noop */ }
      }
      if (hasComposite) {
        try {
          if (typeof mod.applyToComposite === 'function') mod.applyToComposite(target, this.W, this.H, params, env);
          else mod.apply(target, this.W, this.H, params, env);
        } catch (e) { console.error('[effect layer]', clip.effectId, e); }
      }
      if (typeof mod.draw === 'function') {
        try { mod.draw(target, this.W, this.H, params, env); } catch (e) { console.error('[effect draw]', clip.effectId, e); }
      }
      // Efeitos GPU: o shader recebe o canvas atual como textura e devolve o
      // resultado já processado. No Windows isso é Direct3D via ANGLE.
      if (first && mod.gpu && this.gpu && this.gpu.available) {
        const progressParam = mod.params.find((param) => param.key === 'progress');
        const defaultProgress = progressParam && Number(progressParam.default);
        const progressKeyframed = !!(clip.keyframes && Object.keys(clip.keyframes).some((k) => k.endsWith('param.progress')));
        const progressCustomized = clip.params && clip.params.progress != null
          && Number(clip.params.progress) !== defaultProgress;
        const gpuParams = mod.gpuAutoProgress
          ? {
            ...params,
            ...(mod.gpuKind != null ? { kind: mod.gpuKind } : {}),
            __progressSet: progressCustomized || progressKeyframed,
          }
          : params;
        this.gpu.apply(mod.gpu, target, this.W, this.H, gpuParams, env);
      }
      if (temp) {
        if (regionPolys.length) this.applyPolygonMask(temp, regionPolys, params.feather != null ? Number(params.feather) : 2);
        else if ((mode === 'mask' || mode === 'object') && one) this.applyMask(temp, one, maskShape, feather, expand);
        this.ctx.save();
        this.ctx.globalAlpha = clamp(Number(clip.opacity == null ? 1 : clip.opacity), 0, 1) * onePower;
        this.ctx.globalCompositeOperation = this.blendMode(clip.blend);
        this.ctx.drawImage(temp, 0, 0);
        this.ctx.restore();
        this.layers.release(temp);
      }
      if (first && clip.script) this.runScript(clip.script, temp ? temp.getContext('2d') : this.ctx, this.W, this.H, env, params);
      if (one) this._activeTracking.push({ clip, rect: one, label: mod.name });
      applied = true;
    }
    return applied;
  }

  applyLutLayer(clip, time) {
    const mod = this.registry.get(clip.lutId || clip.effectId);
    if (!mod) return false;
    const env0 = this.envFor(clip, time);
    const params = this.registry.evalParams(mod.id, { ...clip, effectId: mod.id, params: clip.params }, env0);
    const env = { ...env0, params };
    if (typeof mod.filter === 'function') {
      const f = mod.filter(params, env);
      if (f) {
        const tmp = this.layers.acquire(this.W, this.H);
        const tc = tmp.getContext('2d');
        tc.filter = f;
        tc.drawImage(this.canvas, 0, 0);
        this.ctx.clearRect(0, 0, this.W, this.H);
        this.ctx.drawImage(tmp, 0, 0);
        this.layers.release(tmp);
      }
    } else if (typeof mod.applyToComposite === 'function') {
      try { mod.applyToComposite(this.ctx, this.W, this.H, params, env); } catch (e) { /* noop */ }
    } else if (typeof mod.pixels === 'function') {
      try {
        let img = this.ctx.getImageData(0, 0, this.W, this.H);
        img = this.registry.runPixels(mod.id, img, params, env);
        this.ctx.putImageData(img, 0, 0);
      } catch (e) { /* noop */ }
    }
    if (typeof mod.draw === 'function') {
      try { mod.draw(this.ctx, this.W, this.H, params, env); } catch (e) { console.error('[lut draw]', mod.id, e); }
    }
    return true;
  }

  drawOverlay(time) {
    const c = this.octx;
    if (!c) return;
    c.clearRect(0, 0, this.W, this.H);
    if (this.showGuides) {
      c.strokeStyle = 'rgba(255,255,255,.18)';
      c.lineWidth = 1;
      for (let i = 1; i < 3; i++) {
        c.beginPath(); c.moveTo((this.W * i) / 3, 0); c.lineTo((this.W * i) / 3, this.H); c.stroke();
        c.beginPath(); c.moveTo(0, (this.H * i) / 3); c.lineTo(this.W, (this.H * i) / 3); c.stroke();
      }
      c.strokeStyle = 'rgba(255,80,120,.35)';
      c.strokeRect(this.W * 0.05, this.H * 0.05, this.W * 0.9, this.H * 0.9);
    }
    if (this.showTracking && this.tracking) {
      const boxes = this.tracking.overlayBoxes(time, this);
      const colors = ['#22d3ee', '#f472b6', '#facc15', '#4ade80', '#a78bfa', '#fb923c'];
      for (const b of boxes) {
        const col = colors[b.id % colors.length];
        c.strokeStyle = col;
        c.lineWidth = 2;
        c.strokeRect(b.x * this.W, b.y * this.H, b.w * this.W, b.h * this.H);
        c.fillStyle = col;
        c.font = '600 12px Inter, system-ui, sans-serif';
        c.fillText(b.label, b.x * this.W + 3, Math.max(12, b.y * this.H - 5));
      }
    }
    for (const t of this._activeTracking) {
      if (t.rect) {
        c.strokeStyle = 'rgba(139,92,246,.9)';
        c.setLineDash([6, 4]);
        c.strokeRect(t.rect.x * this.W, t.rect.y * this.H, t.rect.w * this.W, t.rect.h * this.H);
        c.setLineDash([]);
      } else if (t.missing) {
        c.fillStyle = 'rgba(239,68,68,.85)';
        c.font = '600 12px Inter, system-ui, sans-serif';
        c.fillText('Rastreio ausente: ' + t.label, 12, 20);
      }
    }
    this.drawSelection(time);
  }

  /** Contorno do clipe selecionado: mostra onde ele está e dá alça de escala. */
  drawSelection(time) {
    const c = this.octx;
    if (!c) return;
    const clip = this.state.primaryClip ? this.state.primaryClip() : null;
    if (!clip || clip.type === 'effect' || clip.type === 'lut' || clip.type === 'audio') return;
    if (time < clip.start || time >= clip.start + clip.duration) return;
    const r = this.clipRect(clip, time);
    const x = r.x * this.W;
    const y = r.y * this.H;
    const w = r.w * this.W;
    const h = r.h * this.H;
    c.save();
    c.strokeStyle = 'rgba(34,211,238,.9)';
    c.lineWidth = 1.5;
    c.setLineDash([5, 3]);
    c.strokeRect(x, y, w, h);
    c.setLineDash([]);
    const hs = 6;
    c.fillStyle = '#22d3ee';
    for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
      c.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
    }
    // alça de movimento no centro
    c.beginPath();
    c.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}
