import { bus } from '../core/bus.js';
import { uid, clamp } from '../core/util.js';
import { keyframeValue } from './keyframes.js';

export class EffectRegistry {
  constructor(api, init) {
    this.api = api;
    this.init = init;
    this.modules = new Map();
    this.errors = [];
    this.loaded = false;
    this.assetsBase = init.paths.assetsBase;
  }

  async load() {
    this.modules.clear();
    this.errors = [];
    let list = [];
    try { list = await this.api.effects.list(); } catch (e) { this.errors.push({ file: '(lista)', message: e.message }); }
    for (const item of list) {
      try {
        const mod = await this.importCode(item.code, item.file);
        const def = mod.default || mod;
        if (!def || typeof def !== 'object') throw new Error('sem export default válido');
        const meta = {
          ...def,
          id: def.id || item.id,
          name: def.name || item.name,
          category: def.category || item.category,
          file: item.file,
          builtin: item.builtin,
          params: Array.isArray(def.params) ? def.params : [],
        };
        // Todo efeito de ÁUDIO ganha o controle universal "Força" (0 = sem
        // efeito, 1 = como definido pelo autor, 2 = o dobro de intensidade).
        // É a plaquinha do efeito na timeline que mostra esse ajuste.
        if (meta.category === 'audio') {
          const params = meta.params.slice();
          if (!params.some((p) => p && p.key === 'strength')) {
            params.push({ key: 'strength', label: 'Força / Volume', min: 0, max: 2, step: 0.01, default: 1 });
          }
          meta.params = params;
        }
        this.modules.set(meta.id, meta);
      } catch (e) {
        this.errors.push({ file: item.file, message: e.message });
        console.error('[effects] load', item.file, e);
      }
    }
    this.loaded = true;
    bus.emit('effects:loaded', { count: this.modules.size, errors: this.errors });
    return this;
  }

