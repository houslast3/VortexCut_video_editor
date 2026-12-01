import { bus } from '../core/bus.js';
import { clamp } from '../core/util.js';

const QUALITY = {
  '360p': 360, '480p': 480, '540p': 540, '720p': 720, '1080p': 1080, '1440p': 1440,
};

export class Player {
  constructor(state, compositor, audio, pool, tracking) {
    this.state = state;
    this.compositor = compositor;
    this.audio = audio;
    this.pool = pool;
    this.tracking = tracking;
    this.quality = '540p';
    // Qualidade efetiva do canvas. Durante a reprodução usamos uma resolução
    // menor (modo edição) para vídeos pesados não travarem; ao pausar voltamos
    // à qualidade escolhida no seletor.
    this.renderQuality = '540p';
    this.playbackQuality = '480p';
    this._temporaryQuality = false;
    this.startCtx = 0;
    this.startTimeline = 0;
    this.startPerf = 0;
    this.pending = false;
    this.lastTime = -1;
    this.dirty = true;
    this.running = false;
    this.loop = false;
    this.stats = { fps: 0, ms: 0, clips: 0, effects: 0 };
    this._frames = 0;
    this._fpsAt = performance.now();
    this._lastDraw = 0;
    this._vizAt = 0;
    this._lowCount = 0;
    this._highCount = 0;
    this.autoQuality = true;
    this.onTime = null;
    this.captureStream = null;
    this._bound = this._tick.bind(this);
    bus.on('state', () => { this.dirty = true; });
    bus.on('clips:changed', () => { this.dirty = true; });
    bus.on('project:changed', () => { this.dirty = true; this.pool.clear(); });
  }

  init(canvas) {
    this.canvas = canvas;
    this.setQuality(this.quality);
    // Sincroniza a mídia do playhead já no boot: sem isso o primeiro quadro
    // podia aparecer preto até o usuário dar play/seek.
    try { this.pool.sync(this.state.playhead, false); } catch (e) { /* noop */ }
    this.dirty = true;
    this.running = true;
    requestAnimationFrame(this._bound);
  }

  aspect() { return this.state.width / this.state.height; }

  setQuality(q) {
    if (!QUALITY[q]) q = '540p';
    this.quality = q;
    this.applyRenderQuality(this.effectiveQuality(q), false);
  }

  /** Menor entre a qualidade escolhida e o teto do modo edição. */
  effectiveQuality(q = this.quality) {
    if (!QUALITY[q]) q = '540p';
    if (!this.autoQuality || !this.state.playing) return q;
    const cap = QUALITY[this.playbackQuality] || 480;
    return QUALITY[q] <= cap ? q : this.playbackQuality;
  }

  applyRenderQuality(q, temporary = false) {
    if (!QUALITY[q]) q = '540p';
    this.renderQuality = q;
    this._temporaryQuality = !!temporary;
    const h = QUALITY[q];
    const w = Math.round((h * this.aspect()) / 2) * 2;
    this.compositor.resize(w, h);
    this.dirty = true;
    bus.emit('quality', { quality: q, width: w, height: h, temporary: !!temporary, selected: this.quality });
  }

  applyPlaybackQuality() {
    if (!this.autoQuality) return;
    const q = this.effectiveQuality(this.quality);
    if (q !== this.renderQuality) this.applyRenderQuality(q, true);
  }

  restoreRenderQuality() {
    if (this.renderQuality !== this.quality) this.applyRenderQuality(this.quality, false);
  }

  setPlaybackQuality(q) {
    if (!QUALITY[q]) q = '480p';
    this.playbackQuality = q;
    if (this.state.playing) this.applyPlaybackQuality();
  }

  setAutoQuality(v) {
    this.autoQuality = !!v;
    if (this.state.playing) this.applyPlaybackQuality();
    else this.restoreRenderQuality();
  }

  time() {
    if (!this.state.playing || this.pending) return this.state.playhead;
    const elapsed = Math.max(0, (performance.now() - this.startPerf) / 1000);
    return this.startTimeline + elapsed;
  }

  /**
   * Fim real do conteúdo. `projectDuration()` tem um mínimo de 10 s para a
   * timeline; usar esse valor para decidir o fim do play fazia um vídeo de 2 s
   * continuar "tocando" no vazio e, ao dar play de novo, começar depois do fim.
   */
  playEnd() {
    const d = typeof this.state.contentDuration === 'function'
      ? this.state.contentDuration()
      : this.state.projectDuration();
    return d > 0.02 ? d : this.state.projectDuration();
  }

