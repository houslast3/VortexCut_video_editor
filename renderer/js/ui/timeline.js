import { bus } from '../core/bus.js';
import { $, $$, clamp, formatTime, formatShort, escapeHtml } from '../core/util.js';
import { showToast } from './toast.js';
import { showContextMenu } from './contextmenu.js';
import { keyframeTimes, keyframeValue, setKeyframe } from '../engine/keyframes.js';
import { nearestConnectedCut, transitionPair } from '../engine/transitions.js';
import {
  addMediaClip, addEffectClip, addTextClip, addAudioEffectClip, addTransitionAtJoin, applyEffectToSelection,
  findTrack, nextFreeStart, ensureTrack,
} from './actions.js';

const HEAD_W = 148;
const MIN_DUR = 0.06;
const EDGE_PX = 7;
const SNAP_PX = 8;

const KIND_LABEL = { video: 'VÍDEO', audio: 'ÁUDIO', effect: 'FX', lut: 'LUT' };

function kindOf(clip) {
  if (!clip) return 'video';
  if (clip.type === 'audio') return 'audio';
  if (clip.type === 'effect') return 'effect';
  if (clip.type === 'lut') return 'lut';
  return 'video';
}

export function initTimeline(ctx) {
  const { state, registry, api } = ctx;
  const audioEngine = ctx.audio;
  const scroll = $('#timelineScroll');
  const inner = $('#timelineInner');
  const ruler = $('#rulerCanvas');
  const trackList = $('#trackList');
  const playhead = $('#playhead');
  const snapLine = $('#snapLine');
  const info = $('#timelineInfo');
  const zoomRange = $('#zoomRange');
  const snapToggle = $('#snapToggle');
  const toolbar = $('#timelineToolbar');

  const peakCache = new Map();
  const filmCache = new Map();
  const filmPending = new Set();
  const filmCanvases = new Map();
  const filmQueue = [];
  let filmTimer = 0;
  let filmRunning = false;
  let pps = clamp(Number(state.zoom) || 90, 12, 420);
  let raf = 0;
  let dragging = false;
  let dropLine = null;
  let tip = null;
  let ghost = null;
  let ghostLabel = null;

  zoomRange.value = String(pps);
  snapToggle.checked = state.snap !== false;

  function contentWidth() {
    const view = Math.max(240, scroll.clientWidth - HEAD_W);
    const dur = state.projectDuration() + 6;
    return Math.max(view, Math.round(dur * pps));
  }

  function laneTime(clientX, laneEl) {
    const r = laneEl.getBoundingClientRect();
    return Math.max(0, (clientX - r.left) / pps);
  }

  function timeFromClientX(clientX) {
    const r = ruler.getBoundingClientRect();
    return Math.max(0, (clientX - r.left) / pps);
  }

  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (dragging) return;
      render();
    });
  }

  function clipName(clip) {
    const media = clip.mediaId ? state.media(clip.mediaId) : null;
    if (clip.type === 'text') return clip.text && clip.text.text ? clip.text.text : (clip.label || 'Texto');
    if (clip.type === 'effect' || clip.type === 'lut') {
      const mod = registry.get(clip.effectId || clip.lutId);
      return (mod && mod.name) || clip.label || (clip.type === 'lut' ? 'LUT' : 'Efeito');
    }
    return clip.label || (media && media.name) || clip.type;
  }

  function clipSub(clip) {
    const parts = [`${clip.duration.toFixed(2)}s`];
    if (clip.speed && clip.speed !== 1) parts.push(`${clip.speed.toFixed(2)}×`);
    if (clip.effects && clip.effects.length) parts.push(`${clip.effects.length}fx`);
    if (clip.audioFx && clip.audioFx.length) parts.push(`${clip.audioFx.length}a`);
    if (clip.tracking) parts.push(clip.tracking.type || 'track');
    return parts.join(' · ');
  }

  function loadPeaks(media, clip, canvas) {
    if (!media || !canvas) return;
    if (peakCache.has(media.id)) {
      drawPeaks(canvas, peakCache.get(media.id), clip);
      return;
    }
    if (!media.peaksUrl) {
      drawPeaks(canvas, null, clip);
      return;
    }
    fetch(media.peaksUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        let peaks = null;
        if (Array.isArray(data)) peaks = data;
        else if (data && Array.isArray(data.peaks)) peaks = data.peaks;
        if (!peaks || !peaks.length) return;
        peakCache.set(media.id, peaks);
        if (canvas.isConnected) drawPeaks(canvas, peaks, clip);
      })
      .catch(() => {});
  }

  /** Waveform do trecho usado pelo clipe (in→out), ocupando toda a largura. */
  function drawPeaks(canvas, peaks, clip) {
    const w = Math.max(8, Math.min(5000, Math.round(canvas.clientWidth || 120)));
    const h = Math.max(8, Math.round(canvas.clientHeight || 22));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    if (!peaks || !peaks.length) {
      c.fillStyle = 'rgba(255,255,255,.18)';
      c.fillRect(0, h / 2, w, 1);
      return;
    }
    const media = clip && clip.mediaId ? state.media(clip.mediaId) : null;
    const dur = Math.max(0.01, Number(media && media.duration) || peaks.length);
    const speed = Math.max(0.01, Number(clip && clip.speed) || 1);
    const from = Math.max(0, Number(clip && clip.in) || 0);
    const to = Math.max(from + 0.01, from + (Number(clip && clip.duration) || dur) * speed);
    const i0 = clamp((from / dur) * peaks.length, 0, peaks.length - 1);
    const i1 = clamp((to / dur) * peaks.length, i0 + 1, peaks.length);
    const n = Math.max(1, Math.floor(w));
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(165,243,252,.85)');
    grad.addColorStop(1, 'rgba(34,211,238,.55)');
    c.fillStyle = grad;
    for (let i = 0; i < n; i++) {
      const p = i0 + ((i1 - i0) * i) / n;
      const v = Math.max(0, Math.min(1, Number(peaks[Math.floor(p)]) || 0));
      const bh = Math.max(1, v * (h - 2));
      c.fillRect(i, (h - bh) / 2, 1, bh);
    }
  }

  function curveCanvasY(value, h) {
    return h - Math.max(0, Math.min(2, value)) / 2 * (h - 4) - 2;
  }

  /** Curva de volume animada (pontos) desenhada por cima do clipe. */
  function drawVolume(canvas, clip) {
    if (!canvas) return;
    const w = Math.max(8, Math.min(5000, Math.round(canvas.clientWidth || 120)));
    const h = Math.max(8, Math.round(canvas.clientHeight || 22));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const dur = Math.max(0.01, clip.duration);
    const vAt = (local) => {
      if (audioEngine) return clamp(audioEngine.volumeAt(clip, local), 0, 2);
      return Number(keyframeValue(clip, 'volume', clip.start + local, clip.volume == null ? 1 : clip.volume));
    };
    c.strokeStyle = 'rgba(250,204,21,.9)';
    c.lineWidth = 1.4;
    c.beginPath();
    const steps = Math.max(2, Math.min(240, Math.round(w / 3)));
    for (let i = 0; i <= steps; i++) {
      const x = (w * i) / steps;
      const y = curveCanvasY(vAt((dur * i) / steps), h);
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
    c.fillStyle = '#facc15';
    for (const p of clip.volumePoints || []) {
      const x = (Number(p.t) / dur) * w;
      const y = curveCanvasY(Number(p.v), h);
      c.beginPath();
      c.arc(x, y, 3, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = 'rgba(250,204,21,.22)';
    c.fillRect(0, 0, w, 1);
  }

  /* ---------- filmstrip (quadros ao longo do clipe) ---------- */
  function filmKey(clip) {
    return `${clip.mediaId}|${(Number(clip.in) || 0).toFixed(2)}|${(Number(clip.duration) || 0).toFixed(2)}|${Math.max(1, Math.round(clip.duration * pps / 48))}`;
  }

  function drawFilm(canvas, frames) {
    if (!canvas) return;
    const w = Math.max(8, Math.round(canvas.clientWidth || 120));
    const h = Math.max(8, Math.round(canvas.clientHeight || 40));
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, w, h);
    if (!frames || !frames.length) return;
    const each = w / frames.length;
    for (let i = 0; i < frames.length; i++) {
      const img = frames[i];
      if (!img) continue;
      const sw = img.width || img.videoWidth;
      const sh = img.height || img.videoHeight;
      if (!sw || !sh) continue;
      const scale = Math.max(each / sw, h / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      try {
        c.drawImage(img, i * each + (each - dw) / 2, (h - dh) / 2, dw, dh);
      } catch (e) { /* frame indisponível */ }
    }
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(6,6,10,.35)');
    grad.addColorStop(1, 'rgba(6,6,10,.72)');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
  }

  function queueFilm(canvas, clip, media, count) {
    if (!canvas || !media || media.kind === 'audio') return;
    const key = filmKey(clip);
    if (filmCache.has(key)) {
      drawFilm(canvas, filmCache.get(key));
      return;
    }
    // A timeline é reconstruída a cada edição: guarda todos os canvases que
    // pediram este clipe e desenha em todos quando os quadros chegarem.
    let set = filmCanvases.get(key);
    if (!set) { set = new Set(); filmCanvases.set(key, set); }
    if (set.size < 6) set.add(canvas);
    if (filmPending.has(key)) return;
    filmPending.add(key);
    filmQueue.push({ canvas, clip, media, count, key });
    // Só extrai quadros quando a timeline fica parada: durante arraste/edição
    // a decodificação de vários vídeos atrapalhava a interação.
    clearTimeout(filmTimer);
    filmTimer = setTimeout(pumpFilm, 480);
  }

  async function pumpFilm() {
    if (filmRunning) return;
    const job = filmQueue.shift();
    if (!job) return;
    filmRunning = true;
    try {
      const frames = await extractFrames(job.media, job.clip, job.count);
      filmCache.set(job.key, frames);
      if (filmCache.size > 80) filmCache.delete(filmCache.keys().next().value);
      const set = filmCanvases.get(job.key);
      for (const c of set || [job.canvas]) drawFilm(c, frames);
      filmCanvases.delete(job.key);
    } catch (e) { /* sem quadros */ }
    filmPending.delete(job.key);
    filmRunning = false;
    if (filmQueue.length) setTimeout(pumpFilm, 140);
  }

  function extractFrames(media, clip, count) {
    return new Promise((resolve, reject) => {
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.crossOrigin = 'anonymous';
      const src = media.proxyReady && media.proxyUrl ? media.proxyUrl : media.src;
      const n = clamp(Math.round(count), 1, 8);
      const frames = [];
      let done = false;
      const finish = () => { if (done) return; done = true; try { v.removeAttribute('src'); v.load(); } catch (e) { /* noop */ } resolve(frames); };
      const timer = setTimeout(finish, 8000);
      v.addEventListener('error', () => { clearTimeout(timer); finish(); });
      const grab = (i) => {
        if (i >= n) { clearTimeout(timer); finish(); return; }
        const speed = Math.max(0.01, Number(clip.speed) || 1);
        const t = (Number(clip.in) || 0) + ((i + 0.5) / n) * clip.duration * speed;
        const onSeeked = () => {
          v.removeEventListener('seeked', onSeeked);
          try {
            const cnv = document.createElement('canvas');
            const w = 120;
            const h = Math.max(2, Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * w));
            cnv.width = w;
            cnv.height = h;
            cnv.getContext('2d').drawImage(v, 0, 0, w, h);
            frames.push(cnv);
          } catch (e) { /* frame falhou */ }
          grab(i + 1);
        };
        v.addEventListener('seeked', onSeeked);
        try { v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - 0.01, t)); } catch (e) { onSeeked(); }
      };
      // Listeners antes do src: em mídia em cache o loadeddata dispara na hora.
      v.addEventListener('loadeddata', () => grab(0), { once: true });
      v.addEventListener('loadedmetadata', () => { if (v.readyState >= 2) grab(0); }, { once: true });
      v.src = src;
      v.load();
      if (v.readyState >= 2) setTimeout(() => grab(0), 0);
    });
  }

  function makeClipEl(clip, track) {
    const el = document.createElement('div');
    const kind = kindOf(clip);
    el.className = `clip ${kind}` + (clip.enabled === false ? ' disabled' : '') + (state.selection.has(clip.id) ? ' selected' : '');
    el.dataset.clipId = clip.id;
    el.style.left = `${Math.max(0, clip.start * pps)}px`;
    el.style.width = `${Math.max(4, clip.duration * pps)}px`;
    const media = clip.mediaId ? state.media(clip.mediaId) : null;
    const width = Math.max(4, clip.duration * pps);
    let html = '';
    if (media && clip.type === 'video' && width > 24) {
      if (media.thumbUrl) html += `<div class="c-thumb" style="background-image:url('${escapeHtml(media.thumbUrl)}')"></div>`;
      html += `<canvas class="c-film" style="--film-h:${Math.min(100, Math.max(28, width / 12))}px"></canvas>`;
    }
    html += `<div class="c-label">${escapeHtml(clipName(clip))}</div>`;
    if (clip.duration * pps > 46) html += `<div class="c-sub">${escapeHtml(clipSub(clip))}</div>`;
    const hasFx = (clip.effects && clip.effects.length) || (clip.audioFx && clip.audioFx.length);
    if (hasFx) html += `<div class="fx-dots">${'<i></i>'.repeat(Math.min(4, (clip.effects || []).length + (clip.audioFx || []).length))}</div>`;
    const isAudible = clip.type === 'audio' || (media && media.hasAudio && clip.type === 'video');
    if (isAudible && width > 24) html += `<canvas class="c-wave"></canvas>`;
    if (clip.type === 'audio' && width > 24) html += `<canvas class="c-vol"></canvas>`;
    html += `<div class="kf-marks"></div>`;
    html += `<div class="trim l" data-trim="l"></div><div class="trim r" data-trim="r"></div>`;
    el.innerHTML = html;
    const wave = el.querySelector('.c-wave');
    if (wave && media) setTimeout(() => loadPeaks(media, clip, wave), 30);
    const vol = el.querySelector('.c-vol');
    if (vol) setTimeout(() => drawVolume(vol, clip), 30);
    const film = el.querySelector('.c-film');
    if (film) setTimeout(() => queueFilm(film, clip, media, Math.max(1, Math.round(width / 56))), 40);
    const marks = el.querySelector('.kf-marks');
    if (marks) {
      for (const t of keyframeTimes(clip)) {
        const d = document.createElement('i');
        d.style.left = `${(t / Math.max(0.01, clip.duration)) * 100}%`;
        marks.appendChild(d);
      }
    }
    return el;
  }

  function makeTrackEl(track) {
    const row = document.createElement('div');
    row.className = `track ${track.type}`;
    row.dataset.trackId = track.id;
    row.style.height = `${track.height || (track.type === 'audio' ? 56 : track.type === 'effect' ? 52 : track.type === 'lut' ? 48 : 64)}px`;
    const head = document.createElement('div');
    head.className = 'thead';
    head.innerHTML = `
      <span class="ttype">${KIND_LABEL[track.type] || 'V'}</span>
      <span class="tname" title="${escapeHtml(track.name)}">${escapeHtml(track.name)}</span>
      <span class="grow"></span>
      ${track.type === 'audio' ? `<button class="tbtn ${track.muted ? 'muted' : ''}" data-act="mute" title="Silenciar faixa">♪</button>` : ''}
      ${track.type === 'video' ? `<button class="tbtn ${track.hidden ? 'on' : ''}" data-act="hide" title="Ocultar faixa">◉</button>` : ''}
      <button class="tbtn ${track.locked ? 'on' : ''}" data-act="lock" title="Travar faixa">🔒</button>`;
    row.appendChild(head);
    const lane = document.createElement('div');
    lane.className = 'lane';
    lane.dataset.trackId = track.id;
    lane.style.width = `${contentWidth()}px`;
    for (const clip of track.clips) lane.appendChild(makeClipEl(clip, track));
    if (track.type === 'video') {
      for (const clip of track.clips) {
        const pair = transitionPair(track, clip);
        if (!pair) continue;
        const marker = document.createElement('button');
        const width = Math.max(8, pair.duration * pps);
        marker.type = 'button';
        marker.className = 'transition-marker' + (state.activeTransitionId === pair.transition.id ? ' selected' : '');
        marker.dataset.transitionId = pair.transition.id;
        marker.dataset.incomingClipId = pair.incoming.id;
        marker.style.width = `${width}px`;
        marker.style.left = `${Math.max(0, pair.cut * pps - width / 2)}px`;
        marker.title = `${(registry.get(pair.transition.effectId) || {}).name || 'Transição'} · ${pair.duration.toFixed(2)}s · clique para editar`;
        marker.setAttribute('aria-label', marker.title);
        marker.innerHTML = `<span>${pair.duration >= 0.45 ? `${pair.duration.toFixed(2)}s` : ''}</span>`;
        lane.appendChild(marker);
      }
    }
    row.appendChild(lane);
    return row;
  }

  function drawRuler(width) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const h = 26;
    ruler.width = Math.round(width * dpr);
    ruler.height = Math.round(h * dpr);
    ruler.style.width = `${width}px`;
    ruler.style.height = `${h}px`;
    const c = ruler.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, h);
    c.fillStyle = '#0e0e17';
    c.fillRect(0, 0, width, h);
    const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    const major = steps.find((s) => s * pps >= 64) || 600;
    const minor = major / 5;
    const end = width / pps;
    c.strokeStyle = '#232336';
    c.fillStyle = '#71718c';
    c.font = '10px Inter, "Segoe UI", system-ui, sans-serif';
    c.textBaseline = 'top';
    for (let t = 0; t <= end; t += minor) {
      const x = Math.round(t * pps) + 0.5;
      const isMajor = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      c.beginPath();
      c.moveTo(x, isMajor ? 8 : 17);
      c.lineTo(x, 26);
      c.strokeStyle = isMajor ? '#3a3a55' : '#232336';
      c.stroke();
      if (isMajor) {
        const label = major < 1 ? `${t.toFixed(1)}s` : major < 60 ? formatShort(t) : formatShort(t);
        c.fillText(label, x + 3, 3);
      }
    }
    c.fillStyle = '#4a4a68';
    c.fillText('segundos →', width - 66, 3);
  }

  function render() {
    // Limpar a lista de faixas zera a rolagem no Chromium; guardamos e
    // restauramos para a timeline ficar exatamente onde o usuário estava.
    const keepLeft = scroll.scrollLeft;
    const keepTop = scroll.scrollTop;
    pps = clamp(Number(state.zoom) || 90, 12, 420);
    zoomRange.value = String(Math.round(pps));
    const width = contentWidth();
    trackList.innerHTML = '';
    for (const track of state.project.tracks) trackList.appendChild(makeTrackEl(track));
    drawRuler(width);
    if (!dropLine) {
      dropLine = document.createElement('div');
      dropLine.className = 'drop-line';
      dropLine.style.display = 'none';
      inner.appendChild(dropLine);
    }
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'tl-tip';
      inner.appendChild(tip);
    }
    for (const m of state.project.markers || []) {
      const el = document.createElement('div');
      el.className = 'marker';
      el.style.left = `${HEAD_W + m.t * pps}px`;
      el.title = `${m.label || 'Marcador'} — ${formatShort(m.t)}`;
      trackList.appendChild(el);
    }
    updatePlayhead();
    const clips = state.clips();
    const fx = clips.filter((c) => c.type === 'effect' || c.type === 'lut').length;
    const transitions = clips.filter((c) => c.transitionIn && transitionPair(state.clipTrack(c.id), c)).length;
    info.textContent = `${formatShort(state.projectDuration())} · ${clips.length} clipes · ${fx} FX · ${transitions} transições · ${pps.toFixed(0)}px/s`;
    for (const el of $$('.clip', trackList)) el.classList.toggle('selected', state.selection.has(el.dataset.clipId));
    applyToolUi();
    scroll.scrollLeft = keepLeft;
    scroll.scrollTop = keepTop;
  }

  function updatePlayhead() {
    const x = HEAD_W + state.playhead * pps;
    playhead.style.left = `${x}px`;
    playhead.style.display = '';
  }

  function showSnap(t) {
    if (t == null) { snapLine.style.display = 'none'; return; }
    snapLine.style.display = '';
    snapLine.style.left = `${HEAD_W + t * pps}px`;
  }

  function hideSnap() { snapLine.style.display = 'none'; }

  /* ---------- collision resolution ---------- */
  function resolveStart(track, desired, duration, ignoreIds = new Set()) {
    const clips = track.clips.filter((c) => !ignoreIds.has(c.id));
    const hits = (s) => clips.some((c) => s < c.start + c.duration - 1e-4 && s + duration > c.start + 1e-4);
    const want = Math.max(0, desired);
    if (!hits(want)) return want;
    const candidates = [0];
    for (const c of clips) {
      candidates.push(c.start + c.duration);
      candidates.push(c.start - duration);
    }
    let best = null;
    let bestD = Infinity;
    for (const cand of candidates) {
      if (cand < -1e-6) continue;
      const s = Math.max(0, cand);
      if (hits(s)) continue;
      const d = Math.abs(s - want);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best == null ? want : best;
  }

  function trackElFromPoint(clientY) {
    for (const el of $$('.track', trackList)) {
      const r = el.getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) return el;
    }
    return null;
  }

  function trackRowEl(track) {
    return track ? trackList.querySelector(`.track[data-track-id="${track.id}"]`) : null;
  }

  function ensureGhost() {
    if (ghost) return ghost;
    ghost = document.createElement('div');
    ghost.className = 'clip-ghost';
    ghostLabel = document.createElement('span');
    ghostLabel.className = 'g-label';
    ghost.appendChild(ghostLabel);
    inner.appendChild(ghost);
    return ghost;
  }

  function showGhost(track, start, duration, { drop = false, label = '' } = {}) {
    const row = trackRowEl(track);
    if (!row) { hideGhost(); return; }
    ensureGhost();
    const top = 26 + row.offsetTop + 4;
    ghost.style.display = 'block';
    ghost.style.left = `${HEAD_W + Math.max(0, start) * pps}px`;
    ghost.style.top = `${top}px`;
    ghost.style.height = `${Math.max(10, row.offsetHeight - 8)}px`;
    ghost.style.width = `${Math.max(4, Math.max(0.05, duration) * pps)}px`;
    ghost.classList.toggle('drop', !!drop);
    ghost.classList.toggle('move', !drop);
    ghostLabel.textContent = label || `${start.toFixed(2)}s · ${duration.toFixed(2)}s`;
  }

  function hideGhost() {
    if (ghost) ghost.style.display = 'none';
  }

  function syncClipEl(clip) {
    const el = trackList.querySelector(`.clip[data-clip-id="${clip.id}"]`);
    if (!el) return;
    const track = state.clipTrack(clip.id);
    const row = trackRowEl(track);
    const lane = row && row.querySelector('.lane');
    if (lane && el.parentElement !== lane) lane.appendChild(el);
    el.style.left = `${Math.max(0, clip.start * pps)}px`;
    el.style.width = `${Math.max(4, clip.duration * pps)}px`;
  }

  function payloadInfo(payload) {
    if (!payload) return null;
    if (payload.kind === 'media') {
      const media = state.media(payload.mediaId);
      if (!media) return null;
      const kind = media.kind === 'audio' ? 'audio' : 'video';
      const stored = state.rangeFor(media.id);
      const duration = payload.useRange && stored ? stored.duration : (Number(media.duration) || (kind === 'audio' ? 3 : 5));
      return { kind, duration: Math.max(0.1, Number(duration) || 5) };
    }
    if (payload.kind === 'media-batch') {
      const items = (payload.items || []).filter((it) => state.media(it.mediaId));
      if (!items.length) return null;
      const kind = items.some((it) => state.media(it.mediaId).kind !== 'audio') ? 'video' : 'audio';
      let duration = 0;
      for (const it of items) {
        const media = state.media(it.mediaId);
        const stored = state.rangeFor(media.id);
        duration += it.useRange && stored ? stored.duration : (Number(media.duration) || (media.kind === 'audio' ? 3 : 5));
      }
      return { kind, duration: Math.max(0.1, duration), count: items.length };
    }
    if (payload.kind === 'effect') return {
      kind: payload.category === 'transition' ? 'transition' : payload.category === 'lut' ? 'lut' : 'effect',
      duration: Number(payload.duration) || Number((registry.get(payload.effectId) || {}).defaultDuration) || 5,
    };
    if (payload.kind === 'text') return { kind: 'video', duration: Number(payload.duration) || 5 };
    return null;
  }

  function pickDropTrack(hoveredRow, kind) {
    if (hoveredRow) {
      const t = state.track(hoveredRow.dataset.trackId);
      if (t && !t.locked && t.type === kind) return t;
    }
    return state.project.tracks.find((t) => t.type === kind && !t.locked) || null;
  }

  function dragPayloadFromEvent(e) {
    const dt = e.dataTransfer;
    if (dt) {
      for (const mime of ['application/x-vcut-media-batch', 'application/x-vcut-media', 'application/x-vcut-effect', 'application/x-vcut-text']) {
        try {
          const raw = dt.getData(mime);
          if (raw) return JSON.parse(raw);
        } catch (err) { /* dado ainda não disponível */ }
      }
    }
    return state.dragPayload || null;
  }

  /* ---------- pointer interactions ---------- */
  /* ---------- curva de volume direto no clipe de áudio ---------- */
  function volumeValueAtY(el, clientY) {
    const r = el.getBoundingClientRect();
    return clamp((1 - (clientY - r.top) / Math.max(1, r.height)) * 2, 0, 2);
  }

  function volumeLocalAtX(el, clientX) {
    const r = el.getBoundingClientRect();
    return clamp((clientX - r.left) / Math.max(1, r.width), 0, 1);
  }

  function nearVolumeLine(el, clip, ev) {
    const local = volumeLocalAtX(el, ev.clientX) * Math.max(0.01, clip.duration);
    const base = audioEngine ? audioEngine.volumeAt(clip, local) : Number(clip.volume == null ? 1 : clip.volume);
    const y = volumeValueAtY(el, ev.clientY);
    const r = el.getBoundingClientRect();
    return Math.abs(y - base) * (r.height / 2) <= 9;
  }

  function startVolumeDrag(e, clip, el) {
    dragging = true;
    state.checkpoint('Curva de volume');
    clip.volumePoints = Array.isArray(clip.volumePoints) ? clip.volumePoints : [];
    const local = volumeLocalAtX(el, e.clientX) * clip.duration;
    const value = volumeValueAtY(el, e.clientY);
    const tol = Math.max(0.02, 7 / pps);
    let point = clip.volumePoints.find((p) => Math.abs(Number(p.t) - local) <= tol);
    if (e.altKey && point) {
      clip.volumePoints = clip.volumePoints.filter((p) => p !== point);
      state.markChanged('clips:changed');
      dragging = false;
      render();
      showToast('Ponto de volume removido.', 'info', 1200);
      return;
    }
    if (!point) {
      point = { t: local, v: value };
      clip.volumePoints.push(point);
    }
    let moved = false;
    const paint = () => {
      const canv = el.querySelector('.c-vol');
      if (canv) drawVolume(canv, clip);
    };
    const onMove = (ev) => {
      moved = true;
      point.t = volumeLocalAtX(el, ev.clientX) * clip.duration;
      point.v = volumeValueAtY(el, ev.clientY);
      state.dirty = true;
      paint();
      bus.emit('clips:changed', { id: clip.id, live: true });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      clip.volumePoints.sort((a, b) => a.t - b.t);
      dragging = false;
      state.markChanged('clips:changed', { id: clip.id });
      if (moved) showToast('Curva de volume atualizada.', 'info', 1200);
      render();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  }

  /* ---------- seleção por retângulo (vários clipes) ---------- */
  function startMarquee(e, lane) {
    const innerRect = inner.getBoundingClientRect();
    const sx = e.clientX - innerRect.left;
    const sy = e.clientY - innerRect.top;
    let boxEl = null;
    let moved = false;
    const hits = new Set();
    const onMove = (ev) => {
      const cx = ev.clientX - innerRect.left;
      const cy = ev.clientY - innerRect.top;
      if (!moved && Math.abs(cx - sx) < 4 && Math.abs(cy - sy) < 4) return;
      moved = true;
      if (!boxEl) {
        boxEl = document.createElement('div');
        boxEl.className = 'tl-marquee';
        inner.appendChild(boxEl);
      }
      const l = Math.min(sx, cx);
      const t = Math.min(sy, cy);
      const w = Math.abs(cx - sx);
      const h = Math.abs(cy - sy);
      boxEl.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${h}px`;
      hits.clear();
      for (const el of $$('.clip', trackList)) {
        const r = el.getBoundingClientRect();
        const ex = r.left - innerRect.left;
        const ey = r.top - innerRect.top;
        const inside = ex < l + w && ex + r.width > l && ey < t + h && ey + r.height > t;
        el.classList.toggle('marquee-hit', inside);
        if (inside) hits.add(el.dataset.clipId);
      }
    };
    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      if (boxEl) boxEl.remove();
      for (const el of $$('.clip.marquee-hit', trackList)) el.classList.remove('marquee-hit');
      if (moved) {
        const add = ev.shiftKey || ev.ctrlKey;
        const next = add ? new Set([...state.selection, ...hits]) : hits;
        state.selectMany([...next]);
        if (next.size) showToast(`${next.size} clipe(s) selecionado(s).`, 'info', 1400);
      } else {
        state.select(null);
        ctx.player.seek(laneTime(e.clientX, lane));
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  }

  trackList.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const transitionMarker = e.target.closest('.transition-marker');
    if (transitionMarker) {
      e.preventDefault();
      e.stopPropagation();
      const incoming = state.clip(transitionMarker.dataset.incomingClipId);
      const track = incoming && state.clipTrack(incoming.id);
      const pair = incoming && transitionPair(track, incoming);
      if (!pair) { showToast('A junção mudou; esta transição precisa ser aplicada novamente.', 'warn'); return; }
      state.activeTransitionId = pair.transition.id;
      state.select(incoming.id);
      ctx.inspector && ctx.inspector.setTab('props');
      ctx.player.seek(pair.cut, { keepPlaying: false });
      return;
    }
    const lane = e.target.closest('.lane');
    if (!lane) return;
    const track = state.track(lane.dataset.trackId);
    if (!track) return;
    const clipEl = e.target.closest('.clip');
    if (!clipEl) {
      e.preventDefault();
      startMarquee(e, lane);
      return;
    }
    const clip = state.clip(clipEl.dataset.clipId);
    if (!clip) return;
    state.activeTransitionId = null;
    const at = laneTime(e.clientX, lane);
    if (state.tool === 'razor') {
      e.preventDefault();
      const right = state.splitClip(clip.id, at);
      if (!right) showToast('Coloque a faca dentro do clipe.', 'info', 1800);
      return;
    }
    if (track.locked) { showToast('Faixa travada.', 'warn', 1600); return; }
    // Arrastar a linha de volume do áudio ajusta a curva em vez de mover o clipe.
    if (clip.type === 'audio' && nearVolumeLine(clipEl, clip, e)) {
      e.preventDefault();
      if (!state.selection.has(clip.id)) state.select(clip.id);
      startVolumeDrag(e, clip, clipEl);
      return;
    }
    const additive = e.shiftKey || e.ctrlKey;
    if (additive) state.select(clip.id, { additive: true });
    else if (!state.selection.has(clip.id)) state.select(clip.id);
    else { state.primaryClipId = clip.id; bus.emit('selection', {}); }
    if (clip.enabled === false) state.select(clip.id);
    e.preventDefault();
    const trimHandle = e.target.closest('.trim');
    startClipDrag(e, clip, track, trimHandle ? (trimHandle.dataset.trim === 'l' ? 'trim-l' : 'trim-r') : 'move');
  });

  function startClipDrag(e, clip, track, mode) {
    dragging = true;
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { start: clip.start, duration: clip.duration, in: clip.in, out: clip.out };
    const media = clip.mediaId ? state.media(clip.mediaId) : null;
    const speed = Math.max(0.01, Number(clip.speed) || 1);
    const kind = kindOf(clip);
    let moving = [clip];
    if (mode === 'move') {
      const sel = state.selectedClips().filter((c) => kindOf(c) === kind);
      if (kind === 'effect' || kind === 'lut') moving = [clip];
      else if (sel.length && sel.some((c) => c.id === clip.id)) moving = sel;
    }
    const ids = moving.map((c) => c.id);
    const idSet = new Set(ids);
    const origStarts = new Map(moving.map((c) => [c.id, c.start]));
    const origTrack = state.clipTrack(clip.id);
    const multi = moving.length > 1;
    state.checkpoint(mode === 'move' ? 'Mover clipe' : 'Aparar clipe');
    ensureGhost();
    let moved = false;
    let currentTrack = origTrack;
    let lastTargetTrack = origTrack;

    const targets = state.snapTargets(ids);

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      moved = true;
      const delta = dx / pps;
      if (mode === 'move') {
        let newStart = Math.max(0, orig.start + delta);
        let snappedTo = null;
        if (state.snap !== false) {
          const thr = SNAP_PX / pps;
          let bestD = thr;
          for (const t of targets) {
            for (const cand of [t, t - clip.duration]) {
              const d = Math.abs(cand - newStart);
              if (d < bestD) { bestD = d; newStart = Math.max(0, cand); snappedTo = t; }
            }
          }
        }
        showSnap(snappedTo);

        let targetTrack = currentTrack;
        if (!multi) {
          const hovered = trackElFromPoint(ev.clientY);
          if (hovered) {
            const cand = state.track(hovered.dataset.trackId);
            if (cand && !cand.locked && cand.type === kind) targetTrack = cand;
          }
        }
        if (targetTrack !== currentTrack) {
          const resolved = resolveStart(targetTrack, newStart, clip.duration, idSet);
          if (resolved == null) { newStart = orig.start; targetTrack = currentTrack; }
          else newStart = resolved;
          if (targetTrack !== currentTrack) {
            currentTrack.clips = currentTrack.clips.filter((c) => c.id !== clip.id);
            targetTrack.clips.push(clip);
            targetTrack.clips.sort((a, b) => a.start - b.start);
            currentTrack = targetTrack;
            lastTargetTrack = currentTrack;
          }
        } else {
          newStart = resolveStart(currentTrack, newStart, clip.duration, idSet);
        }
        const appliedDelta = newStart - orig.start;
        clip.start = Math.max(0, newStart);
        if (multi) {
          for (const c of moving) {
            if (c.id === clip.id) continue;
            c.start = Math.max(0, origStarts.get(c.id) + appliedDelta);
          }
          for (const t of state.project.tracks) t.clips.sort((a, b) => a.start - b.start);
        } else {
          lastTargetTrack.clips.sort((a, b) => a.start - b.start);
        }
        // feedback ao vivo: o próprio clipe acompanha o mouse e o fantasma
        // mostra exatamente onde ele vai cair.
        for (const c of moving) syncClipEl(c);
        showGhost(currentTrack, clip.start, clip.duration, {
          label: `${clip.start.toFixed(2)}s · ${currentTrack.name}`,
        });
      } else if (mode === 'trim-l') {
        const prevEnd = track.clips
          .filter((c) => c.id !== clip.id && c.start < orig.start)
          .reduce((m, c) => Math.max(m, c.start + c.duration), 0);
        const maxStart = orig.start + orig.duration - MIN_DUR;
        let ns = clamp(orig.start + delta, Math.max(0, prevEnd), maxStart);
        if (state.snap !== false) {
          const thr = SNAP_PX / pps;
          let bestD = thr;
          for (const t of targets) if (Math.abs(t - ns) < bestD) { bestD = Math.abs(t - ns); ns = clamp(t, Math.max(0, prevEnd), maxStart); }
        }
        const shift = ns - orig.start;
        clip.start = ns;
        clip.duration = orig.duration - shift;
        if (clip.type !== 'text' && clip.type !== 'effect' && clip.type !== 'lut') {
          clip.in = Math.max(0, orig.in + shift * speed);
          clip.out = clip.in + clip.duration * speed;
        }
        syncClipEl(clip);
        showGhost(track, clip.start, clip.duration, { label: `in ${clip.start.toFixed(2)}s` });
      } else {
        const nextStart = track.clips
          .filter((c) => c.id !== clip.id && c.start > orig.start + 0.001)
          .reduce((m, c) => Math.min(m, c.start), Infinity);
        let maxDur = nextStart === Infinity ? 3600 : nextStart - orig.start;
        if (media && (media.kind === 'video' || media.kind === 'audio') && media.duration) {
          maxDur = Math.min(maxDur, Math.max(MIN_DUR, (media.duration - orig.in) / speed));
        }
        let nd = clamp(orig.duration + delta, MIN_DUR, maxDur);
        if (state.snap !== false) {
          const thr = SNAP_PX / pps;
          for (const t of targets) {
            const candDur = t - orig.start;
            if (candDur >= MIN_DUR && Math.abs(candDur - nd) < thr) nd = Math.min(candDur, maxDur);
          }
        }
        clip.duration = nd;
        if (clip.type !== 'text' && clip.type !== 'effect' && clip.type !== 'lut') clip.out = clip.in + clip.duration * speed;
        syncClipEl(clip);
        showGhost(track, clip.start, clip.duration, { label: `out ${(clip.start + clip.duration).toFixed(2)}s` });
      }
      state.dirty = true;
      bus.emit('clips:changed', { id: clip.id, live: true });
      if (tip) {
        const row = trackRowEl(state.clipTrack(clip.id));
        tip.style.display = 'block';
        tip.textContent = `${clip.start.toFixed(2)}s → ${(clip.start + clip.duration).toFixed(2)}s (${clip.duration.toFixed(2)}s)`;
        tip.style.left = `${HEAD_W + (clip.start + clip.duration) * pps + 10}px`;
        tip.style.top = `${26 + ((row && row.offsetTop) || 0) + 6}px`;
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      hideSnap();
      hideGhost();
      if (tip) tip.style.display = 'none';
      dragging = false;
      if (moved) {
        state.markChanged('clips:changed', { id: clip.id });
        showToast(mode === 'move' ? 'Clipe movido.' : 'Clipe aparado.', 'info', 1200);
      } else {
        state.history.pop();
        bus.emit('history', {});
      }
      render();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  }

  /* ---------- ruler + playhead ---------- */
  ruler.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const wasPlaying = state.playing;
    if (wasPlaying) ctx.player.pause();
    const seek = (ev) => ctx.player.seek(timeFromClientX(ev.clientX), { keepPlaying: false });
    seek(e);
    const onMove = (ev) => seek(ev);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      if (wasPlaying) ctx.player.play();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  });

  ruler.addEventListener('dblclick', (e) => {
    const t = timeFromClientX(e.clientX);
    state.addMarker(t, `Marcador ${(state.project.markers || []).length + 1}`);
    showToast(`Marcador em ${formatShort(t)}.`, 'success', 1800);
  });

  ruler.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const t = timeFromClientX(e.clientX);
    showContextMenu([
      { label: `Adicionar marcador em ${formatShort(t)}`, action: () => state.addMarker(t, `Marcador ${(state.project.markers || []).length + 1}`) },
      { label: 'Ir para o início', action: () => ctx.player.seek(0) },
      { label: 'Ir para o fim', action: () => ctx.player.seek(state.projectDuration()) },
    ], e.clientX, e.clientY);
  });

  playhead.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const wasPlaying = state.playing;
    if (wasPlaying) ctx.player.pause();
    const seek = (ev) => ctx.player.seek(timeFromClientX(ev.clientX), { keepPlaying: false });
    const onMove = (ev) => seek(ev);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      if (wasPlaying) ctx.player.play();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  });

  /* ---------- track header controls ---------- */
  trackList.addEventListener('click', (e) => {
    const b = e.target.closest('.tbtn');
    if (!b) return;
    const trackEl = b.closest('.track');
    const track = state.track(trackEl.dataset.trackId);
    if (!track) return;
    const act = b.dataset.act;
    if (act === 'mute') state.updateTrack(track.id, { muted: !track.muted });
    if (act === 'hide') state.updateTrack(track.id, { hidden: !track.hidden });
    if (act === 'lock') state.updateTrack(track.id, { locked: !track.locked });
  });

  trackList.addEventListener('contextmenu', (e) => {
    const trackEl = e.target.closest('.track');
    if (!trackEl) return;
    e.preventDefault();
    const track = state.track(trackEl.dataset.trackId);
    if (!track) return;
    const clipEl = e.target.closest('.clip');
    const clip = clipEl ? state.clip(clipEl.dataset.clipId) : null;
    if (clip) return clipContextMenu(clip, e);
    showContextMenu([
      { label: 'Nova faixa de vídeo', action: () => state.addTrack('video') },
      { label: 'Nova faixa de áudio', action: () => state.addTrack('audio') },
      { label: 'Nova faixa de efeitos', action: () => state.addTrack('effect') },
      { label: 'Nova faixa LUT', action: () => state.addTrack('lut') },
      { sep: true },
      { label: `${track.muted ? 'Reativar' : 'Silenciar'} faixa`, disabled: track.type !== 'audio', action: () => state.updateTrack(track.id, { muted: !track.muted }) },
      { label: `${track.hidden ? 'Mostrar' : 'Ocultar'} faixa`, disabled: track.type !== 'video', action: () => state.updateTrack(track.id, { hidden: !track.hidden }) },
      { label: `${track.locked ? 'Destravar' : 'Travar'} faixa`, action: () => state.updateTrack(track.id, { locked: !track.locked }) },
      { sep: true },
      { label: 'Remover faixa vazia', danger: true, disabled: track.clips.length > 0, action: () => state.removeTrack(track.id) },
    ], e.clientX, e.clientY);
  });

  trackList.addEventListener('dblclick', (e) => {
    const clipEl = e.target.closest('.clip');
    if (!clipEl) return;
    const clip = state.clip(clipEl.dataset.clipId);
    if (clip) {
      state.select(clip.id);
      ctx.inspector && ctx.inspector.setTab('props');
    }
  });

  // Cursor de ajuste quando o mouse passa perto da linha de volume.
  trackList.addEventListener('mousemove', (e) => {
    const el = e.target.closest && e.target.closest('.clip');
    if (!el) return;
    const clip = state.clip(el.dataset.clipId);
    if (!clip || clip.type !== 'audio') return;
    el.style.cursor = nearVolumeLine(el, clip, e) ? 'ns-resize' : '';
  });

  trackList.addEventListener('contextmenu', (e) => {
    const el = e.target.closest && e.target.closest('.clip');
    if (!el) return;
    const clip = state.clip(el.dataset.clipId);
    if (!clip || clip.type !== 'audio' || !Array.isArray(clip.volumePoints)) return;
    const local = volumeLocalAtX(el, e.clientX) * clip.duration;
    const tol = Math.max(0.02, 7 / pps);
    const hit = clip.volumePoints.find((p) => Math.abs(Number(p.t) - local) <= tol);
    if (!hit) return;
    e.preventDefault();
    e.stopPropagation();
    state.checkpoint('Remover ponto de volume');
    clip.volumePoints = clip.volumePoints.filter((p) => p !== hit);
    state.markChanged('clips:changed');
    render();
    showToast('Ponto de volume removido.', 'info', 1200);
  }, true);

  /* ---------- roda: rolar (Ctrl+roda = zoom) ---------- */
  scroll.addEventListener('wheel', (e) => {
    const overTimeline = e.target.closest && e.target.closest('#timelineScroll, #timelineArea');
    if (!overTimeline) return;
    if (e.ctrlKey || e.metaKey) {
      // Ctrl+roda = zoom em torno do cursor (aproxima/afasta a timeline).
      e.preventDefault();
      const r = scroll.getBoundingClientRect();
      const cursorX = e.clientX - r.left + scroll.scrollLeft;
      const timeAt = Math.max(0, (cursorX - HEAD_W) / pps);
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      const next = clamp(pps * factor, 12, 420);
      if (Math.abs(next - pps) < 0.01) return;
      state.zoom = next;
      pps = next;
      render();
      scroll.scrollLeft = Math.max(0, HEAD_W + timeAt * pps - (e.clientX - r.left));
      api.settings.set('ui.timelineZoom', pps).catch(() => {});
      return;
    }
    if (e.shiftKey) {
      e.preventDefault();
      scroll.scrollLeft += e.deltaY || e.deltaX;
      return;
    }
    // Roda = rolar as faixas para cima/baixo (o que o usuário espera agora).
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!delta) return;
    e.preventDefault();
    scroll.scrollTop += delta;
  }, { passive: false });

  function clipContextMenu(clip, e) {
    const clipStart = clip.start;
    showContextMenu([
      { label: 'Dividir no playhead', key: 'S', action: () => state.splitClip(clip.id, state.playhead) },
      { label: 'Duplicar', key: 'Ctrl+D', action: () => ctx.duplicateSelection && ctx.duplicateSelection() },
      { label: 'Copiar', key: 'Ctrl+C', action: () => ctx.copySelection && ctx.copySelection() },
      { label: 'Colar no playhead', key: 'Ctrl+V', disabled: !state.clipboard, action: () => ctx.pasteClipboard && ctx.pasteClipboard() },
      { sep: true },
      { label: clip.enabled === false ? 'Ativar clipe' : 'Desativar clipe', action: () => { state.checkpoint('Ativar clipe'); clip.enabled = clip.enabled === false; state.markChanged('clips:changed'); } },
      { label: 'Adicionar marcador aqui', action: () => state.addMarker(clipStart, clipName(clip)) },
      { sep: true },
      { label: 'Propriedades', action: () => { state.select(clip.id); ctx.inspector && ctx.inspector.setTab('props'); } },
      { sep: true },
      { label: 'Excluir', key: 'Del', danger: true, action: () => state.removeClips([clip.id]) },
    ], e.clientX, e.clientY);
  }

  /* ---------- drag & drop ---------- */
  function hasPayload(e) {
    // Em algumas versões do Electron os tipos customizados ficam vazios
    // durante o dragover; o payload guardado no estado resolve isso.
    if (state.dragPayload) return true;
    const t = e.dataTransfer && e.dataTransfer.types;
    if (!t) return false;
    return [...t].some((x) => x.startsWith('application/x-vcut-') || x === 'Files');
  }

  function timelineDropTime(e, lane) {
    if (lane) return laneTime(e.clientX, lane);
    const r = ruler.getBoundingClientRect();
    return Math.max(0, (e.clientX - r.left) / pps);
  }

  function updateDropVisual(e) {
    const hovered = trackElFromPoint(e.clientY);
    const lane = e.target.closest && e.target.closest('.lane');
    for (const el of $$('.track.dragover', trackList)) el.classList.remove('dragover');
    const row = (lane && lane.closest('.track')) || hovered;
    if (row) row.classList.add('dragover');
    const info = payloadInfo(state.dragPayload);
    const time = timelineDropTime(e, lane);
    if (state.dragPayload && state.dragPayload.kind === 'effect' && state.dragPayload.category === 'transition') {
      const track = row ? state.track(row.dataset.trackId) : null;
      const cut = nearestConnectedCut(track, time, Math.max(0.08, Math.min(0.5, 14 / pps)));
      if (cut) {
        const mod = registry.get(state.dragPayload.effectId);
        const duration = Math.max(0.08, Number(mod && mod.defaultDuration) || 1.2);
        showGhost(track, Math.max(0, cut.cut - duration / 2), duration, {
          drop: true,
          label: `SOLTE NA JUNÇÃO · ${duration.toFixed(2)}s`,
        });
        if (dropLine) dropLine.style.left = `${HEAD_W + cut.cut * pps}px`;
      } else {
        hideGhost();
      }
      return { track, time, row, join: cut };
    }
    const track = info ? pickDropTrack(row, info.kind) : null;
    if (dropLine) {
      dropLine.style.display = 'block';
      dropLine.style.left = `${HEAD_W + time * pps}px`;
    }
    if (info && track) {
      const start = nextFreeStart(track, time, info.duration);
      const extra = info.count ? ` · ${info.count} mídias` : '';
      showGhost(track, start, info.duration, { drop: true, label: `solta em ${start.toFixed(2)}s${extra} · ${track.name}` });
    } else {
      hideGhost();
    }
    return { track, time, row, join: null };
  }

  // Aceita o arraste em toda a área da timeline (não só em cima de uma faixa).
  scroll.addEventListener('dragenter', (e) => { if (hasPayload(e)) e.preventDefault(); });

  scroll.addEventListener('dragover', (e) => {
    if (!hasPayload(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    updateDropVisual(e);
  });

  scroll.addEventListener('dragleave', (e) => {
    if (e.relatedTarget && scroll.contains(e.relatedTarget)) return;
    for (const el of $$('.track.dragover', trackList)) el.classList.remove('dragover');
    if (dropLine) dropLine.style.display = 'none';
    hideGhost();
  });

  scroll.addEventListener('drop', async (e) => {
    if (!hasPayload(e)) return;
    e.preventDefault();
    for (const el of $$('.track.dragover', trackList)) el.classList.remove('dragover');
    if (dropLine) dropLine.style.display = 'none';
    hideGhost();
    const lane = e.target.closest && e.target.closest('.lane');
    const hovered = trackElFromPoint(e.clientY);
    const rowEl = (lane && lane.closest('.track')) || hovered;
    const hoveredTrack = rowEl ? state.track(rowEl.dataset.trackId) : null;
    const time = timelineDropTime(e, lane);
    const dt = e.dataTransfer;

    if (dt && dt.files && dt.files.length) {
      const paths = [...dt.files].map((f) => api.pathForFile(f)).filter(Boolean);
      if (paths.length) {
        try {
          const items = await api.media.importPaths(paths);
          for (const item of items || []) state.upsertMedia(item);
          if (items && items.length) {
            const first = items[0];
            addMediaClip(ctx, state.media(first.id), time, hoveredTrack ? hoveredTrack.id : null, { useRange: false });
            showToast(`${items.length} arquivo(s) importado(s).`, 'success');
          }
        } catch (err) { showToast('Falha ao importar: ' + err.message, 'error', 6000); }
      }
      return;
    }

    const payload = dragPayloadFromEvent(e);
    state.dragPayload = null;
    if (!payload) { showToast('Não foi possível identificar o item arrastado.', 'warn', 2400); return; }
    try {
      if (payload.kind === 'media-batch') {
        const items = (payload.items || []).filter((it) => state.media(it.mediaId));
        if (!items.length) { showToast('Nenhuma mídia válida no arraste.', 'warn'); return; }
        // Coloca em sequência no tempo do drop. Cada mídia escolhe a faixa
        // compatível (vídeo/imagem na faixa de vídeo, áudio na de áudio).
        let at = time;
        let placed = 0;
        for (const it of items) {
          const media = state.media(it.mediaId);
          const wantAudio = media.kind === 'audio';
          const preferred = hoveredTrack && hoveredTrack.type === (wantAudio ? 'audio' : 'video')
            ? hoveredTrack.id : null;
          const clip = addMediaClip(ctx, media, at, preferred, { useRange: it.useRange !== false });
          if (!clip) continue;
          placed++;
          at = clip.start + clip.duration;
        }
        if (placed) showToast(`${placed} mídia(s) adicionada(s) em sequência.`, 'success');
        return;
      }
      if (payload.kind === 'media') {
        const media = state.media(payload.mediaId);
        if (!media) { showToast('Mídia não encontrada na biblioteca.', 'error'); return; }
        const wantAudio = media.kind === 'audio';
        const trackId = hoveredTrack && hoveredTrack.type === (wantAudio ? 'audio' : 'video') ? hoveredTrack.id : null;
        addMediaClip(ctx, media, time, trackId, { useRange: payload.useRange !== false });
        return;
      }
      if (payload.kind === 'effect') {
        const mod = registry.get(payload.effectId);
        if (!mod) return;
        if (mod.category === 'transition') {
          const track = hoveredTrack && hoveredTrack.type === 'video' ? hoveredTrack : null;
          const cut = nearestConnectedCut(track, time, Math.max(0.08, Math.min(0.5, 14 / pps)));
          if (!cut) {
            showToast('Solte a transição exatamente sobre a junção de dois vídeos conectados na mesma faixa.', 'warn');
            return;
          }
          addTransitionAtJoin(ctx, mod.id, track.id, cut.outgoing.id, cut.incoming.id);
          return;
        }
        if (mod.category === 'text') { addTextClip(ctx, mod.id, time, {}); return; }
        if (mod.category === 'audio') {
          const trackId = hoveredTrack && hoveredTrack.type === 'effect' ? hoveredTrack.id : null;
          addAudioEffectClip(ctx, mod.id, time, trackId, { duration: Number(payload.duration) || 5 });
          return;
        }
        const kind = mod.category === 'lut' ? 'lut' : 'effect';
        const trackId = hoveredTrack && hoveredTrack.type === kind ? hoveredTrack.id : null;
        addEffectClip(ctx, mod.id, time, trackId);
        return;
      }
      if (payload.kind === 'text') {
        addTextClip(ctx, payload.templateId, time, { trackId: hoveredTrack && hoveredTrack.type === 'video' ? hoveredTrack.id : null });
        return;
      }
      showToast('Item solto inválido.', 'error');
    } catch (err) {
      showToast('Item solto inválido: ' + err.message, 'error');
    }
  });

  /* ---------- toolbar ---------- */
  function applyToolUi() {
    $('#btnSelect').classList.toggle('active', state.tool === 'select');
    $('#btnRazor').classList.toggle('active', state.tool === 'razor');
    const razor = state.tool === 'razor';
    $('#timelineScroll').style.cursor = razor ? 'crosshair' : '';
  }

  $('#btnSelect').addEventListener('click', () => { state.tool = 'select'; applyToolUi(); });
  $('#btnRazor').addEventListener('click', () => { state.tool = state.tool === 'razor' ? 'select' : 'razor'; applyToolUi(); });
  $('#btnAddVideoTrack').addEventListener('click', () => state.addTrack('video'));
  $('#btnAddAudioTrack').addEventListener('click', () => state.addTrack('audio'));
  $('#btnAddEffectTrack').addEventListener('click', () => state.addTrack('effect'));
  $('#btnAddLutTrack').addEventListener('click', () => state.addTrack('lut'));
  $('#btnSplit').addEventListener('click', () => splitAtPlayhead());
  $('#btnMarker').addEventListener('click', () => {
    state.addMarker(state.playhead, `Marcador ${(state.project.markers || []).length + 1}`);
    bus.emit('toast', { message: 'Marcador adicionado.', kind: 'success' });
  });
  $('#btnDelete').addEventListener('click', () => {
    if (!state.selection.size) { showToast('Nenhum clipe selecionado.', 'warn'); return; }
    state.removeClips([...state.selection]);
  });
  $('#btnFit').addEventListener('click', fitZoom);
  zoomRange.addEventListener('input', () => {
    state.zoom = Number(zoomRange.value);
    schedule();
    api.settings.set('ui.timelineZoom', state.zoom).catch(() => {});
  });
  snapToggle.addEventListener('change', () => {
    state.snap = snapToggle.checked;
    api.settings.set('ui.snap', state.snap).catch(() => {});
  });

  function splitAtPlayhead() {
    const ids = state.selection.size ? [...state.selection] : state.clips()
      .filter((c) => state.playhead > c.start && state.playhead < c.start + c.duration)
      .map((c) => c.id);
    let n = 0;
    for (const id of ids) if (state.splitClip(id, state.playhead)) n++;
    showToast(n ? `${n} clipe(s) dividido(s).` : 'Nada para dividir no playhead.', n ? 'success' : 'info', 1800);
  }

  function fitZoom() {
    const view = Math.max(240, scroll.clientWidth - HEAD_W - 30);
    pps = clamp(view / Math.max(1.2, state.projectDuration() + 1), 12, 420);
    state.zoom = pps;
    render();
  }

  /* ---------- global events ---------- */
  bus.on('state', () => {
    for (const el of $$('.clip', trackList)) el.classList.toggle('selected', state.selection.has(el.dataset.clipId));
    updatePlayhead();
  });
  bus.on('selection', () => {
    for (const el of $$('.clip', trackList)) el.classList.toggle('selected', state.selection.has(el.dataset.clipId));
    for (const el of $$('.transition-marker', trackList)) el.classList.toggle('selected', el.dataset.transitionId === state.activeTransitionId);
  });
  bus.on('clips:changed', schedule);
  bus.on('transitions:invalidated', () => {
    showToast('A transição foi removida porque os clipes deixaram de se encontrar no mesmo corte.', 'info');
  });
  bus.on('tracks:changed', schedule);
  bus.on('project:changed', schedule);
  bus.on('markers:changed', schedule);
  bus.on('time', () => { if (!dragging) updatePlayhead(); });
  bus.on('playback', () => {});
  new ResizeObserver(() => schedule()).observe(scroll);

  render();
  fitZoom();

  ctx.timeline = { render, schedule, fitZoom, splitAtPlayhead, get pps() { return pps; } };
}
