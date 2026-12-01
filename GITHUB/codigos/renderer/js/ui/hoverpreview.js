import { escapeHtml, formatShort } from '../core/util.js';
import { createRangeBar } from './rangebar.js';

let box = null;
let mediaEl = null;
let bar = null;
let timer = null;
let closeTimer = null;
let activeItem = null;
let anchor = null;

function ensureBox() {
  if (box) return box;
  box = document.createElement('div');
  box.className = 'hover-preview';
  box.innerHTML = `
    <div class="hp-media"></div>
    <div class="hp-head"><span class="hp-title"></span><span class="hp-time">0:00</span></div>
    <div class="hp-controls">
      <button class="btn small hp-play" title="Reproduzir/Pausar">▶</button>
      <div class="hp-range"></div>
      <button class="btn small hp-mute" title="Som">🔇</button>
    </div>
    <div class="hp-actions">
      <button class="btn small primary hp-add" title="Adicionar o intervalo marcado na timeline">＋ Intervalo na timeline</button>
    </div>`;
  document.body.appendChild(box);
  box.addEventListener('mouseenter', () => { clearTimeout(closeTimer); });
  box.addEventListener('mouseleave', scheduleClose);
  return box;
}

function scheduleClose() {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(closePreview, 260);
}

function clearTimer() { clearTimeout(timer); timer = null; }

export function closePreview() {
  clearTimer();
  clearTimeout(closeTimer);
  if (bar) { try { bar.destroy(); } catch (e) { /* noop */ } bar = null; }
  if (mediaEl) {
    try { mediaEl.pause(); } catch (e) { /* noop */ }
    try { mediaEl.removeAttribute('src'); mediaEl.load(); } catch (e) { /* noop */ }
    mediaEl = null;
  }
  if (box) {
    box.classList.remove('show');
    const media = box.querySelector('.hp-media');
    if (media) media.innerHTML = '';
  }
  activeItem = null;
  anchor = null;
}

function positionBox() {
  if (!box || !anchor) return;
  const r = anchor.getBoundingClientRect();
  const br = box.getBoundingClientRect();
  let left = r.right + 12;
  if (left + br.width > window.innerWidth - 10) left = r.left - br.width - 12;
  if (left < 10) left = Math.max(10, (window.innerWidth - br.width) / 2);
  let top = r.top;
  if (top + br.height > window.innerHeight - 10) top = window.innerHeight - br.height - 10;
  box.style.left = Math.max(10, left) + 'px';
  box.style.top = Math.max(10, top) + 'px';
}

function makeMedia(item) {
  const wrap = box.querySelector('.hp-media');
  wrap.innerHTML = '';
  if (item.type === 'audio') {
    const art = document.createElement('div');
    art.style.cssText = 'height:120px;display:flex;align-items:center;justify-content:center;font-size:34px;background:radial-gradient(circle at 35% 40%,rgba(34,211,238,.28),transparent 62%),#0a121a';
    art.textContent = '🎵';
    wrap.appendChild(art);
    const audio = document.createElement('audio');
    audio.src = item.preview || item.url;
    audio.preload = 'auto';
    audio.volume = 0.8;
    wrap.appendChild(audio);
    mediaEl = audio;
  } else if (item.type === 'image' || item.type === 'gif') {
    if (item.preview && /\.(mp4|webm)(\?|$)/i.test(item.preview)) {
      const video = document.createElement('video');
      video.src = item.preview;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'auto';
      wrap.appendChild(video);
      mediaEl = video;
    } else {
      const img = document.createElement('img');
      img.src = item.preview || item.thumb || '';
      img.alt = '';
      wrap.appendChild(img);
      mediaEl = null;
    }
  } else {
    const video = document.createElement('video');
    video.src = item.preview || item.url || '';
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    wrap.appendChild(video);
    mediaEl = video;
  }
}

