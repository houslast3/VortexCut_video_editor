import { clamp } from '../core/util.js';

const MIN_SPAN = 0.04;

function fmt(t) {
  const v = Math.max(0, Number(t) || 0);
  const m = Math.floor(v / 60);
  const s = v % 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/**
 * Barra de scrub com marcadores de início (I) e fim (O) arrastáveis.
 * Usada no monitor de origem e na prévia ao passar o mouse da biblioteca,
 * para que o corte possa ser feito em vídeo, áudio e GIF.
 */
export function createRangeBar(mount, opts = {}) {
  if (!mount) return null;
  mount.classList.add('rbar');
  mount.innerHTML = `
    <div class="rbar-track" tabindex="0" role="slider" aria-label="Faixa de corte">
      <div class="rbar-range"></div>
      <div class="rbar-play"></div>
      <div class="rbar-handle in" data-h="in" title="Início (I) — arraste"><b>I</b></div>
      <div class="rbar-handle out" data-h="out" title="Fim (O) — arraste"><b>O</b></div>
    </div>
    <div class="rbar-labels">
      <span class="rbar-in">0:00.0</span>
      <span class="rbar-span"></span>
      <span class="rbar-out">0:00.0</span>
    </div>`;

  const track = mount.querySelector('.rbar-track');
  const rangeEl = mount.querySelector('.rbar-range');
  const playEl = mount.querySelector('.rbar-play');
  const inEl = mount.querySelector('.rbar-handle.in');
  const outEl = mount.querySelector('.rbar-handle.out');
  const lblIn = mount.querySelector('.rbar-in');
  const lblOut = mount.querySelector('.rbar-out');
  const lblSpan = mount.querySelector('.rbar-span');

  let duration = Math.max(0.1, Number(opts.duration) || 10);
  let inT = Math.max(0, Number(opts.in) || 0);
  let outT = opts.out == null ? duration : Number(opts.out);
  let time = Math.max(0, Number(opts.time) || 0);
  let readOnly = false;
  let dragging = null;

  function apply() {
    const d = Math.max(0.1, duration);
    outT = clamp(outT, inT + MIN_SPAN, d);
    inT = clamp(inT, 0, d - MIN_SPAN);
    const pi = clamp((inT / d) * 100, 0, 100);
    const po = clamp((outT / d) * 100, 0, 100);
    rangeEl.style.left = pi + '%';
    rangeEl.style.width = Math.max(0, po - pi) + '%';
    inEl.style.left = pi + '%';
    outEl.style.left = po + '%';
    playEl.style.left = clamp((time / d) * 100, 0, 100) + '%';
    lblIn.textContent = fmt(inT);
    lblOut.textContent = fmt(outT);
    lblSpan.textContent = `${(outT - inT).toFixed(2)}s`;
    track.setAttribute('aria-valuetext', `${fmt(inT)} → ${fmt(outT)}`);
  }

  function timeFromEvent(e) {
    const r = track.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 0, Math.max(1, r.width));
    return (x / Math.max(1, r.width)) * duration;
  }

  function emitRange(live) {
    apply();
    if (typeof opts.onRangeChange === 'function') opts.onRangeChange(inT, outT, live);
  }

  function seekTo(t, live = false) {
    time = clamp(t, 0, duration);
    apply();
    if (typeof opts.onSeek === 'function') opts.onSeek(time, live);
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    const handle = e.target.closest('.rbar-handle');
    const mode = handle ? handle.dataset.h : 'seek';
    if (mode !== 'seek' && readOnly) return;
    e.preventDefault();
    dragging = mode;
    try { track.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    const t = timeFromEvent(e);
    if (mode === 'in') { inT = Math.max(0, Math.min(t, outT - MIN_SPAN)); emitRange(true); }
    else if (mode === 'out') { outT = Math.min(duration, Math.max(t, inT + MIN_SPAN)); emitRange(true); }
    else seekTo(t, true);
  }

  function onPointerMove(e) {
    if (!dragging) return;
    const t = timeFromEvent(e);
    if (dragging === 'in') { inT = Math.max(0, Math.min(t, outT - MIN_SPAN)); emitRange(true); }
    else if (dragging === 'out') { outT = Math.min(duration, Math.max(t, inT + MIN_SPAN)); emitRange(true); }
    else seekTo(t, true);
  }

  function onPointerUp() {
    if (!dragging) return;
    const was = dragging;
    dragging = null;
    if (was !== 'seek') emitRange(false);
  }

  track.addEventListener('pointerdown', onPointerDown);
  track.addEventListener('pointermove', onPointerMove);
  track.addEventListener('pointerup', onPointerUp);
  track.addEventListener('pointercancel', onPointerUp);
  track.addEventListener('lostpointercapture', onPointerUp);
  track.addEventListener('dblclick', (e) => {
    if (readOnly) return;
    const t = timeFromEvent(e);
    if (t <= (inT + outT) / 2) inT = Math.max(0, Math.min(t, outT - MIN_SPAN));
    else outT = Math.min(duration, Math.max(t, inT + MIN_SPAN));
    emitRange(false);
  });

  apply();

  return {
    el: mount,
    get duration() { return duration; },
    get range() { return { in: inT, out: outT, duration: Math.max(0.04, outT - inT) }; },
    setReadOnly(v) {
      readOnly = !!v;
      mount.classList.toggle('readonly', readOnly);
    },
    setDuration(d) {
      duration = Math.max(0.1, Number(d) || 0.1);
      if (outT > duration) outT = duration;
      apply();
    },
    setRange(i, o) {
      inT = Math.max(0, Number(i) || 0);
      outT = o == null ? duration : Math.max(inT + MIN_SPAN, Number(o) || 0);
      apply();
    },
    setTime(t) {
      time = clamp(Number(t) || 0, 0, Math.max(0.1, duration));
      apply();
    },
    set({ duration: d, in: i, out: o, time: t } = {}) {
      if (d != null) duration = Math.max(0.1, Number(d) || 0.1);
      if (i != null) inT = Math.max(0, Number(i) || 0);
      if (o != null) outT = Number(o);
      if (t != null) time = clamp(Number(t) || 0, 0, Math.max(0.1, duration));
      apply();
    },
    destroy() { mount.innerHTML = ''; mount.classList.remove('rbar'); },
  };
}
