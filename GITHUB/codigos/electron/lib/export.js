'use strict';
const fs = require('fs');
const path = require('path');
const { getPaths, ensureDir } = require('./paths');
const ff = require('./ffmpeg');
const ng = require('./native-graph');

function fmt(n) { return (Math.round(Number(n) * 1000) / 1000).toString(); }
function escFilterPath(p) { return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'"); }

const BLEND_MAP = {
  normal: null, multiply: 'multiply', screen: 'screen', add: 'addition', overlay: 'overlay',
  softlight: 'softlight', hardlight: 'hardlight', difference: 'difference', darken: 'darken',
  lighten: 'lighten', colorburn: 'burn', colordodge: 'dodge', exclusion: 'exclusion',
  hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity',
};

class ExportService {
  constructor(project, settings, server) {
    this.project = project;
    this.settings = settings;
    this.server = server;
    this.proc = null;
    this.onEvent = () => {};
    this.cancelled = false;
    this.streams = new Map();
  }

  /* ---------------------------------------------------------------------
   * Export com TODOS os efeitos: o renderer desenha a timeline no canvas
   * (mesmo compositor do preview) e codifica em H.264 via WebCodecs; o áudio
   * sai do WebAudio. O FFmpeg só remuxa/encoda o resultado — então efeitos,
   * LUTs, textos, rastreio, warps, chroma e sons embutidos entram no MP4.
   * ------------------------------------------------------------------- */
  streamStart() {
    const dir = path.join(getPaths().tempDir, 'export-stream');
    ensureDir(dir);
    const id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const video = path.join(dir, `${id}.h264`);
    const audio = path.join(dir, `${id}.webm`);
    fs.writeFileSync(video, Buffer.alloc(0));
    this.streams.set(id, { video, audio, bytes: 0 });
    return { id };
  }

  streamChunk(id, data) {
    const s = this.streams.get(id);
    if (!s) throw new Error('Exportação não iniciada.');
    const buf = Buffer.from(data);
    fs.appendFileSync(s.video, buf);
    s.bytes += buf.length;
    return s.bytes;
  }

  /** Áudio (WAV) de uma parte do render paralelo. */
  streamAudio(id, data) {
    const s = this.streams.get(id);
    if (!s) throw new Error('Exportação não iniciada.');
    const wav = s.audio.replace(/\.[a-z0-9]+$/i, '.wav');
    const buf = Buffer.from(data);
    fs.writeFileSync(wav, buf);
    s.audio = wav;
    return buf.length;
  }

  async streamFinish(id, opts = {}) {
    const s = this.streams.get(id);
    if (!s) throw new Error('Exportação não iniciada.');
    const out = opts.filePath;
    if (!out) throw new Error('Caminho de saída não informado.');
    ensureDir(path.dirname(out));
    if (opts.audio) {
      if (opts.audioExt) s.audio = s.audio.replace(/\.[a-z0-9]+$/i, opts.audioExt);
      fs.writeFileSync(s.audio, Buffer.from(opts.audio));
    }
    const x264 = (enc) => {
      if (enc === 'h264_nvenc') return ['-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', String(Math.min(51, (opts.crf || 18) + 2)), '-pix_fmt', 'yuv420p'];
      if (enc === 'h264_qsv') return ['-c:v', 'h264_qsv', '-global_quality', String((opts.crf || 18) + 2), '-pix_fmt', 'nv12'];
      if (enc === 'h264_amf') return ['-c:v', 'h264_amf', '-quality', 'balanced', '-qp_i', String(opts.crf || 18), '-qp_p', String(opts.crf || 18), '-pix_fmt', 'yuv420p'];
      return ['-c:v', 'libx264', '-preset', opts.preset || 'medium', '-crf', String(opts.crf || 18), '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.1'];
    };
    const fps = Number(opts.fps) || 30;
    const finish = async () => {
      const hasAudio = fs.existsSync(s.audio) && fs.statSync(s.audio).size > 100;
      const attempts = [];
      // 1) copia o vídeo já codificado (mais rápido) e converte o áudio
      attempts.push(['-c:v', 'copy', ...(hasAudio ? ['-c:a', 'aac', '-b:a', `${opts.audioBitrate || 192}k`] : ['-an'])]);
      // 2) se o bitstream não for aceito, recodifica com o encoder pedido
      for (const enc of (opts.encoder && opts.encoder !== 'auto' ? [opts.encoder] : ['libx264', 'h264_nvenc', 'h264_qsv', 'h264_amf'])) {
        attempts.push([...x264(enc), ...(hasAudio ? ['-c:a', 'aac', '-b:a', `${opts.audioBitrate || 192}k`] : ['-an'])]);
      }
      let lastErr = null;
      for (const vargs of attempts) {
        const audioArgs = hasAudio ? ['-i', s.audio] : [];
        const finalArgs = ['-y', '-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', '-stats_period', '0.5',
          '-f', 'h264', '-framerate', String(fps), '-i', s.video, ...audioArgs, ...vargs,
          ...(Number(opts.total) > 0 ? ['-t', String(Number(opts.total).toFixed(3))] : []),
          '-movflags', '+faststart', out];
        try {
          await this.runFfmpeg(finalArgs, Number(opts.total) || 0);
          return { filePath: out, size: fs.existsSync(out) ? fs.statSync(out).size : 0, encoder: vargs[1], audio: hasAudio };
        } catch (e) {
          lastErr = e;
          try { fs.unlinkSync(out); } catch (e2) { /* noop */ }
        }
      }
      throw lastErr || new Error('Falha ao montar o MP4.');
    };
    try {
      return await finish();
    } finally {
      try { fs.unlinkSync(s.video); } catch (e) { /* noop */ }
      try { fs.unlinkSync(s.audio); } catch (e) { /* noop */ }
      this.streams.delete(id);
    }
  }

  streamCancel(id) {
    const s = this.streams.get(id);
    if (!s) return true;
    try { fs.unlinkSync(s.video); } catch (e) { /* noop */ }
    try { fs.unlinkSync(s.audio); } catch (e) { /* noop */ }
    this.streams.delete(id);
    return true;
  }

  /**
   * Render paralelo: cada parte já virou um fluxo H.264 elementar + um WAV.
   * Aqui só emendamos (sem recodificar o vídeo) e muxamos o MP4 final.
   */
  async parallelFinish(parts, opts = {}) {
    const out = opts.filePath;
    if (!out) throw new Error('Caminho de saída não informado.');
    ensureDir(path.dirname(out));
    const work = opts.workDir || path.join(path.dirname(out), '.vcut-parts');
    ensureDir(work);
    const tag = Date.now().toString(36);
    const fps = Number(opts.fps) || 30;
    const clips = (parts || []).filter((p) => p && p.video && fs.existsSync(p.video) && fs.statSync(p.video).size > 512);
    if (!clips.length) throw new Error('Nenhuma parte do vídeo foi gerada.');

    const audioFiles = clips.map((c) => c.audio).filter((f) => f && fs.existsSync(f) && fs.statSync(f).size > 100);
    let audio = null;
    if (audioFiles.length) {
      audio = path.join(work, `audio_${tag}.wav`);
      joinWavFiles(audioFiles, audio);
    }

    const mp4s = [];
    for (let i = 0; i < clips.length; i++) {
      const mp4 = path.join(work, `part_${tag}_${i}.mp4`);
      await this.runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error',
        '-f', 'h264', '-framerate', String(fps), '-i', clips[i].video, '-c', 'copy', mp4], 0);
      mp4s.push(mp4);
    }
    const list = path.join(work, `list_${tag}.txt`);
    fs.writeFileSync(list, mp4s.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');

    const enc = opts.encoder && opts.encoder !== 'auto' ? opts.encoder : 'libx264';
    const attempts = [
      ['-f', 'concat', '-safe', '0', '-i', list, ...(audio ? ['-i', audio] : []),
        '-c:v', 'copy', ...(audio ? ['-c:a', 'aac', '-b:a', `${opts.audioBitrate || 192}k`] : ['-an'])],
      ['-f', 'concat', '-safe', '0', '-i', list, ...(audio ? ['-i', audio] : []),
        ...this.encoderArgs(enc, opts), ...(audio ? ['-c:a', 'aac', '-b:a', `${opts.audioBitrate || 192}k`] : ['-an'])],
      ['-f', 'concat', '-safe', '0', '-i', list, ...(audio ? ['-i', audio] : []),
        ...this.encoderArgs('libx264', opts), ...(audio ? ['-c:a', 'aac'] : ['-an'])],
    ];
    let lastErr = null;
    for (const args of attempts) {
      try {
        await this.runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-stats_period', '0.5', '-progress', 'pipe:1',
          ...args, '-movflags', '+faststart',
          ...(Number(opts.total) > 0 ? ['-t', String(Number(opts.total).toFixed(3))] : []),
          out], Number(opts.total) || 0);
        return { filePath: out, size: fs.statSync(out).size, parts: mp4s.length, audio: !!audio };
      } catch (e) {
        lastErr = e;
        try { fs.unlinkSync(out); } catch (e2) { /* noop */ }
      }
    }
    throw lastErr || new Error('Falha ao juntar as partes do MP4.');
  }

  analyzeComplexity() {
    const reasons = [];
    const p = this.project.current;
    if (!p) return { complex: true, reasons: ['Sem projeto'] };
    // Recursos que o grafo nativo do FFmpeg reproduz: texto (drawtext),
    // cor/grão/vinheta, bloom, glitch RGB e as 6 LUTs embutidas.
    for (const t of p.tracks) {
      if (t.type === 'effect') {
        for (const c of t.clips) {
          if (!c.enabled) continue;
          if (c.effectId === 'gpu-bloom' || c.effectId === 'gpu-color') continue;
          if (c.effectId === 'gpu-distortion' && Number((c.params || {}).mode) === 3) continue;
          reasons.push('Efeito de GPU sem versão nativa');
        }
      }
      if (t.type === 'lut') {
        for (const c of t.clips) {
          if (c.enabled && !ng.NATIVE_LUTS.has(c.lutId)) reasons.push('LUT sem versão nativa');
        }
      }
      for (const c of t.clips) {
        if (!c.enabled) continue;
        if (c.effects && c.effects.length) {
          for (const ref of c.effects) {
            if (!ref.enabled) continue;
            if (ref.effectId === 'gpu-color' || ref.effectId === 'gpu-bloom') continue;
            if (ref.effectId === 'gpu-distortion' && Number((ref.params || {}).mode) === 3) continue;
            reasons.push('Efeito por clipe sem versão nativa');
          }
        }
        if (c.audioFx && c.audioFx.length) reasons.push('Efeitos de áudio');
        if (c.detector || c.tracking) reasons.push('Rastreamento');
        if (c.segmentation || c.autoSubject) reasons.push('Segmentação');
        if (c.attach) reasons.push('Mídia presa ao corpo');
        if (c.type === 'ai') reasons.push('Clipe de IA ainda não renderizado');
      }
    }
    return { complex: reasons.length > 0, reasons: [...new Set(reasons)] };
  }

  duration() {
    const p = this.project.current;
    let max = 0;
    for (const t of p.tracks) for (const c of t.clips) max = Math.max(max, c.start + c.duration);
    return Math.max(0.2, max);
  }

  buildFilterScript() {
    const p = this.project.current;
    const W = p.width || 1920;
    const H = p.height || 1080;
    const FPS = p.fps || 30;
    const total = this.duration();
    const mediaById = new Map(p.media.map((m) => [m.id, m]));
    const args = [];
    const filter = [];
    let inputIndex = 0;
    const inputs = [];
    const visualTracks = p.tracks.filter((t) => t.type === 'video');
    const audioTracks = p.tracks.filter((t) => t.type === 'audio');
    const visualClips = [];
    // bottom track first: tracks array is top->bottom
    for (let ti = visualTracks.length - 1; ti >= 0; ti--) {
      const t = visualTracks[ti];
      if (t.hidden) continue;
      for (const c of t.clips) {
        if (!c.enabled) continue;
        const m = mediaById.get(c.mediaId);
        if (!m) continue;
        visualClips.push({ c, m, track: t });
      }
    }
    visualClips.sort((a, b) => a.c.start - b.c.start);

    filter.push(`[0:v]format=rgba,trim=duration=${fmt(total)},setpts=PTS-STARTPTS[base0]`);
    let base = 'base0';
    let chain = 0;
    for (const { c, m } of visualClips) {
      const abs = this.project.absPath(m.file);
      inputIndex++;
      const idx = inputIndex;
      const speed = Math.max(0.05, Number(c.speed) || 1);
      const srcDur = Math.max(0.05, Math.min(c.duration * speed, Math.max(0.05, (m.duration || c.duration * speed) - (c.in || 0))));
      const dur = Math.max(0.05, srcDur / speed);
      if (m.kind === 'image' || m.kind === 'gif') {
        inputs.push(['-loop', '1', '-t', fmt(dur), '-i', abs]);
      } else {
        inputs.push(['-ss', fmt(c.in || 0), '-t', fmt(srcDur), '-i', abs]);
      }
      const tr = c.transform || {};
      const scale = Math.max(0.02, Number(tr.scale) || 1);
      const x = Number(tr.x) || 0;
      const y = Number(tr.y) || 0;
      const rot = Number(tr.rotation) || 0;
      const opacity = c.opacity != null ? Number(c.opacity) : 1;
      const blend = BLEND_MAP[c.blend] || null;
      const useBlend = !!(blend && c.blend !== 'normal' && scale === 1 && !x && !y && !rot && !tr.flipH && !tr.flipV);
      let vf = `[${idx}:v]fps=${FPS},format=rgba`;
      // Reverter e acelerar são efeitos gerais de vídeo, aplicados no FFmpeg.
      if (c.reverse) vf += ',reverse';
      if (speed !== 1) vf += `,setpts=PTS/${speed.toFixed(5)}`;
      vf += `,trim=duration=${fmt(dur)},setpts=PTS-STARTPTS`;
      if (rot) vf += `,rotate=${(rot * Math.PI / 180).toFixed(5)}:fillcolor=black@0:ow=rotw(iw):oh=roth(ih)`;
      if (tr.flipH) vf += ',hflip';
      if (tr.flipV) vf += ',vflip';
      if (useBlend) {
        // blend exige frames do mesmo tamanho: encaixa esticando (projetos simples)
        vf += `,scale=${W}:${H},setsar=1`;
      } else {
        // mesmo comportamento do preview: contain no canvas, sem padding opaco
        vf += `,scale=${W}:${H}:force_original_aspect_ratio=decrease,setsar=1`;
        if (scale !== 1) vf += `,scale=trunc(iw*${scale}/2)*2:trunc(ih*${scale}/2)*2:flags=lanczos`;
      }
      vf += `,colorchannelmixer=aa=${Math.max(0, Math.min(1, opacity))}`;
      // Efeitos presos ao clipe com equivalente nativo (cor, bloom, glitch).
      for (const ref of c.effects || []) {
        if (!ref.enabled) continue;
        if (ref.effectId === 'gpu-bloom') {
          vf += ',unsharp=5:5:0.9:5:5:0';
          continue;
        }
        const ch = ng.nativeEffect(ref.effectId, ref.params || {}, { W, H });
        if (ch) vf += ',' + ch;
      }
      if (c.fadeIn) vf += `,fade=t=in:st=0:d=${fmt(c.fadeIn)}:alpha=1`;
      if (c.fadeOut) vf += `,fade=t=out:st=${fmt(Math.max(0, dur - c.fadeOut))}:d=${fmt(c.fadeOut)}:alpha=1`;
      vf += `,setpts=PTS+${fmt(c.start)}/TB[v${chain}]`;
      filter.push(vf);
      const next = `base${chain + 1}`;
      if (useBlend) {
        filter.push(`[${base}][v${chain}]blend=all_mode=${blend}:all_opacity=${Math.max(0, Math.min(1, opacity))}[${next}]`);
      } else {
        filter.push(`[${base}][v${chain}]overlay=x='(main_w-overlay_w)/2+(${x})*${W}':y='(main_h-overlay_h)/2+(${y})*${H}':format=auto:enable='between(t,${fmt(c.start)},${fmt(c.start + dur)})'[${next}]`);
      }
      base = next;
      chain++;
    }
    // Efeitos com equivalente FFmpeg nativo entram no filtro rápido. Hoje o
    // "Cor e Grão GPU" tem correspondência direta (eq/hue/noise); efeitos que
    // dependem do compositor continuam forçando o render fiel.
    // Faixas de efeito e LUT: aplicadas só no intervalo do clipe, sem canvas.
    // O filtro roda sobre uma cópia do quadro e substitui o original (overlay)
    // enquanto o clipe está ativo — o FFmpeg continua 100% offline.
    const warnings = [];
    let gidx = 0;
    const applyFxClip = (chain) => {
      const a = Math.max(0, Number(chain.clip.start) || 0);
      const b = a + Math.max(0.05, Number(chain.clip.duration) || 1);
      const k = gidx++;
      const main = `gm${k}`, inn = `gi${k}`, out = `go${k}`, next = `gn${k}`, base2 = `gb${k}`, bl = `gl${k}`;
      if (chain.kind === 'bloom') {
        const p = chain.params || {};
        const sigma = Math.max(0.3, Math.min(20, Number(p.radius) || 4));
        const th = Math.max(0.1, Math.min(0.95, Number(p.threshold) || 0.62));
        const intensity = Math.max(0, Math.min(2.5, Number(p.intensity) || 0.8));
        filter.push(`[${base}]split=3[${main}][${base2}][${inn}]`);
        filter.push(`[${inn}]gblur=sigma=${fmt(sigma)},colorlevels=rimin=${fmt(th)}:gimin=${fmt(th)}:bimin=${fmt(th)}[${out}]`);
        filter.push(`[${main}][${out}]blend=all_mode=screen:all_opacity=${fmt(Math.min(1, intensity))}[${bl}]`);
        filter.push(`[${base2}][${bl}]overlay=x=0:y=0:format=auto:enable='between(t,${fmt(a)},${fmt(b)})'[${next}]`);
      } else {
        filter.push(`[${base}]split=2[${main}][${inn}]`);
        filter.push(`[${inn}]${chain.filter}[${out}]`);
        filter.push(`[${main}][${out}]overlay=x=0:y=0:format=auto:enable='between(t,${fmt(a)},${fmt(b)})'[${next}]`);
      }
      base = next;
    };

    for (const t of p.tracks) {
      if (t.hidden) continue;
      if (t.type === 'effect') {
        for (const c of t.clips) {
          if (!c.enabled) continue;
          const pr = c.params || {};
          if (c.effectId === 'gpu-bloom') { applyFxClip({ kind: 'bloom', clip: c, params: pr }); continue; }
          const chain = ng.nativeEffect(c.effectId, pr, { W, H });
          if (chain) applyFxClip({ kind: 'chain', clip: c, filter: chain });
          else warnings.push(`Efeito ${c.effectId} não tem versão nativa e foi ignorado no modo FFmpeg.`);
        }
      } else if (t.type === 'lut') {
        for (const c of t.clips) {
          if (!c.enabled) continue;
          const chain = ng.nativeLut(c.lutId, c.params || {});
          if (chain) applyFxClip({ kind: 'chain', clip: c, filter: chain });
          else warnings.push(`LUT ${c.lutId} não tem versão nativa e foi ignorada no modo FFmpeg.`);
        }
      }
    }

    // Texto nativo: drawtext (libfreetype) com fade/deslize, sombra, contorno,
    // alinhamento e posição — sem canvas e sem gravar a tela.
    const textClips = [];
    for (const t of p.tracks) {
      if (t.type !== 'video' || t.hidden) continue;
      for (const c of t.clips) if (c.enabled !== false && c.type === 'text') textClips.push(c);
    }
    textClips.sort((a, b) => a.start - b.start);
    if (textClips.length) {
      const draws = [];
      for (let i = 0; i < textClips.length; i++) {
        const d = ng.drawtextFor(textClips[i], { W, H, index: i });
        if (d.filter) draws.push(d.filter);
        for (const n of d.notes) warnings.push(n);
      }
      if (draws.length) {
        const next = `tx${gidx++}`;
        filter.push(`[${base}]${draws.join(',')}[${next}]`);
        base = next;
      }
    }
    filter.push(`[${base}]format=yuv420p[vout]`);

    // audio
    const audioChains = [];
    let aidx = 0;
    const atempoChain = (speed) => {
      let s = speed;
      const parts = [];
      while (s > 2) { parts.push('atempo=2'); s /= 2; }
      while (s < 0.5) { parts.push('atempo=0.5'); s /= 0.5; }
      parts.push(`atempo=${s.toFixed(5)}`);
      return parts.join(',');
    };
    const addAudio = (m, c, start, dur, vol, fadeIn, fadeOut) => {
      if (!m.hasAudio && m.kind !== 'audio') return;
      if (vol <= 0) return;
      const abs = this.project.absPath(m.file);
      inputIndex++;
      const idx = inputIndex;
      const speed = Math.max(0.05, Number(c.speed) || 1);
      const srcDur = Math.max(0.05, dur * speed);
      inputs.push(['-ss', fmt(c.in || 0), '-t', fmt(srcDur), '-i', abs]);
      const ms = Math.round(start * 1000);
      let af = `[${idx}:a]atrim=start=0:end=${fmt(srcDur)},asetpts=PTS-STARTPTS,aresample=48000`;
      if (c.reverse) af += ',areverse';
      if (speed !== 1) af += `,${atempoChain(speed)}`;
      af += `,volume=${fmt(vol)}`;
      const eq = c.eq || {};
      if (Number(eq.low)) af += `,bass=g=${fmt(eq.low)}:f=220`;
      if (Number(eq.mid)) af += `,equalizer=f=1000:t=q:w=1:g=${fmt(eq.mid)}`;
      if (Number(eq.high)) af += `,treble=g=${fmt(eq.high)}:f=4200`;
      if (fadeIn) af += `,afade=t=in:st=0:d=${fmt(Math.min(fadeIn, dur))}`;
      if (fadeOut) af += `,afade=t=out:st=${fmt(Math.max(0, dur - fadeOut))}:d=${fmt(Math.min(fadeOut, dur))}`;
      if (ms > 0) af += `,adelay=${ms}|${ms}`;
      af += `[a${aidx}]`;
      filter.push(af);
      audioChains.push(`a${aidx}`);
      aidx++;
    };
    for (const t of audioTracks) {
      if (t.muted) continue;
      for (const c of t.clips) {
        if (!c.enabled) continue;
        const m = mediaById.get(c.mediaId);
        if (!m || m.muted) continue;
        addAudio(m, c, c.start, c.duration, c.volume, c.fadeIn, c.fadeOut);
      }
    }
    for (const { c, m } of visualClips) {
      if (!m.hasAudio || m.muted) continue;
      if (c.muteAudio) continue;
      const track = p.tracks.find((t) => t.clips.includes(c));
      if (track && track.muted) continue;
      addAudio(m, c, c.start, c.duration, c.volume, c.fadeIn, c.fadeOut);
    }
    if (audioChains.length) {
      if (audioChains.length === 1) {
        filter.push(`[${audioChains[0]}]alimiter=limit=0.95[aout]`);
      } else {
        filter.push(`${audioChains.map((a) => `[${a}]`).join('')}amix=inputs=${audioChains.length}:normalize=0:duration=longest,alimiter=limit=0.95[aout]`);
      }
    } else {
      filter.push(`anullsrc=r=48000:cl=stereo,atrim=duration=${fmt(total)}[aout]`);
    }
    return { filter: filter.join(';\n'), inputs, W, H, FPS, total, warnings };
  }

  encoderArgs(encoder, opts) {
    const crf = opts.crf || 18;
    const preset = opts.preset || 'medium';
    if (encoder === 'h264_nvenc') return ['-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', String(Math.min(51, crf + 3)), '-pix_fmt', 'yuv420p'];
    if (encoder === 'h264_qsv') return ['-c:v', 'h264_qsv', '-global_quality', String(crf + 3), '-pix_fmt', 'nv12'];
    if (encoder === 'h264_amf') return ['-c:v', 'h264_amf', '-quality', 'balanced', '-qp_i', String(crf), '-qp_p', String(crf), '-pix_fmt', 'yuv420p'];
    if (encoder === 'mpeg4') return ['-c:v', 'mpeg4', '-q:v', '3'];
    return ['-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.1'];
  }

  async start(opts = {}) {
    if (!this.project.current) throw new Error('Nenhum projeto aberto.');
    const complexity = this.analyzeComplexity();
    const mode = opts.mode || 'auto';
    if (mode === 'ffmpeg' && complexity.complex && opts.strict) {
      throw new Error('Este projeto tem recursos que o export FFmpeg rápido não reproduz (' + complexity.reasons.join(', ') + '). Use "Render no app (fiel)" para incluir todos os efeitos.');
    }
    if (mode === 'ffmpeg' && complexity.complex) {
      this.onEvent('export:log', { message: 'Aviso: o FFmpeg rápido não aplica ' + complexity.reasons.join(', ') + '. Use "Render no app" se precisar deles.' });
    }
    const out = opts.filePath;
    if (!out) throw new Error('Caminho de saída não informado.');
    ensureDir(path.dirname(out));
    const { filter, inputs, W, H, FPS, total, warnings } = this.buildFilterScript();
    for (const w of warnings || []) this.onEvent('export:log', { message: w });
    const filterFile = path.join(getPaths().tempDir, `vcut_filter_${Date.now()}.txt`);
    fs.writeFileSync(filterFile, filter, 'utf8');
    const encoders = opts.encoder && opts.encoder !== 'auto' ? [opts.encoder] : ['h264_nvenc', 'libx264', 'h264_qsv', 'h264_amf', 'mpeg4'];
    let lastErr = null;
    for (const enc of encoders) {
      const args = ['-y', '-hide_banner', '-loglevel', 'error', '-stats_period', '0.5', '-progress', 'pipe:1',
        '-f', 'lavfi', '-i', `color=c=black:s=${W}x${H}:r=${FPS}:d=${fmt(total)}`];
      for (const inp of inputs) args.push(...inp);
      args.push('-filter_complex_script', filterFile, '-map', '[vout]', '-map', '[aout]');
      args.push(...this.encoderArgs(enc, opts));
      args.push('-c:a', 'aac', '-b:a', `${opts.audioBitrate || 192}k`, '-movflags', '+faststart', '-t', fmt(total), out);
      try {
        await this.runFfmpeg(args, total);
        try { fs.unlinkSync(filterFile); } catch (e) { /* noop */ }
        return { filePath: out, duration: total, encoder: enc, width: W, height: H, fps: FPS, size: fs.existsSync(out) ? fs.statSync(out).size : 0 };
      } catch (e) {
        lastErr = e;
        try { fs.unlinkSync(out); } catch (e2) { /* noop */ }
        this.onEvent('export:log', { message: `Encoder ${enc} falhou: ${e.message.slice(0, 500)}` });
      }
    }
    try { fs.unlinkSync(filterFile); } catch (e) { /* noop */ }
    throw lastErr || new Error('Falha ao exportar.');
  }

  runFfmpeg(args, total) {
    return new Promise((resolve, reject) => {
      let bin;
      try { bin = ff.resolveFfmpeg(); } catch (e) {
        // Sem Electron (testes/CLI): usa o binário embutido do ffmpeg-static.
        try { bin = require('ffmpeg-static'); } catch (e2) { bin = 'ffmpeg'; }
      }
      const { spawn } = require('child_process');
      const child = spawn(bin, args, { windowsHide: true });
      this.proc = child;
      let err = '';
      let buf = '';
      child.stdout.on('data', (d) => {
        buf += d.toString();
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          const [k, v] = line.trim().split('=');
          if (k === 'out_time_ms' || k === 'out_time_us') {
            const sec = Number(v) / 1000000;
            if (total > 0) this.onEvent('export:progress', { progress: Math.max(0, Math.min(99, Math.round((sec / total) * 100))), time: sec, total });
          } else if (k === 'progress' && v === 'end') {
            this.onEvent('export:progress', { progress: 100, time: total, total });
          }
        }
      });
      child.stderr.on('data', (d) => { err += d.toString(); if (err.length > 30000) err = err.slice(-15000); });
      child.on('error', reject);
      child.on('close', (code) => {
        this.proc = null;
        if (this.cancelled) { this.cancelled = false; reject(new Error('Exportação cancelada.')); return; }
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg código ${code}: ${err.slice(-3000)}`));
      });
      this.onEvent('export:started', { pid: child.pid });
    });
  }

  cancel() {
    this.cancelled = true;
    if (this.proc) { try { this.proc.kill('SIGKILL'); } catch (e) { /* noop */ } }
    return true;
  }

  async saveLiveBuffer(buffer, opts = {}) {
    const tmpDir = path.join(getPaths().tempDir, 'renders');
    ensureDir(tmpDir);
    const webm = path.join(tmpDir, `live_${Date.now()}.webm`);
    fs.writeFileSync(webm, Buffer.from(buffer));
    let out = opts.filePath;
    if (!out) out = path.join(getPaths().tempDir, 'renders', `render_${Date.now()}.mp4`);
    ensureDir(path.dirname(out));
    try {
      await ff.transcodeMp4(webm, out, { crf: opts.crf || 18, preset: opts.preset || 'medium' });
    } finally {
      try { fs.unlinkSync(webm); } catch (e) { /* noop */ }
    }
    return { filePath: out, size: fs.existsSync(out) ? fs.statSync(out).size : 0 };
  }

  async saveRecording(buffer, opts = {}) {
    const tmpDir = path.join(getPaths().tempDir, 'recordings');
    ensureDir(tmpDir);
    const ext = opts.ext || '.webm';
    const raw = path.join(tmpDir, `rec_${Date.now()}${ext}`);
    fs.writeFileSync(raw, Buffer.from(buffer));
    let final = raw;
    if (ext !== '.mp4') {
      const mp4 = path.join(tmpDir, `rec_${Date.now()}.mp4`);
      try { await ff.transcodeMp4(raw, mp4, { crf: 20, preset: 'veryfast' }); final = mp4; try { fs.unlinkSync(raw); } catch (e) { /* noop */ } }
      catch (e) { final = raw; }
    }
    if (opts.importToProject) {
      const media = await this.project.importOne(final, {
        source: { provider: 'record', title: opts.name || 'Gravação', url: '' },
      });
      try { fs.unlinkSync(final); } catch (e) { /* noop */ }
      const decorated = this.project.decorate(media);
      this.project.emit('media:added', [decorated]);
      await this.project.save();
      return decorated;
    }
    if (opts.filePath) {
      ensureDir(path.dirname(opts.filePath));
      fs.copyFileSync(final, opts.filePath);
      try { fs.unlinkSync(final); } catch (e) { /* noop */ }
      return { filePath: opts.filePath };
    }
    return { filePath: final };
  }

  async encoders() {
    try {
      const r = await ff.run(ff.resolveFfmpeg(), ['-hide_banner', '-encoders']);
      const text = r.stdout.toString();
      return ['libx264', 'h264_nvenc', 'h264_qsv', 'h264_amf', 'mpeg4'].filter((e) => text.includes(e));
    } catch (e) { return ['libx264']; }
  }
}

/** Lê cabeçalho/estrutura de um WAV PCM. */
function readWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') throw new Error('WAV inválido');
  let off = 12;
  let fmt = null;
  let data = null;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === 'fmt ') {
      fmt = {
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14) || 16,
        format: buf.readUInt16LE(body) || 1,
      };
    }
    if (id === 'data') data = buf.subarray(body, Math.min(buf.length, body + size));
    off = body + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV sem fmt/data');
  return { fmt, data };
}

/** Junta vários WAV PCM 16 bits num só, sem recodificar. */
function joinWavFiles(files, outPath) {
  const blocks = [];
  let fmt = null;
  for (const f of files) {
    if (!f || !fs.existsSync(f)) continue;
    const buf = fs.readFileSync(f);
    if (buf.length <= 44) continue;
    const w = readWav(buf);
    if (!fmt) fmt = w.fmt;
    blocks.push(w.data);
  }
  if (!blocks.length || !fmt) throw new Error('Nenhum áudio para juntar.');
  const bytes = blocks.reduce((a, b) => a + b.length, 0);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0, 'ascii');
  head.writeUInt32LE(36 + bytes, 4);
  head.write('WAVE', 8, 'ascii');
  head.write('fmt ', 12, 'ascii');
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(fmt.format || 1, 20);
  head.writeUInt16LE(fmt.channels, 22);
  head.writeUInt32LE(fmt.sampleRate, 24);
  head.writeUInt32LE(fmt.sampleRate * fmt.channels * (fmt.bits / 8), 28);
  head.writeUInt16LE(fmt.channels * (fmt.bits / 8), 32);
  head.writeUInt16LE(fmt.bits, 34);
  head.write('data', 36, 'ascii');
  head.writeUInt32LE(bytes, 40);
  fs.writeFileSync(outPath, Buffer.concat([head, ...blocks]));
  return outPath;
}

module.exports = { ExportService, BLEND_MAP, joinWavFiles, readWav };