export function showPreview(item, el) {
  if (!item || (!item.preview && !item.url && !item.thumb)) return;
  const b = ensureBox();
  activeItem = item;
  anchor = el;
  b.querySelector('.hp-title').textContent = item.title || item.name || 'Prévia';
  // Libera o elemento anterior antes de trocar de prévia (memória/vídeo).
  if (mediaEl) {
    try { mediaEl.pause(); } catch (e) { /* noop */ }
    try { mediaEl.removeAttribute('src'); mediaEl.load(); } catch (e) { /* noop */ }
    mediaEl = null;
  }
  makeMedia(item);
  // Imagem/GIF animado não tem elemento de mídia controlável, mas ainda pode
  // receber marcação de início/fim (duração do clipe).
  const canRange = typeof item.onRangeChange === 'function';
  const hasControls = !!mediaEl || canRange;
  b.querySelector('.hp-controls').style.display = hasControls ? 'flex' : 'none';
  const play = b.querySelector('.hp-play');
  const mute = b.querySelector('.hp-mute');
  play.style.display = mediaEl ? '' : 'none';
  mute.style.display = mediaEl ? '' : 'none';
  const timeEl = b.querySelector('.hp-time');
  const addBtn = b.querySelector('.hp-add');
  addBtn.style.display = item.onAddRange ? '' : 'none';
  addBtn.onclick = () => {
    if (typeof item.onAddRange !== 'function') return;
    item.onAddRange();
    closePreview();
  };
  play.textContent = '▶';
  mute.textContent = mediaEl && !mediaEl.muted ? '🔊' : '🔇';

  const total = Math.max(0.1, Number(item.duration) || 5);
  const marked = item.range || null;
  if (bar) { try { bar.destroy(); } catch (e) { /* noop */ } }
  bar = createRangeBar(b.querySelector('.hp-range'), {
    duration: total,
    in: marked ? marked.in : 0,
    out: marked ? marked.out : total,
    onSeek: (t) => {
      if (!mediaEl || !mediaEl.duration) return;
      try { mediaEl.currentTime = t; } catch (e) { /* noop */ }
    },
    onRangeChange: (a, o) => {
      if (typeof item.onRangeChange === 'function') item.onRangeChange(a, o);
    },
  });
  if (bar) bar.setReadOnly(typeof item.onRangeChange !== 'function');

  const updateTime = () => {
    if (!mediaEl) return;
    const dur = Math.max(0.1, Number(mediaEl.duration) || Number(item.duration) || 0.1);
    const cur = Number(mediaEl.currentTime) || 0;
    timeEl.textContent = `${formatShort(cur)} / ${formatShort(dur)}`;
    if (bar) bar.setTime(cur);
  };
  const onMeta = () => {
    if (!mediaEl) return;
    if (bar) {
      const realDur = Math.max(0.1, Number(mediaEl.duration) || total);
      bar.setDuration(realDur);
      const range = item.range;
      if (range && range.out > realDur) bar.setRange(Math.min(range.in, realDur - 0.05), realDur);
    }
    updateTime();
    try {
      mediaEl.currentTime = Math.min(Number(item.previewStart) || 0, Math.max(0, (mediaEl.duration || 0) - 0.05));
      mediaEl.play().then(() => { play.textContent = '⏸'; }).catch(() => { play.textContent = '▶'; });
    } catch (e) { /* noop */ }
  };
  if (mediaEl) {
    mediaEl.addEventListener('loadedmetadata', onMeta, { once: true });
    mediaEl.addEventListener('timeupdate', updateTime);
    mediaEl.addEventListener('play', () => { play.textContent = '⏸'; });
    mediaEl.addEventListener('pause', () => { play.textContent = '▶'; });
    mediaEl.addEventListener('error', () => { timeEl.textContent = 'prévia indisponível'; });
    try { mediaEl.load(); } catch (e) { /* noop */ }
  } else {
    timeEl.textContent = '';
  }
  play.onclick = () => {
    if (!mediaEl) return;
    if (mediaEl.paused) mediaEl.play().catch(() => {}); else mediaEl.pause();
  };
  mute.onclick = () => {
    if (!mediaEl) return;
    mediaEl.muted = !mediaEl.muted;
    mute.textContent = mediaEl.muted ? '🔇' : '🔊';
  };
  b.classList.add('show');
  positionBox();
  requestAnimationFrame(positionBox);
}

export function attachHoverPreview(el, getItem) {
  if (!el || el.dataset.hoverBound) return;
  el.dataset.hoverBound = '1';
  el.addEventListener('mouseenter', () => {
    clearTimer();
    clearTimeout(closeTimer);
    timer = setTimeout(() => {
      const item = typeof getItem === 'function' ? getItem() : getItem;
      showPreview(item, el);
    }, 1000);
  });
  el.addEventListener('mouseleave', () => {
    clearTimer();
    if (activeItem) scheduleClose();
  });
  el.addEventListener('mousedown', () => closePreview());
}

export function initHoverPreview() {
  window.addEventListener('scroll', () => closePreview(), true);
  window.addEventListener('blur', () => closePreview());
}