  async play() {
    // Não reentra no play enquanto o áudio ainda está preparando: a segunda
    // chamada sobrescrevia o relógio com valores antigos e o player pulava
    // direto para o fim depois que o vídeo já tinha terminado.
    if (this.state.playing) return;
    const end = this.playEnd();
    // Se o playhead está no fim (ou depois dele), recomeça do início. O
    // marcador vermelho continua sendo a referência quando está no meio.
    if (this.state.playhead >= end - 0.02) this.state.playhead = 0;
    const from = this.state.playhead;
    // O relógio do vídeo é definido ANTES de esperar o áudio. Se a decodificação
    // falhar (vídeo pesado, codec sem áudio, etc.) o player continua do ponto
    // escolhido em vez de usar startTimeline/startPerf velhos e pular para o fim.
    this.startTimeline = from;
    this.startPerf = performance.now();
    this.state.playing = true;
    this.applyPlaybackQuality();
    this.pending = true;
    this.dirty = true;
    this._lastDraw = 0;
    this.lastTime = -1;
    bus.emit('playback', { playing: true, pending: true });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      this.audio.ensure();
      // Não travamos o vídeo esperando a decodificação do áudio de um arquivo
      // pesado. Se o áudio não ficar pronto em ~280 ms, o preview começa na
      // hora e o áudio é preparado em segundo plano para o próximo play.
      const prepared = await Promise.race([
        this.audio.prepare(from).then(() => true).catch(() => false),
        wait(280).then(() => false),
      ]);
      if (!this.state.playing) return;
      if (!prepared) {
        // O vídeo começa já e o áudio entra assim que decodificar. Antes o play
        // desistia do áudio de vez: um arquivo/efeito mais pesado deixava o
        // vídeo INTEIRO mudo até o usuário apertar play outra vez.
        this.startTimeline = from;
        this.startPerf = performance.now();
        this.pool.sync(from, true);
        this.audio.prepare(from).then(() => {
          if (!this.state.playing || this.audio.playing) return null;
          const t = this.time();
          return this.audio.play(t).then(() => {
            if (!this.state.playing) return;
            this.startCtx = this.audio.startCtxTime;
            this.startTimeline = t;
            this.startPerf = performance.now() + 55;
          });
        }).catch(() => { /* segue sem áudio */ });
        return;
      }
      const started = await Promise.race([
        this.audio.play(from).then(() => true).catch(() => false),
        wait(280).then(() => false),
      ]);
      if (!this.state.playing) return;
      if (!started) {
        // O áudio ainda está carregando; cancela a programação e toca o vídeo.
        try { this.audio.stop(); } catch (err) { /* noop */ }
        this.startTimeline = from;
        this.startPerf = performance.now();
        this.pool.sync(from, true);
        return;
      }
      this.startCtx = this.audio.startCtxTime;
      this.startTimeline = from;
      this.startPerf = performance.now() + 55;
      this.pool.sync(from, true);
    } catch (e) {
      // Sem áudio o vídeo ainda toca; o importante é não deixar o relógio
      // antigo (do fim do vídeo) no comando.
      console.warn('[player] play (seguindo sem áudio):', e && e.message ? e.message : e);
      this.startTimeline = from;
      this.startPerf = performance.now();
      this.pool.sync(from, true);
    } finally {
      this.pending = false;
      bus.emit('playback', { playing: this.state.playing, pending: false });
    }
  }

  pause() {
    if (!this.state.playing) return;
    const t = this.time();
    this.state.playhead = clamp(t, 0, this.state.projectDuration());
    this.state.playing = false;
    this.pending = false;
    this.audio.stop();
    this.restoreRenderQuality();
    this.pool.sync(this.state.playhead, false);
    this.dirty = true;
    bus.emit('playback', { playing: false });
    bus.emit('time', { time: this.state.playhead });
  }

  toggle() { if (this.state.playing) this.pause(); else this.play(); }

  seek(t, { keepPlaying = true } = {}) {
    const wasPlaying = this.state.playing;
    if (wasPlaying) this.pause();
    this.state.playhead = clamp(Number(t) || 0, 0, Math.max(0.01, this.state.projectDuration()));
    this.pool.sync(this.state.playhead, false);
    this.dirty = true;
    bus.emit('time', { time: this.state.playhead });
    if (wasPlaying && keepPlaying) this.play();
  }

  stepFrame(dir = 1) {
    this.pause();
    this.seek(this.state.playhead + dir / this.state.fps);
  }

  _tick() {
    if (!this.running) return;
    const now = performance.now();
    const t = this.time();
    const playingNow = this.state.playing && !this.pending;
    if (playingNow) {
      const dur = this.playEnd();
      if (t >= dur - 0.01) {
        if (this.loop) { this.seek(0); this.play(); }
        else {
          this.state.playhead = dur;
          this.pause();
          bus.emit('playback:ended', {});
        }
      } else {
        this.state.playhead = t;
        this.pool.sync(t, true);
      }
    }
    // Renderiza no FPS do projeto (não em todo RAF): menos carga de GPU/CPU
    // sem perder sincronia com o áudio, que manda no relógio.
    const frameMs = 1000 / Math.max(12, Number(this.state.fps) || 30);
    const due = this.dirty || (playingNow && now - this._lastDraw >= frameMs - 1.5);
    if (due) {
      this.audio.updateEnv();
      const st = this.compositor.render(this.state.playhead, { playing: playingNow });
      this.stats = { ...st, fps: this.stats.fps };
      this.lastTime = this.state.playhead;
      this.dirty = false;
      this._lastDraw = now;
      this._frames++;
      if (now - this._fpsAt > 700) {
        this.stats.fps = Math.round((this._frames * 1000) / (now - this._fpsAt));
        this._frames = 0;
        this._fpsAt = now;
        this.autoAdjust(st.ms);
        bus.emit('stats', {
          ...this.stats,
          quality: this.renderQuality,
          selectedQuality: this.quality,
          gpu: !!(this.compositor.gpu && this.compositor.gpu.available),
        });
      }
      bus.emit('time', { time: this.state.playhead, playing: this.state.playing });
    }
    if (now - this._vizAt >= 45) {
      this._vizAt = now;
      this.drawViz();
    }
    requestAnimationFrame(this._bound);
  }

  autoAdjust(ms) {
    if (!this.autoQuality || !this.state.playing) return;
    if (ms > 26) { this._lowCount++; this._highCount = 0; } else if (ms < 11) { this._highCount++; this._lowCount = 0; } else { this._lowCount = 0; this._highCount = 0; }
    const order = ['360p', '480p', '540p', '720p', '1080p'];
    const idx = order.indexOf(this.renderQuality);
    if (this._lowCount > 24 && idx > 0) {
      this.applyRenderQuality(order[idx - 1], true);
      this._lowCount = 0;
      bus.emit('toast', { message: `Qualidade do preview reduzida para ${this.renderQuality} (desempenho)`, kind: 'info' });
    }
    // Durante o play nunca passamos do teto do modo edição. A qualidade
    // escolhida (pausado) continua intacta e volta ao pausar.
    const cap = this.playbackQuality;
    if (this._highCount > 90 && idx < order.length - 1) {
      const next = order[idx + 1];
      if ((QUALITY[next] || 0) <= (QUALITY[cap] || 480)) {
        this.applyRenderQuality(next, true);
        this._highCount = 0;
      }
    }
  }

  drawViz() {
    const c = this.vizCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    const data = this.audio.getFrequencyData();
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#7c3aed');
    grad.addColorStop(0.55, '#22d3ee');
    grad.addColorStop(1, '#f472b6');
    ctx.fillStyle = grad;
    if (!data) {
      ctx.globalAlpha = 0.25;
      ctx.fillRect(0, h - 2, w, 2);
      ctx.globalAlpha = 1;
      return;
    }
    const bars = 72;
    const step = Math.floor(data.length / bars);
    const bw = w / bars;
    for (let i = 0; i < bars; i++) {
      let sum = 0;
      for (let j = 0; j < step; j++) sum += data[i * step + j];
      const v = sum / step / 255;
      const bh = Math.max(1, v * h * 0.95);
      ctx.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh);
    }
  }

  getRecordStream(fps = 30) {
    const canvasStream = this.canvas.captureStream(fps);
    const audioStream = this.audio.getRecordStream();
    for (const track of audioStream.getAudioTracks()) canvasStream.addTrack(track);
    return canvasStream;
  }

  invalidate() { this.dirty = true; }
}
