import { keyframeValue } from './keyframes.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* Impulso de reverb reaproveitado por contexto (preview e render offline). */
const IR_CACHE = new WeakMap();
function audioImpulse(ctx, decay = 2.4, seconds = 2.6) {
  let byKey = IR_CACHE.get(ctx);
  if (!byKey) { byKey = new Map(); IR_CACHE.set(ctx, byKey); }
  const key = `${decay}|${seconds}`;
  if (byKey.has(key)) return byKey.get(key);
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * Math.max(0.1, seconds));
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  byKey.set(key, buf);
  return buf;
}

function driveCurve(amount = 0.6) {
  const n = 1024;
  const curve = new Float32Array(n);
  const k = Math.max(0.5, amount * 60);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return curve;
}

function crushCurve(steps = 6) {
  const n = 1024;
  const curve = new Float32Array(n);
  const levels = Math.max(2, Math.round(steps));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.round(x * levels) / levels;
  }
  return curve;
}

export class AudioEngine {
  constructor(state, registry) {
    this.state = state;
    this.registry = registry;
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.recordDest = null;
    this.sources = [];
    this.buffers = new Map();
    this.reversed = new Map();
    this.decodePromises = new Map();
    this.soundBuffers = new Map();
    this.audioEnv = { level: 0, bass: 0, mid: 0, treble: 0, beat: 0, _hist: [], _lastBeat: 0 };
    this.startCtxTime = 0;
    this.startTimeline = 0;
    this.playing = false;
    this.volume = 1;
    this.scheduled = [];
    this.loading = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.82;
      this._freq = new Uint8Array(this.analyser.frequencyBinCount);
      this.recordDest = this.ctx.createMediaStreamDestination();
      this.master.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.master.connect(this.recordDest);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(2, v));
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
  }

  audioUrl(media) {
    if (!media) return '';
    if (media.audioUrl) return media.audioUrl;
    if (media.kind === 'audio') return media.src;
    return '';
  }

  /**
   * Som personalizado salvo para um efeito (aba Propriedades → Editar áudio).
   * Fica guardado em settings.effectSounds[effectId] e vale para TODAS as
   * vezes que aquele efeito for usado, já com início/fim ajustados.
   */
  effectSoundFor(effectId) {
    const map = this.state && this.state.settings && this.state.settings.effectSounds;
    const cfg = map && effectId ? map[effectId] : null;
    if (!cfg || !cfg.mediaId) return null;
    let media = null;
    try { media = this.state.media(cfg.mediaId); } catch (e) { media = null; }
    if (!media) return null;
    const url = this.audioUrl(media) || media.src;
    if (!url) return null;
    const total = Math.max(0.05, Number(media.duration) || 0.05);
    const inS = Math.max(0, Math.min(Number(cfg.in) || 0, Math.max(0, total - 0.03)));
    const outS = Math.max(inS + 0.03, Math.min(cfg.out == null ? total : Number(cfg.out), total));
    return {
      url,
      in: inS,
      out: outS,
      length: Math.max(0.03, outS - inS),
      volume: Math.max(0, Math.min(2, cfg.volume == null ? 1 : Number(cfg.volume))),
      offset: Math.max(0, Number(cfg.offset) || 0),
    };
  }

  async decode(media) {
    if (!media) return null;
    if (this.buffers.has(media.id)) return this.buffers.get(media.id);
    if (this.decodePromises.has(media.id)) return this.decodePromises.get(media.id);
    const p = (async () => {
      const url = this.audioUrl(media);
      if (!url) return null;
      try {
        const ctx = this.ensure();
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const arr = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr.slice(0));
        this.buffers.set(media.id, buf);
        return buf;
      } catch (e) {
        console.warn('[audio] decode falhou', media.name, e.message);
        this.buffers.set(media.id, null);
        return null;
      } finally { this.decodePromises.delete(media.id); }
    })();
    this.decodePromises.set(media.id, p);
    return p;
  }

  /** Buffer invertido (para clipes com "Reverter" ligado). */
  reversedBuffer(media, buf) {
    if (!buf) return null;
    if (this.reversed.has(media.id)) return this.reversed.get(media.id);
    try {
      const rev = this.ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
      for (let ch = 0; ch < buf.numberOfChannels; ch++) {
        const src = buf.getChannelData(ch);
        const dst = rev.getChannelData(ch);
        for (let i = 0, j = src.length - 1; i < src.length; i++, j--) dst[i] = src[j];
      }
      this.reversed.set(media.id, rev);
      return rev;
    } catch (e) { return buf; }
  }

  async decodeSound(url) {
    if (this.soundBuffers.has(url)) return this.soundBuffers.get(url);
    const p = (async () => {
      try {
        const ctx = this.ensure();
        const res = await fetch(url);
        const arr = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr);
        this.soundBuffers.set(url, buf);
        return buf;
      } catch (e) { console.warn('[audio] som do efeito falhou', url, e.message); this.soundBuffers.set(url, null); return null; }
    })();
    this.soundBuffers.set(url, p);
    const buf = await p;
    this.soundBuffers.set(url, buf);
    return buf;
  }

  trackFor(clip) {
    return this.state.project.tracks.find((t) => t.clips.includes(clip));
  }

  audioClips() {
    const out = [];
    for (const track of this.state.project.tracks) {
      if (track.type === 'audio') {
        if (track.muted) continue;
        for (const c of track.clips) {
          if (!c.enabled || !c.mediaId || c.muteAudio) continue;
          const m = this.state.media(c.mediaId);
          if (m && m.muted) continue;
          out.push({ clip: c, track });
        }
      } else if (track.type === 'video') {
        if (track.muted) continue;
        for (const c of track.clips) {
          if (!c.enabled || !c.mediaId || c.muteAudio) continue;
          const m = this.state.media(c.mediaId);
          if (m && m.muted) continue;
          if (m && m.hasAudio) out.push({ clip: c, track });
        }
      }
    }
    return out;
  }

  /** Efeitos de áudio soltos na timeline (viram faixa FX, como os de vídeo). */
  audioEffectClips() {
    const out = [];
    const tracks = this.state.project.tracks;
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      if (t.type !== 'effect' || t.hidden) continue;
      for (const c of t.clips) {
        if (!c.enabled || !c.effectId) continue;
        const mod = this.registry.get(c.effectId);
        if (!mod) continue;
        // Efeito de áudio solto OU efeito de vídeo com processamento de áudio
        // embutido (`audioFx`): o vídeo passa a tratar o som geral embaixo dele.
        const isAudio = mod.category === 'audio' && (mod.audio || typeof mod.audioCreate === 'function');
        const embedded = mod.audioFx && typeof mod.audioFx === 'object';
        if (!isAudio && !embedded) continue;
        out.push({ clip: c, track: t, trackIndex: i, mod });
      }
    }
    return out;
  }

  /** Valor de volume (0..2) do clipe no instante local. */
  volumeAt(clip, local) {
    let v = Number(keyframeValue(clip, 'volume', clip.start + local, clip.volume == null ? 1 : clip.volume));
    const pts = Array.isArray(clip.volumePoints) ? clip.volumePoints : null;
    if (pts && pts.length) {
      const sorted = [...pts].sort((a, b) => a.t - b.t);
      if (local <= sorted[0].t) v = Number(sorted[0].v);
      else if (local >= sorted[sorted.length - 1].t) v = Number(sorted[sorted.length - 1].v);
      else {
        for (let i = 0; i < sorted.length - 1; i++) {
          const a = sorted[i];
          const b = sorted[i + 1];
          if (local >= a.t && local <= b.t) {
            const k = b.t > a.t ? (local - a.t) / (b.t - a.t) : 0;
            v = Number(a.v) + (Number(b.v) - Number(a.v)) * k;
            break;
          }
        }
      }
    }
    const fadeIn = Math.max(0, Number(clip.fadeIn) || 0);
    const fadeOut = Math.max(0, Number(clip.fadeOut) || 0);
    if (fadeIn > 0 && local < fadeIn) v *= Math.max(0, local / fadeIn);
    const rem = clip.duration - local;
    if (fadeOut > 0 && rem < fadeOut) v *= Math.max(0, rem / fadeOut);
    return Math.max(0, Math.min(2, v));
  }

  async prepare(fromTime) {
    const clips = this.audioClips().filter(({ clip }) => clip.start + clip.duration > fromTime);
    const medias = [...new Map(clips.map(({ clip }) => [clip.mediaId, this.state.media(clip.mediaId)])).values()].filter(Boolean);
    await Promise.all(medias.map((m) => this.decode(m)));
    return true;
  }

  buildGainEnvelope(clip, elapsed, duration) {
    const pts = 48;
    const curve = new Float32Array(pts);
    for (let i = 0; i < pts; i++) {
      const local = elapsed + (duration * i) / (pts - 1);
      curve[i] = Math.max(0, Math.min(2, this.volumeAt(clip, local)));
    }
    return curve;
  }

  /** Equalização simples por clipe (3 bandas) + efeitos de áudio soltos na timeline. */
  createEqChain(clip) {
    const ctx = this.ensure();
    const eq = clip.eq || {};
    const low = Number(keyframeValue(clip, 'eq.low', clip.start, Number(eq.low) || 0));
    const mid = Number(keyframeValue(clip, 'eq.mid', clip.start, Number(eq.mid) || 0));
    const high = Number(keyframeValue(clip, 'eq.high', clip.start, Number(eq.high) || 0));
    if (!low && !mid && !high) return null;
    const input = ctx.createGain();
    const output = ctx.createGain();
    const l = ctx.createBiquadFilter();
    l.type = 'lowshelf'; l.frequency.value = 220; l.gain.value = low;
    const m = ctx.createBiquadFilter();
    m.type = 'peaking'; m.frequency.value = 1000; m.Q.value = 0.9; m.gain.value = mid;
    const h = ctx.createBiquadFilter();
    h.type = 'highshelf'; h.frequency.value = 4200; h.gain.value = high;
    input.connect(l).connect(m).connect(h).connect(output);
    return { input, output, chain: [l, m, h] };
  }

  /**
   * Efeitos de áudio da timeline que cobrem a posição do clipe. Só valem para
   * fontes de áudio que estão ABAIXO da faixa do efeito (como no vídeo).
   */
  timelineChainsFor(audioClip, trackIndex) {
    const out = [];
    for (const fx of this.audioEffectClips()) {
      if (fx.trackIndex >= trackIndex) continue;
      const overlapStart = Math.max(fx.clip.start, audioClip.start);
      const overlapEnd = Math.min(fx.clip.start + fx.clip.duration, audioClip.start + audioClip.duration);
      if (overlapEnd <= overlapStart + 0.01) continue;
      out.push(fx);
    }
    return out;
  }

  async play(fromTime) {
    this.stop();
    const ctx = this.ensure();
    this.playing = true;
    this.startTimeline = fromTime;
    const tracks = this.state.project.tracks;
    const clips = this.audioClips().filter(({ clip }) => clip.start + clip.duration > fromTime + 0.001);
    const medias = [...new Set(clips.map(({ clip }) => clip.mediaId))];
    await Promise.all(medias.map((id) => this.decode(this.state.media(id))));
    if (!this.playing) return;
    // Sons embutidos dos efeitos: decodificados AQUI, em paralelo, antes de
    // marcar o início do relógio. Antes eles eram decodificados um a um dentro
    // do play(); isso estourava a tolerância do player, que cancelava o áudio
    // inteiro — o vídeo ficava mudo só por ter um efeito com som na timeline.
    let effectSounds = [];
    try { effectSounds = await this.preloadEffectSounds(fromTime); } catch (e) { console.warn('[audio] sons:', e.message); }
    if (!this.playing) return;
    this.startCtxTime = ctx.currentTime + 0.08;
    const effectAudioClips = this.audioEffectClips();
    for (const { clip, track } of clips) {
      try {
      const media = this.state.media(clip.mediaId);
      if (!media) continue;
      const buf = this.buffers.get(media.id);
      if (!buf) continue;
      const trackIndex = tracks.indexOf(track);
      const clipStart = Math.max(clip.start, fromTime);
      const when = this.startCtxTime + (clipStart - fromTime);
      const elapsed = clipStart - clip.start;
      const playDur = clip.duration - elapsed;
      if (playDur <= 0.01) continue;
      const speed = Math.max(0.05, Number(clip.speed) || 1);
      let source = buf;
      let offset;
      if (clip.reverse) {
        source = this.reversedBuffer(media, buf);
        const outPoint = (Number(clip.in) || 0) + clip.duration * speed;
        offset = Math.max(0, source.duration - outPoint) + elapsed * speed;
      } else {
        offset = (clip.in || 0) + elapsed * speed;
      }
      const sourceDur = Math.min(playDur * speed, Math.max(0.01, source.duration - offset));
      if (sourceDur <= 0.01) continue;
      const src = ctx.createBufferSource();
      src.buffer = source;
      src.playbackRate.value = speed;
      let node = src;
      const chains = [];
      const eq = this.createEqChain(clip);
      if (eq) { node.connect(eq.input); node = eq.output; chains.push({ dispose: () => { try { eq.chain.forEach((f) => f.disconnect()); } catch (e) { /* noop */ } } }); }
      for (const ref of clip.audioFx || []) {
        if (!ref.enabled) continue;
        const params = this.registry.evalParams(ref.effectId, ref, { state: this.state, audio: this.audioEnv, clip });
        const chain = await this.registry.createAudioChain(ref.effectId, ctx, params, { state: this.state, clip });
        if (chain && chain.input && chain.output) {
          node.connect(chain.input);
          node = chain.output;
          chains.push(chain);
        }
      }
      const gain = ctx.createGain();
      const curve = this.buildGainEnvelope(clip, elapsed, playDur);
      try { gain.gain.setValueCurveAtTime(curve, when, Math.max(0.02, playDur)); } catch (e) { gain.gain.value = clip.volume == null ? 1 : clip.volume; }
      gain.connect(this.master);
      // Efeitos de áudio posicionados na timeline: só valem DENTRO do trecho do
      // efeito. O caminho seco fica aberto fora dele e o processado (wet) só na
      // janela — antes a cadeia ficava no caminho para sempre, e o efeito
      // continuava tocando mesmo depois de acabar na timeline.
      const fxOn = this.timelineFxFor(clip, trackIndex, effectAudioClips, clip.start, clip.start + clip.duration);
      let dry = node;
      if (fxOn.length) {
        dry = ctx.createGain();
        node.connect(dry);
      }
      dry.connect(gain);
      await this.scheduleFxWindow(ctx, node, dry, gain, fxOn, clip, (s) => when + (s - clipStart), chains);
      try {
        src.start(when, Math.max(0, offset), Math.max(0.02, sourceDur));
        src.stop(when + playDur + 0.05);
      } catch (e) { console.warn('[audio] start', e); }
      this.sources.push({ src, gain, chains, clipId: clip.id, trackId: track.id });
      } catch (e) {
        // Um efeito problemático não pode calar TODOS os clipes da timeline.
        console.warn('[audio] clipe', clip && clip.id, e && e.message ? e.message : e);
      }
    }
    // Sons embutidos dos efeitos nunca podem derrubar o áudio principal.
    try { this.scheduleDecodedSounds(effectSounds, fromTime); } catch (e) { console.warn('[audio] sons de efeito:', e.message); }
    this.scheduled = clips;
  }

  /** Efeitos de áudio da timeline que cobrem (parte de) um clipe. */
  timelineFxFor(clip, trackIndex, fxClips, clipStart, clipEnd) {
    const out = [];
    for (const fx of fxClips) {
      if (fx.trackIndex >= trackIndex) continue;
      const os = Math.max(fx.clip.start, clipStart);
      const oe = Math.min(fx.clip.start + fx.clip.duration, clipEnd);
      if (oe <= os + 0.01) continue;
      out.push({ fx, os, oe });
    }
    return out;
  }

  /** Abre/fecha um GainNode nas janelas dadas (fora delas fica no valor base). */
  gateParam(param, windows, at, base = 0) {
    const inv = base === 1 ? 0 : 1;
    try {
      const merged = [];
      for (const w of [...windows].sort((a, b) => a[0] - b[0])) {
        const last = merged[merged.length - 1];
        if (last && w[0] <= last[1]) last[1] = Math.max(last[1], w[1]);
        else merged.push([w[0], w[1]]);
      }
      param.setValueAtTime(base, 0);
      for (const [s, e] of merged) {
        const a = Math.max(0.001, at(s));
        const b = Math.max(a + 0.02, at(e));
        param.setValueAtTime(base, Math.max(0, a - 0.01));
        param.linearRampToValueAtTime(inv, a);
        param.setValueAtTime(inv, b);
        param.linearRampToValueAtTime(base, b + 0.04);
      }
    } catch (e) { /* automação indisponível */ }
  }

  /**
   * Cadeia de áudio de um efeito da timeline: módulos de áudio usam
   * `audio.create`; efeitos de vídeo podem declarar `audioFx` (reverb, echo,
   * drive, underwater…) e o som geral passa por essa cadeia enquanto o clipe
   * do efeito está ativo.
   */
  async createTimelineChain(effectId, ctx, params, env) {
    const chain = await this.registry.createAudioChain(effectId, ctx, params, env);
    if (chain && chain.input && chain.output) return chain;
    const mod = this.registry.get(effectId);
    if (mod && mod.audioFx && typeof mod.audioFx === 'object') return this.buildAudioFxChain(ctx, mod.audioFx);
    return null;
  }

  /**
   * Cadeia pronta de processamento de áudio embutida no efeito de vídeo.
   * Retorna sempre `{ input, output }`; o caminho seco/processado é gerenciado
   * pela janela do clipe em `scheduleFxWindow`.
   */
  buildAudioFxChain(ctx, spec) {
    const s = typeof spec === 'string' ? { preset: spec } : (spec && typeof spec === 'object' ? spec : {});
    const preset = String(s.preset || 'reverb').toLowerCase();
    const input = ctx.createGain();
    const output = ctx.createGain();
    const nodes = [input, output];
    const node = (n) => { if (n) nodes.push(n); return n; };
    const defaults = { reverb: 0.45, echo: 0.4, space: 0.5, muffle: 1, tinny: 1, underwater: 1, drive: 0.8, radio: 1, bitcrush: 0.85, tremolo: 1, flanger: 0.65, warp: 0.7 };
    const mix = Math.max(0, Math.min(1, s.mix == null ? (defaults[preset] == null ? 0.5 : defaults[preset]) : Number(s.mix)));
    const dry = node(ctx.createGain());
    const keepDry = preset === 'reverb' || preset === 'echo' || preset === 'space' || preset === 'flanger' || preset === 'warp';
    dry.gain.value = keepDry ? 1 : Math.max(0, 1 - mix);
    input.connect(dry);
    dry.connect(output);
    const wet = node(ctx.createGain());
    wet.gain.value = mix;
    wet.connect(output);
    if (mix > 0.001) {
      try {
        if (preset === 'reverb') {
          const conv = node(ctx.createConvolver());
          conv.buffer = audioImpulse(ctx, Number(s.decay) || 2.4, Number(s.seconds) || 2.6);
          const tone = node(ctx.createBiquadFilter());
          tone.type = 'lowpass';
          tone.frequency.value = Math.max(300, Number(s.tone) || 7000);
          input.connect(conv); conv.connect(tone); tone.connect(wet);
        } else if (preset === 'echo' || preset === 'space') {
          const delay = node(ctx.createDelay(4));
          delay.delayTime.value = Math.max(0.02, Number(s.time) || (preset === 'space' ? 0.28 : 0.2));
          const fb = node(ctx.createGain());
          fb.gain.value = Math.max(0, Math.min(0.85, s.feedback == null ? (preset === 'space' ? 0.5 : 0.38) : Number(s.feedback)));
          const tone = node(ctx.createBiquadFilter());
          tone.type = 'lowpass';
          tone.frequency.value = Math.max(300, Number(s.tone) || (preset === 'space' ? 3200 : 5200));
          const send = node(ctx.createGain());
          send.gain.value = 0.75;
          input.connect(send); send.connect(delay);
          delay.connect(tone); tone.connect(wet);
          tone.connect(fb); fb.connect(delay);
        } else if (preset === 'muffle') {
          const lp = node(ctx.createBiquadFilter());
          lp.type = 'lowpass';
          lp.frequency.value = Math.max(200, Number(s.freq) || 620);
          lp.Q.value = 0.6;
          input.connect(lp); lp.connect(wet);
        } else if (preset === 'tinny') {
          const hp = node(ctx.createBiquadFilter());
          hp.type = 'highpass';
          hp.frequency.value = Math.max(200, Number(s.freq) || 950);
          const pk = node(ctx.createBiquadFilter());
          pk.type = 'peaking';
          pk.frequency.value = 2600;
          pk.Q.value = 1.2;
          pk.gain.value = Number(s.gain) || 6;
          input.connect(hp); hp.connect(pk); pk.connect(wet);
        } else if (preset === 'underwater') {
          const lp = node(ctx.createBiquadFilter());
          lp.type = 'lowpass';
          lp.frequency.value = Math.max(120, Number(s.freq) || 420);
          lp.Q.value = 1.4;
          const osc = node(ctx.createOscillator());
          osc.type = 'sine';
          osc.frequency.value = 0.35;
          const depth = node(ctx.createGain());
          depth.gain.value = 160;
          osc.connect(depth); depth.connect(lp.frequency);
          try { osc.start(0); } catch (e) { /* noop */ }
          input.connect(lp); lp.connect(wet);
        } else if (preset === 'drive' || preset === 'radio' || preset === 'warp') {
          const pre = node(ctx.createGain());
          pre.gain.value = preset === 'drive' ? 2.2 : 1.6;
          const shaper = node(ctx.createWaveShaper());
          shaper.curve = driveCurve(preset === 'drive' ? 0.85 : 0.5);
          shaper.oversample = '2x';
          let last = shaper;
          if (preset === 'radio') {
            const bp = node(ctx.createBiquadFilter());
            bp.type = 'bandpass';
            bp.frequency.value = Math.max(400, Number(s.freq) || 1500);
            bp.Q.value = 1.1;
            const hp = node(ctx.createBiquadFilter());
            hp.type = 'highpass';
            hp.frequency.value = 320;
            last.connect(bp); bp.connect(hp); last = hp;
          }
          const tone = node(ctx.createBiquadFilter());
          tone.type = 'lowpass';
          tone.frequency.value = Math.max(400, Number(s.tone) || (preset === 'drive' ? 2800 : 2200));
          const gainOut = node(ctx.createGain());
          gainOut.gain.value = 0.7;
          input.connect(pre); pre.connect(shaper); last.connect(tone); tone.connect(gainOut); gainOut.connect(wet);
          if (preset === 'warp') {
            const delay = node(ctx.createDelay(1));
            delay.delayTime.value = 0.004;
            const osc = node(ctx.createOscillator());
            osc.type = 'sine';
            osc.frequency.value = 0.6;
            const depth = node(ctx.createGain());
            depth.gain.value = 0.003;
            osc.connect(depth); depth.connect(delay.delayTime);
            try { osc.start(0); } catch (e) { /* noop */ }
            gainOut.connect(delay); delay.connect(wet);
          }
        } else if (preset === 'bitcrush') {
          const shaper = node(ctx.createWaveShaper());
          shaper.curve = crushCurve(Math.max(2, Number(s.steps) || 6));
          const lp = node(ctx.createBiquadFilter());
          lp.type = 'lowpass';
          lp.frequency.value = Math.max(500, Number(s.tone) || 4200);
          input.connect(shaper); shaper.connect(lp); lp.connect(wet);
        } else if (preset === 'tremolo') {
          const gain = node(ctx.createGain());
          const depth = Math.max(0, Math.min(1, s.depth == null ? 0.85 : Number(s.depth)));
          gain.gain.value = 1 - depth * 0.5;
          const osc = node(ctx.createOscillator());
          osc.type = 'sine';
          osc.frequency.value = Math.max(0.5, Number(s.rate) || 7);
          const depthGain = node(ctx.createGain());
          depthGain.gain.value = depth * 0.5;
          osc.connect(depthGain); depthGain.connect(gain.gain);
          try { osc.start(0); } catch (e) { /* noop */ }
          input.connect(gain); gain.connect(wet);
        } else if (preset === 'flanger') {
          const delay = node(ctx.createDelay(1));
          delay.delayTime.value = 0.0035;
          const osc = node(ctx.createOscillator());
          osc.type = 'sine';
          osc.frequency.value = Math.max(0.05, Number(s.rate) || 0.45);
          const depth = node(ctx.createGain());
          depth.gain.value = 0.0026;
          osc.connect(depth); depth.connect(delay.delayTime);
          try { osc.start(0); } catch (e) { /* noop */ }
          const fb = node(ctx.createGain());
          fb.gain.value = Math.max(0, Math.min(0.8, s.feedback == null ? 0.35 : Number(s.feedback)));
          input.connect(delay); delay.connect(wet); delay.connect(fb); fb.connect(delay);
        } else {
          input.connect(wet);
        }
      } catch (e) {
        try { input.connect(wet); } catch (e2) { /* noop */ }
      }
    }
    return {
      input,
      output,
      update() {},
      dispose() {
        for (const n of nodes) {
          try { if (n.stop) n.stop(); } catch (e) { /* noop */ }
          try { n.disconnect(); } catch (e) { /* noop */ }
        }
      },
    };
  }

  /**
   * Cadeia dos efeitos de áudio da timeline: caminho seco x caminho
   * processado, com o wet limitado à janela de cada efeito.
   */
  async scheduleFxWindow(ctx, node, dry, out, fxOn, clip, at, chains) {
    const intervals = [];
    for (const item of fxOn) {
      let chain = null;
      try {
        const params = this.registry.evalParams(item.fx.clip.effectId, item.fx.clip, { state: this.state, audio: this.audioEnv, clip });
        chain = await this.createTimelineChain(item.fx.clip.effectId, ctx, params, { state: this.state, clip });
      } catch (e) { chain = null; }
      if (!chain || !chain.input || !chain.output) continue;
      const wet = ctx.createGain();
      wet.connect(out);
      node.connect(chain.input);
      chain.output.connect(wet);
      this.gateParam(wet.gain, [[item.os, item.oe]], at, 0);
      intervals.push([item.os, item.oe]);
      if (chains) chains.push(chain);
    }
    if (intervals.length) this.gateParam(dry.gain, intervals, at, 1);
  }

  /** Lista todos os sons embutidos da timeline (clipes, textos e efeitos). */
  collectSounds(fromTime = 0) {
    const project = this.state.project;
    const sounds = [];
    for (const track of project.tracks) {
      if (track.type !== 'effect') continue;
      for (const clip of track.clips) {
        if (!clip.enabled || clip.type !== 'effect' || !clip.effectId) continue;
        const mod = this.registry.get(clip.effectId);
        if (!mod || !Array.isArray(mod.sounds) || !mod.sounds.length) continue;
        for (const snd of mod.sounds) {
          // `delay`/`gain` são os padrões de um som EXTRA (camada). O primeiro
          // som do efeito continua preso ao slider do usuário (offsetParam).
          const fallbackDelay = snd.delay != null ? snd.delay : (snd.offset || 0);
          const fallbackGain = snd.gain != null ? snd.gain : (snd.volume != null ? snd.volume : 1);
          const offset = Number(clip.params && clip.params[snd.offsetParam] != null ? clip.params[snd.offsetParam] : fallbackDelay);
          const vol = Number(clip.params && clip.params[snd.volumeParam] != null ? clip.params[snd.volumeParam] : fallbackGain);
          const at = clip.start + offset;
          if (at + 0.01 < fromTime) continue;
          if (at > clip.start + clip.duration) continue;
          sounds.push({ clip, snd, at, vol });
        }
      }
      for (const clip of track.clips) {
        if (!clip.enabled) continue;
        for (const ref of clip.effects || []) {
          const mod = this.registry.get(ref.effectId);
          if (!mod || !Array.isArray(mod.sounds)) continue;
          for (const snd of mod.sounds) {
            const fallbackDelay = snd.delay != null ? snd.delay : (snd.offset || 0);
            const fallbackGain = snd.gain != null ? snd.gain : (snd.volume != null ? snd.volume : 1);
            const offset = Number(ref.params && ref.params[snd.offsetParam] != null ? ref.params[snd.offsetParam] : fallbackDelay);
            const vol = Number(ref.params && ref.params[snd.volumeParam] != null ? ref.params[snd.volumeParam] : fallbackGain);
            const at = clip.start + offset;
            if (at + 0.01 < fromTime) continue;
            if (at > clip.start + clip.duration) continue;
            sounds.push({ clip, snd, at, vol });
          }
        }
      }
    }
    // Sons de modelos de texto (ex.: letras caindo batendo no chão).
    for (const track of project.tracks) {
      if (track.type !== 'video') continue;
      for (const clip of track.clips) {
        if (!clip.enabled || clip.type !== 'text' || !clip.text) continue;
        const mod = this.registry.get(clip.text.templateId);
        if (!mod || !Array.isArray(mod.sounds) || !mod.sounds.length) continue;
        for (const snd of mod.sounds) {
          const prm = clip.text.params || {};
          const fallbackDelay = snd.delay != null ? snd.delay : (snd.offset || 0);
          const fallbackGain = snd.gain != null ? snd.gain : (snd.volume != null ? snd.volume : 1);
          const offset = Number(prm[snd.offsetParam] != null ? prm[snd.offsetParam] : fallbackDelay);
          const vol = Number(prm[snd.volumeParam] != null ? prm[snd.volumeParam] : fallbackGain);
          const at = clip.start + offset;
          if (at + 0.01 < fromTime) continue;
          if (at > clip.start + clip.duration) continue;
          sounds.push({ clip, snd, at, vol });
        }
      }
    }
    // Áudio personalizado do efeito (carregado pelo usuário e salvo por id).
    const seenCustom = new Set();
    const pushCustom = (clip, effectId) => {
      if (!clip || !effectId) return;
      const key = `${clip.id}|${effectId}`;
      if (seenCustom.has(key)) return;
      const snd = this.effectSoundFor(effectId);
      if (!snd) return;
      const at = clip.start + snd.offset;
      if (at + 0.01 < fromTime) return;
      if (at > clip.start + clip.duration) return;
      seenCustom.add(key);
      sounds.push({ clip, snd: { file: '', url: snd.url, custom: true }, at, vol: snd.volume, offset: snd.in, dur: snd.length });
    };
    for (const track of project.tracks) {
      for (const clip of track.clips || []) {
        if (!clip.enabled) continue;
        if (clip.type === 'effect' && clip.effectId) pushCustom(clip, clip.effectId);
        for (const ref of clip.effects || []) {
          if (ref.enabled === false) continue;
          pushCustom(clip, ref.effectId);
        }
      }
    }
    return sounds;
  }

  /** Decodifica em paralelo todos os sons embutidos que ainda vão tocar. */
  async preloadEffectSounds(fromTime = 0) {
    let sounds = [];
    try { sounds = this.collectSounds(fromTime).filter((s) => s.at + 0.01 >= fromTime); } catch (e) {
      console.warn('[audio] collectSounds:', e.message);
      return [];
    }
    await Promise.all(sounds.map((s) => {
      const file = s.snd.file || '';
      s.url = s.snd.url || (/^https?:/i.test(file) ? file : `${this.registry.assetsBase}/sfx/${file}`);
      return this.decodeSound(s.url).catch(() => null);
    }));
    return sounds;
  }

  /**
   * Agenda sons já decodificados. Cada som NUNCA passa do fim do clipe do
   * efeito que o originou: antes o buffer tocava até o fim, muito depois de o
   * elemento sair da timeline (e o efeito parecia não ter fim).
   */
  scheduleDecodedSounds(sounds, fromTime) {
    const ctx = this.ensure();
    for (const s of sounds || []) {
      if (!this.playing) return;
      const file = s.snd.file || '';
      const url = s.url || s.snd.url || (/^https?:/i.test(file) ? file : `${this.registry.assetsBase}/sfx/${file}`);
      let buf = this.soundBuffers.get(url);
      if (buf && typeof buf.then === 'function') continue;
      if (!buf) continue;
      const when = this.startCtxTime + (s.at - this.startTimeline);
      const clipEnd = s.clip.start + s.clip.duration;
      const inOffset = Math.max(0, Math.min(Number(s.offset) || 0, Math.max(0, buf.duration - 0.03)));
      const trim = s.dur != null ? Math.max(0.02, Number(s.dur)) : Infinity;
      const maxDur = Math.max(0.02, Math.min(buf.duration - inOffset, trim, clipEnd - s.at));
      try {
        // Se o agendamento atrasou um pouco, entra no ponto certo do buffer em
        // vez de tocar deslocado (ou ser descartado, como antes).
        const late = Math.max(0, ctx.currentTime - when);
        if (late >= buf.duration || late >= maxDur) continue;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = Math.max(0, Math.min(3, s.vol));
        src.connect(g);
        g.connect(this.master);
        src.start(Math.max(ctx.currentTime + 0.005, when), late + inOffset, Math.max(0.02, maxDur - late));
        this.sources.push({ src, gain: g, clipId: s.clip.id, effect: true });
      } catch (e) { console.warn('[audio] som do efeito', file, e.message); }
    }
  }

  async scheduleEffectSounds(fromTime) {
    const sounds = await this.preloadEffectSounds(fromTime);
    this.scheduleDecodedSounds(sounds, fromTime);
  }

  /**
   * Renderiza TODO o áudio (clipes, EQ, efeitos de áudio, fades, sons
   * embutidos) em um OfflineAudioContext — mais rápido que tempo real e
   * determinístico, para montar o MP4 no FFmpeg.
   */
  async renderOffline(total, { sampleRate = 48000, from = 0 } = {}) {
    // `from` permite renderizar só uma fatia da timeline: cada processo
    // paralelo cuida de um trecho e o PCM é emendado depois.
    const base = Math.max(0, Number(from) || 0);
    const dur = Math.max(0.05, (Number(total) || 0.05) - base);
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline) throw new Error('OfflineAudioContext indisponível.');
    await this.prepare(0);
    const octx = new Offline(2, Math.max(1, Math.ceil(dur * sampleRate)), sampleRate);
    const master = octx.createGain();
    master.gain.value = Math.max(0, Math.min(2, this.volume));
    master.connect(octx.destination);
    const tracks = this.state.project.tracks;
    const fxClips = this.audioEffectClips();
    const clips = this.audioClips().filter(({ clip }) => clip.start < base + dur && clip.start + clip.duration > base);
    for (const { clip, track } of clips) {
      try {
      const media = this.state.media(clip.mediaId);
      if (!media) continue;
      const buf = this.buffers.get(media.id);
      if (!buf) continue;
      const trackIndex = tracks.indexOf(track);
      const start = Math.max(0, clip.start - base);
      const elapsed = Math.max(0, base - clip.start);
      const playDur = Math.min(clip.duration - elapsed, dur - start);
      if (playDur <= 0.01) continue;
      const speed = Math.max(0.05, Number(clip.speed) || 1);
      let source = buf;
      let offset;
      if (clip.reverse) {
        source = this.reversedBuffer(media, buf);
        const outPoint = (Number(clip.in) || 0) + clip.duration * speed;
        offset = Math.max(0, source.duration - outPoint) + elapsed * speed;
      } else {
        offset = (clip.in || 0) + elapsed * speed;
      }
      const sourceDur = Math.min(playDur * speed, Math.max(0.01, source.duration - offset));
      if (sourceDur <= 0.01) continue;
      const src = octx.createBufferSource();
      src.buffer = source;
      src.playbackRate.value = speed;
      let node = src;
      const eq = clip.eq || {};
      if (Number(eq.low) || Number(eq.mid) || Number(eq.high)) {
        const l = octx.createBiquadFilter(); l.type = 'lowshelf'; l.frequency.value = 220; l.gain.value = Number(eq.low) || 0;
        const m = octx.createBiquadFilter(); m.type = 'peaking'; m.frequency.value = 1000; m.Q.value = 0.9; m.gain.value = Number(eq.mid) || 0;
        const h = octx.createBiquadFilter(); h.type = 'highshelf'; h.frequency.value = 4200; h.gain.value = Number(eq.high) || 0;
        node.connect(l); l.connect(m); m.connect(h); node = h;
      }
      for (const ref of clip.audioFx || []) {
        if (!ref.enabled) continue;
        try {
          const params = this.registry.evalParams(ref.effectId, ref, { state: this.state, audio: this.audioEnv, clip });
          const chain = await this.registry.createAudioChain(ref.effectId, octx, params, { state: this.state, clip });
          if (chain && chain.input && chain.output) { node.connect(chain.input); node = chain.output; }
        } catch (e) { /* efeito sem versão offline */ }
      }
      const gain = octx.createGain();
      const curve = this.buildGainEnvelope(clip, elapsed, playDur);
      try { gain.gain.setValueCurveAtTime(curve, start, Math.max(0.02, playDur)); } catch (e) { gain.gain.value = this.volumeAt(clip, elapsed); }
      gain.connect(master);
      const fxOn = this.timelineFxFor(clip, trackIndex, fxClips, Math.max(clip.start, base), clip.start + clip.duration);
      let dry = node;
      if (fxOn.length) {
        dry = octx.createGain();
        node.connect(dry);
      }
      dry.connect(gain);
      await this.scheduleFxWindow(octx, node, dry, gain, fxOn, clip, (s) => s - base, null);
      try { src.start(start, Math.max(0, offset), Math.max(0.02, sourceDur)); } catch (e) { /* noop */ }
      } catch (e) {
        // Um clipe com problema não pode zerar o áudio do vídeo exportado.
        console.warn('[audio] offline clipe', clip && clip.id, e && e.message ? e.message : e);
      }
    }
    const sounds = this.collectSounds(base).filter((s) => s.at < base + dur + 0.1 && s.at + 4 >= base);
    for (const s of sounds) {
      // Atenção: `base` aqui é o início da fatia renderizada. Não reutilizar o
      // nome para o arquivo (era o que fazia o som do efeito tocar em NaN).
      const file = s.snd.file || '';
      const url = s.snd.url || (/^https?:/i.test(file) ? file : `${this.registry.assetsBase}/sfx/${file}`);
      const buf = await this.decodeSound(url);
      if (!buf) continue;
      const src = octx.createBufferSource();
      src.buffer = buf;
      const g = octx.createGain();
      g.gain.value = Math.max(0, Math.min(3, s.vol));
      src.connect(g);
      g.connect(master);
      // Som limitado ao clipe do efeito (não vaza para depois do fim dele) e
      // ao trecho marcado pelo usuário (início/fim do áudio do efeito).
      const inOffset = Math.max(0, Math.min(Number(s.offset) || 0, Math.max(0, buf.duration - 0.03)));
      const trim = s.dur != null ? Math.max(0.02, Number(s.dur)) : Infinity;
      const maxDur = Math.max(0.02, Math.min(buf.duration - inOffset, trim, s.clip.start + s.clip.duration - s.at));
      try { src.start(Math.max(0, s.at - base), inOffset, maxDur); } catch (e) { /* noop */ }
    }
    return octx.startRendering();
  }

  stop() {
    this.playing = false;
    for (const s of this.sources) {
      try { s.src.stop(); } catch (e) { /* noop */ }
      try { s.gain.disconnect(); } catch (e) { /* noop */ }
      for (const c of s.chains || []) { try { c.dispose && c.dispose(); } catch (e) { /* noop */ } }
    }
    this.sources = [];
  }

  updateEnv() {
    const e = this.audioEnv;
    if (!this.analyser) { e.level = 0; e.bass = 0; e.mid = 0; e.treble = 0; e.beat = 0; return e; }
    const n = this.analyser.frequencyBinCount;
    const data = this._freq || (this._freq = new Uint8Array(n));
    this.analyser.getByteFrequencyData(data);
    let bass = 0, mid = 0, treble = 0, total = 0;
    const bEnd = Math.floor(n * 0.08);
    const mEnd = Math.floor(n * 0.35);
    for (let i = 0; i < n; i++) {
      const v = data[i] / 255;
      total += v;
      if (i < bEnd) bass += v;
      else if (i < mEnd) mid += v;
      else treble += v;
    }
    e.bass = bass / Math.max(1, bEnd);
    e.mid = mid / Math.max(1, mEnd - bEnd);
    e.treble = treble / Math.max(1, n - mEnd);
    e.level = total / n;
    e._hist.push(e.bass);
    if (e._hist.length > 60) e._hist.shift();
    const avg = e._hist.reduce((a, b) => a + b, 0) / e._hist.length;
    const now = performance.now();
    if (e.bass > avg * 1.55 && e.bass > 0.12 && now - e._lastBeat > 220) { e._lastBeat = now; e.beat = 1; }
    else e.beat = Math.max(0, e.beat - 0.08);
    return e;
  }

  getFrequencyData() {
    if (!this.analyser) return null;
    const arr = this._freq || (this._freq = new Uint8Array(this.analyser.frequencyBinCount));
    this.analyser.getByteFrequencyData(arr);
    return arr;
  }

  getRecordStream() {
    this.ensure();
    return this.recordDest.stream;
  }

  clearCache() {
    this.stop();
    this.buffers.clear();
    this.reversed.clear();
    this.decodePromises.clear();
    this.soundBuffers.clear();
  }
}
