import { bus } from '../core/bus.js';
import { $, $$, clamp, formatTime, formatShort } from '../core/util.js';
import { showToast } from './toast.js';
import { addMediaClip } from './actions.js';
import { createRangeBar } from './rangebar.js';
import { keyframeValue, hasKeyframes, setKeyframe } from '../engine/keyframes.js';

const QUALITIES = ['360p', '480p', '540p', '720p', '1080p'];

export function initTransport(ctx) {
  const { state, player, audio, compositor, api, init } = ctx;
  const previewStage = $('#previewStage');
  const sourceStage = $('#sourceStage');
  const sourceVideo = $('#sourceVideo');
  const sourceImage = $('#sourceImage');
  const sourceAudio = $('#sourceAudio');
  const sourceEmpty = $('#sourceEmpty');
  const controls = $('#sourceControls');
  const srcRange = $('#srcRangeLabel');
  const srcTime = $('#srcTime');
  const srcName = $('#srcName');
  const srcAdd = $('#srcAddRange');
  const srcDrag = $('#srcDragRange');
  const timeDisplay = $('#timeDisplay');
  const durDisplay = $('#durationDisplay');
  const previewStats = $('#previewStats');
  const qualitySelect = $('#qualitySelect');
  const volume = $('#volumeSlider');
  const viewerInfo = $('#viewerInfo');
  const playBtn = $('#btnPlay');

  let sourceEl = null;

  // Barra com marcadores I/O: o corte pode ser feito direto na barra.
  const srcBar = createRangeBar($('#srcRangeBar'), {
    onSeek: (t) => {
      if (!sourceEl || sourceEl === sourceImage) return;
      try { sourceEl.currentTime = t; } catch (e) { /* noop */ }
      updateSourceUi();
    },
    onRangeChange: (a, b) => {
      const media = state.media(state.sourceMediaId);
      if (!media) return;
      state.sourceIn = a;
      state.sourceOut = b;
      state.setMediaRange(media.id, a, b);
      updateSourceUi();
    },
  });

  /* ---------- viewer ---------- */
  function setViewer(mode) {
    // O monitor de origem foi removido: o recorte de mídia agora é feito na
    // prévia que abre ao passar o mouse sobre a mídia na biblioteca.
    state.viewerMode = 'program';
    for (const b of $$('.vtab')) b.classList.toggle('active', b.dataset.viewer === 'program');
    previewStage.classList.remove('hidden');
    if (sourceStage) sourceStage.classList.add('hidden');
    viewerInfo.textContent = `${state.width}×${state.height} · ${player.quality}`;
  }

  for (const b of $$('.vtab')) b.addEventListener('click', () => setViewer(b.dataset.viewer));

  /* ---------- source monitor ---------- */
  function clearSource() {
    try { sourceVideo.pause(); } catch (e) { /* noop */ }
    sourceVideo.removeAttribute('src');
    sourceVideo.load();
    sourceImage.removeAttribute('src');
    sourceAudio.pause();
    sourceAudio.removeAttribute('src');
    sourceVideo.classList.remove('show');
    sourceImage.classList.remove('show');
    sourceEl = null;
  }

  async function openSource(mediaId) {
    // Sem monitor de origem: seleciona a mídia na biblioteca. O intervalo é
    // marcado na prévia que aparece ao passar o mouse sobre ela.
    const media = state.media(mediaId);
    if (!media) return;
    state.sourceMediaId = media.id;
    state.viewerMode = 'program';
    if (typeof ctx.setLeftTab === 'function') ctx.setLeftTab('media');
    bus.emit('media:changed', { selected: media.id });
    showToast(`“${media.name}”: passe o mouse na mídia para marcar início e fim.`, 'info', 2600);
    return;
  }

  async function legacyOpenSource(mediaId) {
    const media = state.media(mediaId);
    if (!media) return;
    state.sourceMediaId = media.id;
    bus.emit('media:changed', { selected: media.id });
    setViewer('source');
    clearSource();
    sourceEmpty.classList.add('hidden');
    const isAudio = media.kind === 'audio';
    const isImage = media.kind === 'image' || media.kind === 'gif';
    sourceEmpty.textContent = '';
    if (!isAudio) sourceStage.classList.remove('source-audio');
    if (isImage) {
      sourceImage.src = media.src;
      sourceImage.classList.add('show');
      sourceEl = sourceImage;
    } else if (isAudio) {
      sourceAudio.src = media.audioUrl || media.src;
      sourceAudio.classList.add('show');
      sourceEl = sourceAudio;
    } else {
      sourceVideo.src = media.proxyReady && media.proxyUrl ? media.proxyUrl : media.src;
      sourceVideo.classList.add('show');
      sourceVideo.load();
      sourceEl = sourceVideo;
    }
    const dur = Math.max(0.1, Number(media.duration) || (isImage ? 5 : 10));
    const marked = state.rangeFor(media.id);
    state.sourceIn = marked ? marked.in : 0;
    state.sourceOut = marked ? marked.out : dur;
    controls.classList.remove('hidden');
    srcName.textContent = media.name + (media.kind ? ` · ${media.kind}` : '');
    controls.querySelectorAll('#srcMarkIn,#srcMarkOut').forEach((b) => { b.disabled = false; });
    srcBar.set({ duration: dur, in: state.sourceIn, out: state.sourceOut, time: 0 });
    sourceAudio.controls = false;
    sourceAudio.volume = 0.9;
    if (sourceEl && sourceEl !== sourceImage) {
      sourceEl.addEventListener('loadedmetadata', () => {
        const real = Math.max(0.1, Number(sourceEl.duration) || 0);
        if (real) {
          state.sourceOut = Math.min(state.sourceOut == null ? real : state.sourceOut, real);
          srcBar.setDuration(real);
        }
        updateSourceUi();
      }, { once: true });
    }
    updateSourceUi();
    viewerInfo.textContent = `Origem: ${media.name}`;
  }

  function sourceCurrentTime() {
    if (!sourceEl) return 0;
    if (sourceEl === sourceImage) return 0;
    return Number(sourceEl.currentTime) || 0;
  }

  function sourceDuration() {
    if (!sourceEl) return 0;
    const media = state.media(state.sourceMediaId);
    const stored = Number(media && media.duration) || 0;
    if (sourceEl === sourceImage) return Math.max(0.1, stored || 5);
    return Number(sourceEl.duration) || stored || 0;
  }

  function updateSourceUi() {
    const media = state.media(state.sourceMediaId);
    if (!media) { controls.classList.add('hidden'); sourceEmpty.classList.remove('hidden'); return; }
    const cur = sourceCurrentTime();
    const dur = Math.max(0.1, sourceDuration());
    const inn = clamp(Number(state.sourceIn) || 0, 0, Math.max(0, dur - 0.05));
    const out = state.sourceOut == null ? dur : clamp(Number(state.sourceOut), inn + 0.05, dur);
    srcBar.set({ duration: dur, in: inn, out, time: cur });
    srcTime.textContent = `${cur.toFixed(2)}s / ${dur.toFixed(2)}s`;
    srcRange.textContent = `${formatShort(inn)} → ${formatShort(out)} (${(out - inn).toFixed(2)}s)`;
    srcAdd.disabled = out - inn <= 0.05;
    srcDrag.draggable = out - inn > 0.05;
    if (media.kind === 'image' || media.kind === 'gif') srcRange.textContent = `${media.kind} · ${(out - inn).toFixed(2)}s marcados`;
  }

  function commitSourceRange(a, b) {
    const media = state.media(state.sourceMediaId);
    if (!media) return;
    state.sourceIn = a;
    state.sourceOut = b;
    state.setMediaRange(media.id, a, b);
    updateSourceUi();
  }

  function markIn() {
    showToast('Marque o início arrastando a alça “I” na prévia da mídia (passar o mouse na biblioteca).', 'info', 3000);
  }

  function markOut() {
    showToast('Marque o fim arrastando a alça “O” na prévia da mídia (passar o mouse na biblioteca).', 'info', 3000);
  }

  $('#srcMarkIn').addEventListener('click', markIn);
  $('#srcMarkOut').addEventListener('click', markOut);
  $('#srcClear').addEventListener('click', () => {
    const dur = Math.max(0.1, sourceDuration());
    const media = state.media(state.sourceMediaId);
    state.sourceIn = 0;
    state.sourceOut = dur;
    if (media) state.clearMediaRange(media.id);
    srcBar.set({ duration: dur, in: 0, out: dur, time: sourceCurrentTime() });
    updateSourceUi();
  });
  srcAdd.addEventListener('click', () => {
    const media = state.media(state.sourceMediaId);
    if (!media) return;
    addMediaClip(ctx, media, state.playhead, null, { useRange: true });
    showToast('Intervalo marcado adicionado na timeline.', 'success');
    setViewer('program');
  });
  srcDrag.addEventListener('dragstart', (e) => {
    const media = state.media(state.sourceMediaId);
    if (!media) return;
    const r = state.sourceRange();
    const payload = { kind: 'media', mediaId: media.id, useRange: !!state.rangeFor(media.id), in: r.in, duration: r.duration };
    state.dragPayload = payload;
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('application/x-vcut-media', JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', media.name);
    srcDrag.classList.add('dragging');
  });
  srcDrag.addEventListener('dragend', () => { srcDrag.classList.remove('dragging'); state.dragPayload = null; });

  sourceVideo.addEventListener('timeupdate', updateSourceUi);
  sourceAudio.addEventListener('timeupdate', updateSourceUi);
  sourceVideo.addEventListener('ended', () => { if (sourceEl === sourceVideo) updateSourceUi(); });
  sourceVideo.addEventListener('play', updateSourceUi);

  /* ---------- program transport ---------- */
  playBtn.addEventListener('click', () => {
    if (state.viewerMode === 'source' && sourceEl) {
      if (sourceEl === sourceImage) return;
      if (sourceEl.paused) sourceEl.play().catch(() => {});
      else sourceEl.pause();
      return;
    }
    player.toggle();
  });

  $('#btnStop').addEventListener('click', () => {
    if (state.viewerMode === 'source' && sourceEl && sourceEl !== sourceImage) {
      sourceEl.pause();
      sourceEl.currentTime = 0;
      return;
    }
    player.pause();
    player.seek(0);
  });
  $('#btnPrev').addEventListener('click', () => player.stepFrame(-1));
  $('#btnNext').addEventListener('click', () => player.stepFrame(1));
  $('#btnLoop').addEventListener('click', (e) => {
    player.loop = !player.loop;
    e.currentTarget.classList.toggle('active', player.loop);
    showToast(player.loop ? 'Repetição ativada.' : 'Repetição desativada.', 'info', 1200);
  });

  qualitySelect.addEventListener('change', () => {
    player.setQuality(qualitySelect.value);
    state.quality = qualitySelect.value;
    api.settings.set('preview.quality', qualitySelect.value).catch(() => {});
    viewerInfo.textContent = `${state.width}×${state.height} · ${player.quality}`;
  });

  volume.value = String(state.masterVolume == null ? 1 : state.masterVolume);
  volume.addEventListener('input', () => {
    const v = Number(volume.value);
    state.masterVolume = v;
    audio.setVolume(v);
    api.settings.set('audio.masterVolume', v).catch(() => {});
  });

  $('#btnSafe').addEventListener('click', (e) => {
    compositor.showGuides = !compositor.showGuides;
    e.currentTarget.classList.toggle('active', compositor.showGuides);
    player.invalidate();
  });
  $('#btnFullscreen').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (previewStage.requestFullscreen) previewStage.requestFullscreen().catch(() => {});
  });

  /* ---------- mover/redimensionar direto no monitor ---------- */
  function clipAtPoint(px, py) {
    const t = state.playhead;
    for (const track of state.project.tracks) {
      if (track.type !== 'video' || track.hidden) continue;
      for (const c of track.clips) {
        if (!c.enabled || c.type === 'effect' || c.type === 'lut' || c.type === 'audio') continue;
        if (t < c.start || t >= c.start + c.duration) continue;
        const r = compositor.clipRect(c, t);
        if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return { clip: c, rect: r };
      }
    }
    return null;
  }

  function stagePoint(e) {
    const r = previewStage.getBoundingClientRect();
    return { x: (e.clientX - r.left) / Math.max(1, r.width), y: (e.clientY - r.top) / Math.max(1, r.height), rect: r };
  }

  previewStage.addEventListener('mousemove', (e) => {
    if (state.viewerMode !== 'program') return;
    const p = stagePoint(e);
    previewStage.style.cursor = clipAtPoint(p.x, p.y) ? 'move' : '';
  });

  previewStage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || state.viewerMode !== 'program') return;
    const p = stagePoint(e);
    const hit = clipAtPoint(p.x, p.y);
    if (!hit) return;
    const clip = hit.clip;
    if (!state.selection.has(clip.id)) state.select(clip.id);
    const tr = clip.transform || (clip.transform = { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false });
    const x0 = Number(keyframeValue(clip, 'transform.x', state.playhead, Number(tr.x) || 0));
    const y0 = Number(keyframeValue(clip, 'transform.y', state.playhead, Number(tr.y) || 0));
    const sx = e.clientX;
    const sy = e.clientY;
    state.checkpoint('Mover no monitor');
    let moved = false;
    const onMove = (ev) => {
      const dx = (ev.clientX - sx) / Math.max(1, p.rect.width);
      const dy = (ev.clientY - sy) / Math.max(1, p.rect.height);
      if (!moved && Math.abs(ev.clientX - sx) < 2 && Math.abs(ev.clientY - sy) < 2) return;
      moved = true;
      if (hasKeyframes(clip, 'transform.x')) setKeyframe(clip, 'transform.x', state.playhead, x0 + dx);
      else tr.x = x0 + dx;
      if (hasKeyframes(clip, 'transform.y')) setKeyframe(clip, 'transform.y', state.playhead, y0 + dy);
      else tr.y = y0 + dy;
      player.invalidate();
      bus.emit('clips:changed', { id: clip.id, live: true });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      if (moved) {
        state.markChanged('clips:changed', { id: clip.id });
        showToast('Posição atualizada. Use a alça do inspetor para escala.', 'info', 1600);
      } else {
        state.history.pop();
        bus.emit('history', {});
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  });

  /* ---------- status ---------- */
  bus.on('time', ({ time }) => {
    timeDisplay.textContent = formatTime(time, state.fps);
    if (state.viewerMode === 'source') updateSourceUi();
  });
  bus.on('state', () => {
    durDisplay.textContent = formatTime(state.projectDuration(), state.fps);
    qualitySelect.value = state.quality;
  });
  bus.on('project:changed', () => {
    durDisplay.textContent = formatTime(state.projectDuration(), state.fps);
  });
  bus.on('playback', ({ playing, pending }) => {
    playBtn.textContent = playing && !pending ? '❚❚' : '▶';
    playBtn.classList.toggle('active', !!playing);
  });
  bus.on('stats', (s) => {
    previewStats.textContent = `${s.fps || 0} fps · ${(s.ms || 0).toFixed(1)} ms · ${s.clips || 0}c ${s.effects || 0}fx${s.gpu ? ' · GPU' : ''}`;
  });
  bus.on('quality', ({ quality, width, height, temporary }) => {
    // Durante o play o canvas pode rodar em resolução menor (modo edição).
    // O seletor continua mostrando a qualidade escolhida para pausar.
    if (!temporary) qualitySelect.value = quality;
    if (state.viewerMode === 'program') {
      viewerInfo.textContent = `${width}×${height} · ${quality}${temporary ? ' (edição)' : ''}`;
    }
  });

  /* ---------- visualizer ---------- */
  const viz = $('#vizCanvas');
  player.vizCanvas = viz;
  function resizeViz() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    viz.width = Math.max(64, Math.round(viz.clientWidth * dpr));
    viz.height = Math.max(24, Math.round(viz.clientHeight * dpr));
  }
  new ResizeObserver(resizeViz).observe(viz);
  resizeViz();

  durDisplay.textContent = formatTime(state.projectDuration(), state.fps);
  qualitySelect.value = state.quality;
  viewerInfo.textContent = `${state.width}×${state.height} · ${player.quality}`;

  setupDropHint();

  ctx.openSource = openSource;
  ctx.setViewer = setViewer;
  ctx.transport = { setViewer, openSource, markIn, markOut, updateSourceUi, get sourceEl() { return sourceEl; } };
}

function setupDropHint() {
  const hint = $('#dropHint');
  if (!hint) return;
  let hideTimer = null;
  const show = () => {
    hint.style.opacity = '1';
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { hint.style.opacity = '0'; }, 2600);
  };
  window.addEventListener('dragenter', show);
  window.addEventListener('dragover', show);
  window.addEventListener('dragleave', (e) => {
    if (e.clientX <= 0 || e.clientY <= 0) hint.style.opacity = '0';
  });
  window.addEventListener('drop', show);
  show();
}