  async importCode(code, file = 'inline') {
    const blob = new Blob([code], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    try {
      const mod = await import(/* webpackIgnore: true */ url);
      return mod;
    } catch (e) {
      throw new Error(`${file}: ${e.message}`);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  get(id) { return this.modules.get(id) || null; }
  byCategory(cat) { return [...this.modules.values()].filter((m) => m.category === cat); }
  all() { return [...this.modules.values()]; }
  video() { return this.byCategory('video'); }
  audio() { return this.byCategory('audio'); }
  text() { return this.byCategory('text'); }
  lut() { return this.byCategory('lut'); }
  tracking() { return this.byCategory('tracking'); }

  defaults(effectId, state) {
    const mod = this.get(effectId);
    if (!mod) return {};
    const base = {};
    for (const p of mod.params) base[p.key] = p.default;
    const saved = state && state.effectDefaults(effectId);
    return { ...base, ...(saved || {}) };
  }

  createParams(effectId, state) {
    return this.defaults(effectId, state);
  }

  makeEffectRef(effectId, state) {
    const mod = this.get(effectId);
    const ref = { id: uid('fx'), effectId, params: this.createParams(effectId, state), mods: {}, enabled: true, tracking: null };
    // Efeitos reativos já nascem com o gatilho certo (boca, sorriso, olhos).
    if (mod && Array.isArray(mod.defaultConditions) && mod.defaultConditions.length) {
      ref.conditions = mod.defaultConditions.map((c) => ({ ...c }));
    }
    return ref;
  }

  evalParams(effectId, ref, env) {
    const mod = this.get(effectId);
    if (!mod) return ref.params || {};
    const out = { ...this.defaults(effectId, env.state), ...(ref.params || {}) };
    const mods = ref.mods || {};
    const audio = env.audio || {};
    for (const p of mod.params) {
      const m = mods[p.key];
      if (!m || !m.enabled) continue;
      const src = audio[m.source || 'level'] || 0;
      const range = (p.max != null && p.min != null) ? (p.max - p.min) : 1;
      const base = out[p.key] != null ? Number(out[p.key]) : Number(p.default) || 0;
      const amt = Number(m.amount == null ? 0.5 : m.amount);
      let v = base + src * amt * range;
      if (p.min != null) v = Math.max(p.min, v);
      if (p.max != null) v = Math.min(p.max, v);
      out[p.key] = v;
    }
    // Keyframes de parâmetros do efeito (◆ ao lado de cada slider no inspetor).
    if (ref.keyframes && Object.keys(ref.keyframes).length) {
      const host = { start: env.clip ? env.clip.start : 0, keyframes: ref.keyframes };
      const t = env.time == null ? 0 : env.time;
      for (const p of mod.params) {
        const path = `param.${p.key}`;
        if (!ref.keyframes[path] || !ref.keyframes[path].length) continue;
        const v = Number(keyframeValue(host, path, t, out[p.key]));
        if (Number.isFinite(v)) out[p.key] = v;
      }
    }
    return out;
  }

  buildFilter(effectId, params, env) {
    const mod = this.get(effectId);
    if (!mod || typeof mod.filter !== 'function') return '';
    try {
      const f = mod.filter(params, env);
      return typeof f === 'string' ? f : '';
    } catch (e) {
      console.error('[effect filter]', effectId, e);
      return '';
    }
  }

  runPixels(effectId, imageData, params, env) {
    const mod = this.get(effectId);
    if (!mod || typeof mod.pixels !== 'function') return imageData;
    try {
      const r = mod.pixels(imageData, params, env);
      return r || imageData;
    } catch (e) {
      console.error('[effect pixels]', effectId, e);
      return imageData;
    }
  }

  runDraw(effectId, ctx, w, h, params, env) {
    const mod = this.get(effectId);
    if (!mod) return;
    try {
      if (typeof mod.draw === 'function') mod.draw(ctx, w, h, params, env);
      else if (typeof mod.applyToComposite === 'function') mod.applyToComposite(ctx, w, h, params, env);
      else if (typeof mod.apply === 'function') mod.apply(ctx, w, h, params, env);
    } catch (e) {
      console.error('[effect draw]', effectId, e);
    }
  }

  runComposite(effectId, ctx, w, h, params, env) {
    const mod = this.get(effectId);
    if (!mod) return;
    try {
      if (typeof mod.applyToComposite === 'function') mod.applyToComposite(ctx, w, h, params, env);
      else if (typeof mod.apply === 'function') mod.apply(ctx, w, h, params, env);
      else if (typeof mod.filter === 'function') {
        const f = mod.filter(params, env);
        if (f) {
          const tmp = document.createElement('canvas');
          tmp.width = w; tmp.height = h;
          const tctx = tmp.getContext('2d');
          tctx.filter = f;
          tctx.drawImage(ctx.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(tmp, 0, 0);
        }
      }
    } catch (e) {
      console.error('[effect composite]', effectId, e);
    }
  }

  textRenderer(effectId) {
    const mod = this.get(effectId);
    if (!mod) return null;
    return mod.text || (typeof mod.renderText === 'function' ? { render: mod.renderText } : null);
  }

  hasAudio(effectId) {
    const mod = this.get(effectId);
    return !!(mod && (mod.audio || typeof mod.audioCreate === 'function' || mod.audio));
  }

  async createAudioChain(effectId, ctx, params, env) {
    const mod = this.get(effectId);
    if (!mod) return null;
    let chain = null;
    try {
      if (mod.audio && typeof mod.audio.create === 'function') chain = await mod.audio.create(ctx, params, env);
      else if (typeof mod.audioCreate === 'function') chain = await mod.audioCreate(ctx, params, env);
    } catch (e) {
      console.error('[effect audio]', effectId, e);
    }
    if (!chain || !chain.input || !chain.output) return null;
    return this.applyAudioStrength(ctx, chain, params);
  }

  /**
   * Envelope universal de "Força / Volume" em volta da cadeia do efeito de
   * áudio: é um ganho de saída de 0 a 2 (1 devolve a cadeia original).
   * Fica na plaquinha do efeito, igual ao volume de um clipe.
   */
  applyAudioStrength(ctx, chain, params) {
    const s = params && params.strength != null ? Number(params.strength) : 1;
    if (!Number.isFinite(s) || Math.abs(s - 1) < 0.001) return chain;
    if (typeof ctx.createGain !== 'function') return chain;
    const strength = Math.max(0, Math.min(2, s));
    const output = ctx.createGain();
    output.gain.value = strength;
    try { chain.output.connect(output); } catch (e) { return chain; }
    return {
      input: chain.input,
      output,
      update(np) {
        const v = Math.max(0, Math.min(2, np && np.strength != null ? Number(np.strength) : 1));
        const t = typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;
        try { output.gain.setTargetAtTime(v, t, 0.02); } catch (e2) { output.gain.value = v; }
        if (chain.update) chain.update(np);
      },
      dispose() {
        try { chain.dispose && chain.dispose(); } catch (e2) { /* noop */ }
        try { output.disconnect(); } catch (e2) { /* noop */ }
      },
    };
  }
}

export const AUDIO_MOD_SOURCES = [
  { value: 'level', label: 'Volume geral' },
  { value: 'bass', label: 'Graves (batida)' },
  { value: 'mid', label: 'Médios' },
  { value: 'treble', label: 'Agudos' },
  { value: 'beat', label: 'Detecção de batida' },
];
