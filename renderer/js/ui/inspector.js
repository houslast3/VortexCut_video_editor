import { bus } from '../core/bus.js';
import { $, $$, escapeHtml, formatShort, clamp } from '../core/util.js';
import { showToast } from './toast.js';
import { confirmModal, openModal } from './modal.js';
import { createRangeBar } from './rangebar.js';
import { addEffectRef, addEffectClip, addTextClip, findTrack, nextFreeStart } from './actions.js';
import { AUDIO_MOD_SOURCES } from '../engine/effects.js';
import { keyframeAt, toggleKeyframe, hasKeyframes, clearKeyframes, setKeyframe, keyframeValue } from '../engine/keyframes.js';
import { CONDITION_TYPES, defaultCondition } from '../engine/conditions.js';
import { transitionPair } from '../engine/transitions.js';

const BLENDS = [
  ['normal', 'Normal'], ['multiply', 'Multiplicar'], ['screen', 'Tela'], ['add', 'Adicionar'],
  ['overlay', 'Sobrepor'], ['softlight', 'Luz suave'], ['hardlight', 'Luz forte'],
  ['difference', 'Diferença'], ['darken', 'Escurecer'], ['lighten', 'Clarear'],
  ['colorburn', 'Subexpor cor'], ['colordodge', 'Superexpor cor'], ['exclusion', 'Exclusão'],
  ['hue', 'Matiz'], ['saturation', 'Saturação'], ['color', 'Cor'], ['luminosity', 'Luminosidade'],
];

const RESOLUTIONS = [
  [1920, 1080, '1920×1080 (16:9)'], [1080, 1920, '1080×1920 (9:16)'],
  [1280, 720, '1280×720 (16:9)'], [1080, 1080, '1080×1080 (1:1)'],
  [3840, 2160, '3840×2160 (4K)'],
];

const TRACK_COLORS = ['#22d3ee', '#f472b6', '#facc15', '#4ade80', '#a78bfa', '#fb923c'];

function fmt(v, d = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n * 10 ** d) / 10 ** d);
}

export function initInspector(ctx) {
  const { state, registry, api } = ctx;
  const root = $('#inspector');
  let tab = 'props';
  const openFx = new Set();
  let renderTimer = null;

  function scheduleRender(delay = 80) {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, delay);
  }

  for (const b of $$('#rightTabs .tab')) {
    b.addEventListener('click', () => {
      tab = b.dataset.tab;
      for (const x of $$('#rightTabs .tab')) x.classList.toggle('active', x === b);
      render();
    });
  }

  function mkSection(title, actionsHtml = '') {
    const sec = document.createElement('div');
    sec.className = 'insp-section';
    sec.innerHTML = `<div class="sec-head"><span>${escapeHtml(title)}</span><span>${actionsHtml}</span></div><div class="sec-body"></div>`;
    return { sec, body: sec.querySelector('.sec-body') };
  }

  function fieldRow(label, controlEl) {
    const row = document.createElement('div');
    row.className = 'field-row';
    const l = document.createElement('label');
    l.textContent = label;
    row.appendChild(l);
    row.appendChild(controlEl);
    return row;
  }

  function numberInput(value, { min, max, step = 0.01, width = '84px', onChange, onBegin } = {}) {
    const input = document.createElement('input');
    input.className = 'input';
    input.type = 'number';
    if (min != null) input.min = String(min);
    if (max != null) input.max = String(max);
    input.step = String(step);
    input.value = fmt(value, 4);
    input.style.width = width;
    input.addEventListener('focus', () => onBegin && onBegin());
    input.addEventListener('input', () => {
      let v = Number(input.value);
      if (!Number.isFinite(v)) return;
      if (min != null) v = Math.max(min, v);
      if (max != null) v = Math.min(max, v);
      onChange && onChange(v);
    });
    return input;
  }

  function rangeParam(label, value, p, onChange, onBegin, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'param';
    const head = document.createElement('div');
    head.className = 'p-head';
    const lab = document.createElement('span');
    lab.className = 'p-label';
    lab.textContent = label;
    const val = document.createElement('span');
    val.className = 'p-val';
    val.textContent = fmt(value, 3) + (opts.suffix || '');
    head.appendChild(lab);
    const right = document.createElement('span');
    right.style.cssText = 'display:flex;align-items:center;gap:5px';
    if (opts.modButton) right.appendChild(opts.modButton);
    right.appendChild(val);
    head.appendChild(right);
    wrap.appendChild(head);
    const line = document.createElement('div');
    line.className = 'p-line';
    const range = document.createElement('input');
    range.type = 'range';
    range.min = String(p.min != null ? p.min : 0);
    range.max = String(p.max != null ? p.max : 1);
    range.step = String(p.step != null ? p.step : 0.01);
    range.value = String(value);
    range.addEventListener('pointerdown', () => onBegin && onBegin());
    range.addEventListener('input', () => {
      const v = Number(range.value);
      val.textContent = fmt(v, 3) + (opts.suffix || '');
      num.value = fmt(v, 4);
      onChange && onChange(v);
    });
    const num = document.createElement('input');
    num.className = 'input compact';
    num.type = 'number';
    num.style.width = '68px';
    num.min = range.min;
    num.max = range.max;
    num.step = range.step;
    num.value = fmt(value, 4);
    num.addEventListener('focus', () => onBegin && onBegin());
    num.addEventListener('input', () => {
      let v = Number(num.value);
      if (!Number.isFinite(v)) return;
      if (p.min != null) v = Math.max(p.min, v);
      if (p.max != null) v = Math.min(p.max, v);
      range.value = String(v);
      val.textContent = fmt(v, 3) + (opts.suffix || '');
      onChange && onChange(v);
    });
    line.appendChild(range);
    line.appendChild(num);
    wrap.appendChild(line);
    return wrap;
  }

  function paramControl(p, value, onChange, onBegin, modOpts = null) {
    const type = p.type || (p.options ? 'select' : p.min != null || p.max != null ? 'number' : 'text');
    if (type === 'bool') {
      const label = document.createElement('label');
      label.className = 'toggle';
      label.style.marginBottom = '7px';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!value;
      cb.addEventListener('change', () => { onBegin && onBegin(); onChange(cb.checked); });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(' ' + p.label));
      return label;
    }
    if (type === 'color') {
      const row = document.createElement('div');
      row.className = 'field-row';
      const l = document.createElement('label');
      l.textContent = p.label;
      const wrap = document.createElement('span');
      wrap.style.cssText = 'display:flex;gap:5px;align-items:center';
      const c = document.createElement('input');
      c.type = 'color';
      c.value = value || '#ffffff';
      const t = document.createElement('input');
      t.className = 'input compact';
      t.style.width = '80px';
      t.value = value || '#ffffff';
      c.addEventListener('input', () => { t.value = c.value; onBegin && onBegin(); onChange(c.value); });
      t.addEventListener('change', () => { if (/^#[0-9a-f]{6}$/i.test(t.value)) { c.value = t.value; onBegin && onBegin(); onChange(t.value); } });
      wrap.appendChild(c); wrap.appendChild(t);
      row.appendChild(l); row.appendChild(wrap);
      return row;
    }
    if (type === 'select') {
      const row = document.createElement('div');
      row.className = 'field-row';
      const l = document.createElement('label');
      l.textContent = p.label;
      const s = document.createElement('select');
      s.className = 'input';
      for (const opt of p.options || []) {
        const o = document.createElement('option');
        o.value = typeof opt === 'object' ? opt.value : opt;
        o.textContent = typeof opt === 'object' ? opt.label : opt;
        s.appendChild(o);
      }
      s.value = value;
      s.addEventListener('change', () => { onBegin && onBegin(); onChange(s.value); });
      row.appendChild(l); row.appendChild(s);
      return row;
    }
    if (type === 'text') {
      const row = document.createElement('div');
      row.className = 'field';
      const l = document.createElement('span');
      l.textContent = p.label;
      const t = document.createElement('input');
      t.className = 'input';
      t.value = value == null ? '' : String(value);
      t.addEventListener('focus', () => onBegin && onBegin());
      t.addEventListener('input', () => onChange(t.value));
      row.appendChild(l); row.appendChild(t);
      return row;
    }
    const numeric = Number(value);
    const v = Number.isFinite(numeric) ? numeric : (p.default || 0);
    let modButton = null;
    if (modOpts) {
      modButton = document.createElement('button');
      modButton.className = 'mod-btn' + (modOpts.enabled ? ' on' : '');
      modButton.title = 'Modular pelo áudio';
      modButton.textContent = '♪';
      modButton.addEventListener('click', (e) => { e.preventDefault(); modOpts.toggle(); });
    }
    const ctrl = rangeParam(p.label || p.key, v, p, onChange, onBegin, { modButton, suffix: p.suffix || '' });
    if (modOpts && modOpts.enabled) {
      const panel = document.createElement('div');
      panel.className = 'mod-panel';
      const sel = document.createElement('select');
      sel.className = 'input compact';
      for (const s of AUDIO_MOD_SOURCES) {
        const o = document.createElement('option');
        o.value = s.value; o.textContent = s.label;
        sel.appendChild(o);
      }
      sel.value = modOpts.source;
      const amt = document.createElement('input');
      amt.type = 'range'; amt.min = '0'; amt.max = '1'; amt.step = '0.01'; amt.value = String(modOpts.amount);
      amt.title = 'Quantidade';
      sel.addEventListener('change', () => { modOpts.setSource(sel.value); });
      amt.addEventListener('input', () => { modOpts.setAmount(Number(amt.value)); });
      panel.appendChild(sel); panel.appendChild(amt);
      ctrl.appendChild(panel);
    }
    return ctrl;
  }

  function markLive() {
    state.markChanged('clips:changed');
  }

  function begin(label) {
    state.checkpoint(label);
  }

  /** Botões de keyframe (◆ adiciona/remove no playhead, × limpa o parâmetro). */
  function kfButtons(clip, path, getValue) {
    const wrap = document.createElement('span');
    wrap.className = 'kf-btns';
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'kf-btn';
    dot.textContent = '◆';
    const on = !!keyframeAt(clip, path, state.playhead);
    dot.classList.toggle('on', on);
    dot.title = on ? 'Remover keyframe no playhead' : 'Criar keyframe no playhead';
    dot.addEventListener('click', (e) => {
      e.preventDefault();
      state.checkpoint('Keyframe');
      toggleKeyframe(clip, path, state.playhead, getValue());
      state.markChanged('clips:changed');
      render();
    });
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'kf-clear';
    clear.textContent = '×';
    clear.title = 'Limpar todos os keyframes deste parâmetro';
    clear.disabled = !hasKeyframes(clip, path);
    clear.addEventListener('click', (e) => {
      e.preventDefault();
      state.checkpoint('Limpar keyframes');
      clearKeyframes(clip, path);
      state.markChanged('clips:changed');
      render();
    });
    wrap.appendChild(dot);
    wrap.appendChild(clear);
    return wrap;
  }

  function kfRow(label, control, clip, path, getValue) {
    const row = fieldRow(label, control);
    row.appendChild(kfButtons(clip, path, getValue));
    return row;
  }

  /** Se o parâmetro está animado, mover o valor grava um keyframe no playhead. */
  function writeParam(clip, path, value, setter) {
    setter(value);
    if (hasKeyframes(clip, path)) setKeyframe(clip, path, state.playhead, value);
  }

  function unlinkAudio(clip) {
    const media = clip.mediaId ? state.media(clip.mediaId) : null;
    if (!media || !media.hasAudio) { showToast('Este clipe não tem áudio para desvincular.', 'warn'); return; }
    if (clip.muteAudio && state.clips().some((c) => c.type === 'audio' && c.mediaId === clip.mediaId && Math.abs(c.start - clip.start) < 0.05)) {
      showToast('O áudio deste clipe já foi desvinculado.', 'info');
      return;
    }
    state.checkpoint('Desvincular áudio');
    const duration = Math.max(0.05, clip.duration);
    const track = findTrack(ctx, 'audio', clip.start, duration);
    if (!track) return;
    const free = nextFreeStart(track, clip.start, duration);
    state.addClip(track.id, {
      type: 'audio',
      mediaId: clip.mediaId,
      start: free,
      duration,
      in: clip.in,
      out: clip.out,
      speed: clip.speed,
      reverse: clip.reverse,
      volume: clip.volume,
      fadeIn: clip.fadeIn,
      fadeOut: clip.fadeOut,
      label: (clip.label || media.name) + ' (áudio)',
      eq: { ...(clip.eq || {}) },
    }, { checkpoint: false });
    clip.muteAudio = true;
    state.markChanged('clips:changed');
    render();
    showToast('Áudio separado em uma faixa própria.', 'success');
  }

  /* ------------------- áudio personalizado do efeito ------------------- */

  function effectSoundMap() {
    if (!state.settings.effectSounds || typeof state.settings.effectSounds !== 'object') state.settings.effectSounds = {};
    return state.settings.effectSounds;
  }

  const audioMediaList = () => state.project.media.filter((m) => m.kind === 'audio');

  /** Aba de parâmetros → "Editar áudio": carrega, recorta e salva o som do efeito. */
  function openEffectSoundEditor(effectId) {
    const mod = registry.get(effectId);
    const map = effectSoundMap();
    const saved = map[effectId] || {};
    const cfg = {
      mediaId: saved.mediaId || '',
      in: Number(saved.in) || 0,
      out: saved.out == null ? null : Number(saved.out),
      volume: saved.volume == null ? 1 : Number(saved.volume),
      offset: Number(saved.offset) || 0,
    };
    let preview = null;

    const m = openModal({
      title: 'Áudio do efeito',
      subtitle: `${mod ? mod.name : effectId} — o áudio fica salvo neste efeito e volta sempre que você usá-lo.`,
      size: '',
      body: `
        <label class="field"><span>Áudio do projeto</span><select class="input" id="fxSndMedia"></select></label>
        <div class="row gap wrap mt8">
          <button class="btn tiny" id="fxSndImport">＋ Carregar do PC</button>
          <button class="btn tiny ghost" id="fxSndPlay">▶ Ouvir trecho</button>
          <button class="btn tiny ghost" id="fxSndStop">■ Parar</button>
        </div>
        <div id="fxSndDrop" class="drop-target mt8">Solte aqui um áudio da aba Mídia (ou arraste um arquivo do PC)</div>
        <div id="fxSndRange" class="mt8"></div>
        <div class="row gap mt8">
          <label class="field grow"><span>Volume</span><input class="input" id="fxSndVol" type="number" min="0" max="2" step="0.01" value="1" /></label>
          <label class="field grow"><span>Entra depois do início (s)</span><input class="input" id="fxSndOffset" type="number" min="0" step="0.01" value="0" /></label>
        </div>
        <div class="hint mt8" id="fxSndInfo"></div>`,
      footer: `<button class="btn ghost" data-x="cancel">Cancelar</button><span class="grow"></span><button class="btn danger" data-x="remove">Remover áudio</button><button class="btn primary" data-x="save">Salvar áudio do efeito</button>`,
    });

    const mediaSel = m.body.querySelector('#fxSndMedia');
    const rangeMount = m.body.querySelector('#fxSndRange');
    const info = m.body.querySelector('#fxSndInfo');
    const volInput = m.body.querySelector('#fxSndVol');
    const offsetInput = m.body.querySelector('#fxSndOffset');
    const bar = createRangeBar(rangeMount, {
      duration: 10, in: cfg.in, out: cfg.out == null ? 10 : cfg.out,
      onRangeChange: (a, b) => { cfg.in = a; cfg.out = b; paintInfo(); },
      onSeek: (t) => { if (preview) { try { preview.currentTime = t; } catch (e) { /* noop */ } } },
    });

    const selectedMedia = () => state.media(cfg.mediaId) || null;

    function fillMediaSelect() {
      const list = audioMediaList();
      if (!list.some((x) => x.id === cfg.mediaId)) cfg.mediaId = list.length ? (cfg.mediaId || '') : '';
      mediaSel.innerHTML = `<option value="">— nenhum —</option>` + list
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
        .map((x) => `<option value="${escapeHtml(x.id)}" ${x.id === cfg.mediaId ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('');
    }

    function paintInfo() {
      const media = selectedMedia();
      const dur = Math.max(0.1, Number(media && media.duration) || 0.1);
      info.textContent = media
        ? `Trecho usado: ${Number(cfg.in).toFixed(2)}s → ${Number(cfg.out == null ? dur : cfg.out).toFixed(2)}s (${Math.max(0, (cfg.out == null ? dur : cfg.out) - cfg.in).toFixed(2)}s)`
        : 'Escolha um áudio da lista, importe do PC ou arraste da aba Mídia.';
    }

    function syncFromMedia() {
      const media = selectedMedia();
      const dur = Math.max(0.1, Number(media && media.duration) || 0.1);
      cfg.in = Math.max(0, Math.min(cfg.in, Math.max(0, dur - 0.05)));
      cfg.out = cfg.out == null ? dur : Math.max(cfg.in + 0.05, Math.min(cfg.out, dur));
      if (bar) bar.set({ duration: dur, in: cfg.in, out: cfg.out, time: cfg.in });
      paintInfo();
    }

    function stopPreview() {
      if (!preview) return;
      try { preview.pause(); } catch (e) { /* noop */ }
      preview = null;
    }

    function playPreview() {
      stopPreview();
      const media = selectedMedia();
      if (!media) { showToast('Escolha um áudio primeiro.', 'warn'); return; }
      const url = media.audioUrl || media.src;
      if (!url) { showToast('Este áudio não tem arquivo.', 'warn'); return; }
      preview = new Audio(url);
      preview.volume = Math.max(0, Math.min(1, cfg.volume));
      const out = cfg.out == null ? Number(media.duration) || 0 : Number(cfg.out);
      preview.currentTime = Math.max(0, cfg.in);
      preview.addEventListener('timeupdate', () => {
        if (preview && preview.currentTime >= out) stopPreview();
      });
      preview.play().catch((e) => showToast('Falha ao tocar: ' + e.message, 'error'));
    }

    function setMedia(mediaId) {
      const picked = mediaId ? state.media(mediaId) : null;
      if (picked && picked.kind !== 'audio') {
        showToast('Escolha uma mídia de ÁUDIO para o efeito.', 'warn');
        return;
      }
      cfg.mediaId = mediaId || '';
      cfg.in = 0;
      cfg.out = null;
      fillMediaSelect();
      syncFromMedia();
    }

    fillMediaSelect();
    syncFromMedia();
    mediaSel.addEventListener('change', () => setMedia(mediaSel.value));
    volInput.value = String(cfg.volume);
    volInput.addEventListener('input', () => { cfg.volume = Math.max(0, Math.min(2, Number(volInput.value) || 0)); });
    offsetInput.value = String(cfg.offset);
    offsetInput.addEventListener('input', () => { cfg.offset = Math.max(0, Number(offsetInput.value) || 0); });

    m.body.querySelector('#fxSndImport').addEventListener('click', async () => {
      try {
        const items = await api.media.importDialog();
        const list = (items || []).filter(Boolean);
        for (const it of list) state.upsertMedia(it);
        const firstAudio = list.find((it) => it.kind === 'audio') || list[0];
        if (firstAudio) {
          bus.emit('media:changed', {});
          setMedia(firstAudio.id);
          showToast(`“${firstAudio.name}” carregado no efeito.`, 'success');
        }
      } catch (e) { showToast('Falha ao importar: ' + e.message, 'error'); }
    });
    m.body.querySelector('#fxSndPlay').addEventListener('click', playPreview);
    m.body.querySelector('#fxSndStop').addEventListener('click', stopPreview);

    const drop = m.body.querySelector('#fxSndDrop');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', async (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      const dt = e.dataTransfer;
      if (!dt) return;
      if (dt.files && dt.files.length) {
        const paths = [...dt.files].map((f) => api.pathForFile(f)).filter(Boolean);
        if (paths.length) {
          try {
            const items = await api.media.importPaths(paths);
            for (const it of items || []) state.upsertMedia(it);
            const first = (items || [])[0];
            if (first) { bus.emit('media:changed', {}); setMedia(first.id); }
          } catch (err) { showToast('Falha ao importar: ' + err.message, 'error'); }
          return;
        }
      }
      let payload = state.dragPayload;
      try {
        const raw = dt.getData('application/x-vcut-media');
        if (raw) payload = JSON.parse(raw);
      } catch (err) { /* sem payload */ }
      if (payload && payload.kind === 'media-batch' && payload.items && payload.items.length) payload = payload.items[0];
      if (payload && payload.mediaId) setMedia(payload.mediaId);
      else showToast('Arraste um áudio da aba Mídia.', 'warn');
    });

    m.foot.querySelector('[data-x="cancel"]').onclick = () => { stopPreview(); m.close(); };
    m.foot.querySelector('[data-x="remove"]').onclick = async () => {
      stopPreview();
      const map2 = effectSoundMap();
      delete map2[effectId];
      state.settings.effectSounds = map2;
      try { await api.settings.set('effectSounds', map2); } catch (e) { /* noop */ }
      showToast('Áudio removido do efeito.', 'info');
      m.close();
      markLive();
      render();
    };
    m.foot.querySelector('[data-x="save"]').onclick = async () => {
      stopPreview();
      const media = selectedMedia();
      const map2 = effectSoundMap();
      if (!media) { delete map2[effectId]; showToast('Áudio removido do efeito.', 'info'); }
      else {
        map2[effectId] = {
          mediaId: media.id,
          in: Number(cfg.in) || 0,
          out: cfg.out == null ? Number(media.duration) || 0 : Number(cfg.out),
          volume: cfg.volume,
          offset: cfg.offset,
        };
      }
      state.settings.effectSounds = map2;
      state.checkpoint('Áudio do efeito');
      try { await api.settings.set('effectSounds', map2); } catch (e) { showToast(e.message, 'error'); }
      showToast(media ? 'Áudio do efeito salvo.' : 'Áudio removido.', 'success');
      markLive();
      m.close();
      render();
    };
  }

  /** Bloco "Áudio do efeito" dentro da plaquinha do efeito. */
  function renderEffectSound(container, effectId) {
    if (!effectId) return;
    const mod = registry.get(effectId);
    if (!mod) return;
    const cfg = effectSoundMap()[effectId];
    const media = cfg && cfg.mediaId ? state.media(cfg.mediaId) : null;
    const box = document.createElement('div');
    box.className = 'fx-sound mt8';
    const head = document.createElement('div');
    head.className = 'hint';
    head.innerHTML = media
      ? `<b>Áudio do efeito</b> — “${escapeHtml(media.name)}” ${Number(cfg.in || 0).toFixed(2)}s → ${Number(cfg.out == null ? media.duration || 0 : cfg.out).toFixed(2)}s${cfg.offset ? ` (+${Number(cfg.offset).toFixed(2)}s)` : ''}`
      : '<b>Áudio do efeito</b> — nenhum áudio carregado neste efeito.';
    box.appendChild(head);
    const row = document.createElement('div');
    row.className = 'row gap wrap mt8';
    const edit = document.createElement('button');
    edit.className = 'btn tiny';
    edit.textContent = media ? '✎ Editar áudio' : '✎ Colocar áudio';
    edit.title = 'Carrega um áudio, ajusta início/fim e salva neste efeito para todas as próximas vezes';
    edit.addEventListener('click', () => openEffectSoundEditor(effectId));
    row.appendChild(edit);
    if (media) {
      const del = document.createElement('button');
      del.className = 'btn tiny ghost';
      del.textContent = 'Remover áudio';
      del.addEventListener('click', async () => {
        const map2 = effectSoundMap();
        delete map2[effectId];
        state.settings.effectSounds = map2;
        try { await api.settings.set('effectSounds', map2); } catch (e) { /* noop */ }
        markLive();
        render();
        showToast('Áudio removido do efeito.', 'info');
      });
      row.appendChild(del);
    }
    box.appendChild(row);
    container.appendChild(box);
  }

  function defaultButtons(effectId, holder, label) {
    const wrap = document.createElement('div');
    wrap.className = 'row gap mt8';
    const set = document.createElement('button');
    set.className = 'btn tiny ghost grow';
    set.textContent = 'Definir padrão';
    set.addEventListener('click', async () => {
      const d = { ...(state.settings.effectDefaults || {}) };
      d[effectId] = { ...(holder.params || {}) };
      state.settings.effectDefaults = d;
      try { await api.settings.set('effectDefaults', d); showToast('Padrão do efeito salvo.', 'success'); } catch (e) { showToast(e.message, 'error'); }
    });
    const reset = document.createElement('button');
    reset.className = 'btn tiny ghost grow';
    reset.textContent = 'Restaurar padrão';
    reset.addEventListener('click', async () => {
      const d = { ...(state.settings.effectDefaults || {}) };
      delete d[effectId];
      state.settings.effectDefaults = d;
      holder.params = registry.defaults(effectId, { effectDefaults: () => null, settings: state.settings });
      if (holder.params && holder.params.text == null) holder.params = registry.defaults(effectId, state);
      state.markChanged('clips:changed');
      try { await api.settings.resetEffect(effectId); } catch (e) { /* noop */ }
      render();
      showToast('Padrão restaurado.', 'info');
    });
    wrap.appendChild(set);
    wrap.appendChild(reset);
    return wrap;
  }

  function renderEffectParams(container, effectId, holder, label, kfOwner = holder, kfPrefix = 'param') {
    const mod = registry.get(effectId);
    if (!mod) {
      const e = document.createElement('div');
      e.className = 'hint';
      e.textContent = 'Efeito não encontrado (arquivo removido?).';
      container.appendChild(e);
      return;
    }
    holder.params = holder.params || {};
    holder.mods = holder.mods || {};
    for (const p of mod.params || []) {
      const value = holder.params[p.key] !== undefined ? holder.params[p.key] : p.default;
      const numeric = p.min != null || p.max != null || typeof value === 'number';
      let modOpts = null;
      if (numeric) {
        const m = holder.mods[p.key] || { enabled: false, source: 'level', amount: 0.5 };
        modOpts = {
          enabled: !!m.enabled,
          source: m.source || 'level',
          amount: m.amount == null ? 0.5 : m.amount,
          toggle: () => {
            holder.mods[p.key] = { ...m, enabled: !m.enabled };
            state.markChanged('clips:changed');
            render();
          },
          setSource: (src) => { holder.mods[p.key] = { ...m, enabled: true, source: src }; markLive(); },
          setAmount: (amt) => { holder.mods[p.key] = { ...m, enabled: true, amount: amt }; markLive(); },
        };
      }
      const ctrl = paramControl(
        p, value,
        (v) => { holder.params[p.key] = v; markLive(); },
        () => begin(`Ajustar ${mod.name}`),
        modOpts,
      );
      if (numeric && kfOwner) {
        const wrap = document.createElement('div');
        wrap.className = 'kf-param';
        const path = `${kfPrefix}.${p.key}`;
        wrap.appendChild(kfButtons(kfOwner, path, () => Number(holder.params[p.key] != null ? holder.params[p.key] : p.default)));
        wrap.appendChild(ctrl);
        container.appendChild(wrap);
      } else {
        container.appendChild(ctrl);
      }
    }
    container.appendChild(defaultButtons(effectId, holder, label));
  }

  function effectRow(parent, ref, clip, kind) {
    const mod = registry.get(ref.effectId);
    const row = document.createElement('div');
    row.className = 'fx-row' + (openFx.has(ref.id) ? ' open' : '');
    const head = document.createElement('div');
    head.className = 'fx-head';
    const caret = document.createElement('span');
    caret.className = 'caret';
    caret.textContent = openFx.has(ref.id) ? '▼' : '▶';
    const name = document.createElement('span');
    name.className = 'fx-name';
    name.textContent = mod ? mod.name : ref.effectId;
    const trackBadge = document.createElement('span');
    trackBadge.className = 'badge';
    trackBadge.textContent = kind === 'audio' ? 'ÁUDIO' : 'FX';
    if ((mod && mod.tracking && mod.tracking.detector) || (ref.tracking && ref.tracking.type)) {
      const b = document.createElement('span');
      b.className = 'badge';
      b.textContent = 'AUTO';
      b.title = 'Detecção automática — não precisa configurar nada';
      b.style.color = '#67e8f9';
      head.appendChild(caret); head.appendChild(name); head.appendChild(b);
    } else {
      head.appendChild(caret); head.appendChild(name);
    }
    head.appendChild(trackBadge);
    const enable = document.createElement('input');
    enable.type = 'checkbox';
    enable.checked = ref.enabled !== false;
    enable.title = 'Ativar/desativar';
    enable.addEventListener('click', (e) => e.stopPropagation());
    enable.addEventListener('change', () => { state.checkpoint('Ativar efeito'); ref.enabled = enable.checked; markLive(); });
    head.appendChild(enable);
    const del = document.createElement('button');
    del.className = 'btn tiny danger';
    del.textContent = '×';
    del.title = 'Remover efeito';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      state.checkpoint('Remover efeito');
      if (kind === 'audio') clip.audioFx = clip.audioFx.filter((x) => x.id !== ref.id);
      else clip.effects = clip.effects.filter((x) => x.id !== ref.id);
      markLive();
      render();
    });
    head.appendChild(del);
    head.addEventListener('click', (e) => {
      if (e.target.closest('input,button')) return;
      if (openFx.has(ref.id)) openFx.delete(ref.id); else openFx.add(ref.id);
      row.classList.toggle('open');
      caret.textContent = openFx.has(ref.id) ? '▼' : '▶';
    });
    const body = document.createElement('div');
    body.className = 'fx-body';
    // Keyframes do efeito ficam no próprio ref, mas o tempo é relativo ao
    // clipe que o contém (o mesmo host usado na avaliação do compositor).
    ref.keyframes = ref.keyframes || {};
    const kfHost = { start: clip.start, keyframes: ref.keyframes };
    renderEffectParams(body, ref.effectId, ref, mod ? mod.name : ref.effectId, kfHost, 'param');
    if (mod && mod.sounds && mod.sounds.length) {
      const note = document.createElement('div');
      note.className = 'sound-note';
      note.textContent = '🔊 Este efeito inclui som embutido. Use os parâmetros de volume e atraso do som.';
      body.appendChild(note);
    }
    renderFacePicker(body, clip, ref, ref.effectId);
    if ((mod && mod.tracking && mod.tracking.detector) || (ref.tracking && ref.tracking.type)) {
      const t = document.createElement('div');
      t.className = 'hint mt8';
      t.textContent = 'Detecção automática ativa — nada para rastrear manualmente.';
      body.appendChild(t);
    }
    renderDetectAdjust(body, clip, ref, ref.effectId);
    renderRegion(body, clip, ref, ref.effectId);
    renderConditions(body, ref, clip);
    renderScriptEditor(body, ref);
    renderEffectSound(body, ref.effectId);
    row.appendChild(head);
    row.appendChild(body);
    parent.appendChild(row);
  }

  const CLASS_PT = {
    person: 'Pessoa', dog: 'Cachorro', cat: 'Gato', car: 'Carro', bird: 'Pássaro',
    horse: 'Cavalo', bicycle: 'Bicicleta', motorcycle: 'Moto', bus: 'Ônibus',
    truck: 'Caminhão', bottle: 'Garrafa', chair: 'Cadeira', tv: 'TV', laptop: 'Notebook',
  };

  /** Lista de rostos/mãos detectados automaticamente, com opção de ignorar alguns. */
  function renderFacePicker(container, clip, owner, effectId) {
    const mod = registry.get(effectId);
    const det = mod && mod.tracking && mod.tracking.detector;
    if (det !== 'face' && det !== 'hand') return;
    const wrap = document.createElement('div');
    wrap.className = 'face-picker mt8';
    const title = document.createElement('div');
    title.className = 'hint';
    title.textContent = det === 'face'
      ? 'Rostos detectados automaticamente — desmarque quem não deve receber o efeito.'
      : 'Mãos detectadas automaticamente — desmarque as que não devem receber o efeito.';
    wrap.appendChild(title);
    const list = document.createElement('div');
    list.className = 'row gap wrap mt8';
    const paint = () => {
      const pseudo = { ...clip, effectId, tracking: owner.tracking || null };
      const faces = ctx.tracking ? ctx.tracking.facesForClip(pseudo, { detector: det }) : [];
      list.innerHTML = '';
      if (!faces.length) {
        const hint = document.createElement('span');
        hint.className = 'hint';
        hint.textContent = 'Nenhum detectado neste quadro. A detecção roda sozinha ao reproduzir/analisar o vídeo.';
        list.appendChild(hint);
        return;
      }
      const disabled = new Set(owner.faceDisabled || []);
      for (const f of faces) {
        const l = document.createElement('label');
        l.className = 'toggle';
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.checked = !disabled.has(f.id);
        c.addEventListener('change', () => {
          state.checkpoint('Escolher rostos do efeito');
          const set = new Set(owner.faceDisabled || []);
          if (c.checked) set.delete(f.id); else set.add(f.id);
          owner.faceDisabled = [...set];
          markLive();
        });
        l.appendChild(c);
        l.appendChild(document.createTextNode(' ' + f.name));
        list.appendChild(l);
      }
    };
    const refresh = document.createElement('button');
    refresh.className = 'btn tiny ghost mt8';
    refresh.textContent = 'Detectar rostos agora';
    refresh.addEventListener('click', paint);
    wrap.appendChild(refresh);
    wrap.appendChild(list);
    container.appendChild(wrap);
    paint();
  }

  /** Ajuste manual da área detectada (compensa quando a IA erra a posição). */
  function renderDetectAdjust(container, clip, owner, effectId) {
    const mod = registry.get(effectId);
    const det = mod && mod.tracking && mod.tracking.detector;
    if (!det) return;
    const st = owner.detectOffset || (owner.detectOffset = { x: 0, y: 0, scale: 1 });
    const box = document.createElement('div');
    box.className = 'mt8';
    const title = document.createElement('div');
    title.className = 'hint';
    title.textContent = 'Ajuste da detecção (se a marcação ficar deslocada)';
    box.appendChild(title);
    box.appendChild(fieldRow('Deslocar X', numberInput(st.x || 0, {
      min: -0.5, max: 0.5, step: 0.005,
      onBegin: () => begin('Ajustar detecção'),
      onChange: (v) => { st.x = v; markLive(); },
    })));
    box.appendChild(fieldRow('Deslocar Y', numberInput(st.y || 0, {
      min: -0.5, max: 0.5, step: 0.005,
      onBegin: () => begin('Ajustar detecção'),
      onChange: (v) => { st.y = v; markLive(); },
    })));
    box.appendChild(fieldRow('Escala da área', numberInput(st.scale == null ? 1 : st.scale, {
      min: 0.3, max: 2.5, step: 0.01,
      onBegin: () => begin('Ajustar detecção'),
      onChange: (v) => { st.scale = v; markLive(); },
    })));
    const reset = document.createElement('button');
    reset.className = 'btn tiny ghost mt8';
    reset.textContent = '↺ Zerar ajuste';
    reset.addEventListener('click', () => { state.checkpoint('Zerar ajuste da detecção'); owner.detectOffset = { x: 0, y: 0, scale: 1 }; markLive(); render(); });
    box.appendChild(reset);
    container.appendChild(box);
  }

  /** Condições (gatilhos) do efeito: boca aberta, piscar, sorriso, mão… */
  function renderConditions(container, owner, clip) {
    owner.conditions = Array.isArray(owner.conditions) ? owner.conditions : [];
    const box = document.createElement('div');
    box.className = 'mt8';
    const title = document.createElement('div');
    title.className = 'hint';
    title.innerHTML = '<b>Condições do efeito</b> — o efeito só aparece quando TODAS forem verdadeiras. Sem condições, fica sempre ligado.';
    box.appendChild(title);
    owner.conditions.forEach((cond, i) => {
      const row = document.createElement('div');
      row.className = 'row gap wrap mt8';
      const sel = document.createElement('select');
      sel.className = 'input';
      sel.style.maxWidth = '190px';
      sel.innerHTML = CONDITION_TYPES.map((t) => `<option value="${t.type}" ${cond.type === t.type ? 'selected' : ''}>${escapeHtml(t.label)}</option>`).join('');
      sel.addEventListener('change', () => {
        state.checkpoint('Mudar condição do efeito');
        owner.conditions[i] = defaultCondition(sel.value);
        markLive(); render();
      });
      row.appendChild(sel);
      const meta = CONDITION_TYPES.find((t) => t.type === cond.type);
      if (meta && meta.kind === 'range') {
        const op = document.createElement('select');
        op.className = 'input';
        op.style.maxWidth = '58px';
        op.innerHTML = `<option value=">" ${cond.op !== '<' ? 'selected' : ''}>&gt;</option><option value="<" ${cond.op === '<' ? 'selected' : ''}>&lt;</option>`;
        op.addEventListener('change', () => { state.checkpoint('Operador da condição'); cond.op = op.value; markLive(); });
        row.appendChild(op);
        const val = numberInput(cond.value == null ? 0.35 : cond.value, {
          min: 0, max: 1, step: 0.01,
          onBegin: () => begin('Ajustar condição'),
          onChange: (v) => { cond.value = clamp(v, 0, 1); markLive(); },
        });
        val.style.maxWidth = '70px';
        row.appendChild(val);
      }
      const hold = numberInput(cond.hold || 0, {
        min: 0, max: 2, step: 0.05,
        onBegin: () => begin('Ajustar condição'),
        onChange: (v) => { cond.hold = Math.max(0, v); markLive(); },
      });
      hold.title = 'Tempo (s) que o efeito continua ativo depois do gatilho';
      hold.style.maxWidth = '64px';
      row.appendChild(hold);
      row.appendChild(document.createTextNode('s'));
      const not = document.createElement('label');
      not.className = 'toggle';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!cond.not;
      chk.addEventListener('change', () => { state.checkpoint('Inverter condição'); cond.not = chk.checked; markLive(); });
      not.appendChild(chk);
      not.appendChild(document.createTextNode(' inverter'));
      row.appendChild(not);
      const del = document.createElement('button');
      del.className = 'btn tiny danger';
      del.textContent = '×';
      del.addEventListener('click', () => { state.checkpoint('Remover condição'); owner.conditions.splice(i, 1); markLive(); render(); });
      row.appendChild(del);
      box.appendChild(row);
    });
    const add = document.createElement('button');
    add.className = 'btn tiny ghost mt8';
    add.textContent = '＋ Adicionar condição';
    add.addEventListener('click', () => { state.checkpoint('Adicionar condição'); owner.conditions.push(defaultCondition('mouthOpen')); markLive(); render(); });
    box.appendChild(add);
    container.appendChild(box);
  }

  /** Região específica do rosto/corpo: boca, olhos, pele, cabelo, roupas… */
  function renderRegion(container, clip, owner, effectId) {
    const mod = registry.get(effectId);
    const det = (owner.tracking && owner.tracking.type) || (mod && mod.tracking && mod.tracking.detector);
    if (!det) return;
    const box = document.createElement('div');
    box.className = 'mt8';
    const title = document.createElement('div');
    title.className = 'hint';
    title.textContent = 'Região do efeito (máscara automática). O efeito é aplicado apenas dentro dela.';
    box.appendChild(title);
    const sel = document.createElement('select');
    sel.className = 'input w100 mt8';
    const regions = [
      ['', 'Detecção inteira'], ['face', 'Rosto'], ['skin', 'Só a pele'], ['mouth', 'Só a boca'],
      ['eyes', 'Só os olhos'], ['brows', 'Só as sobrancelhas'], ['hair', 'Só o cabelo'],
      ['head', 'Cabeça'], ['body', 'Corpo inteiro'], ['clothes', 'Só as roupas'],
    ];
    const currentRegion = (owner.tracking && owner.tracking.region) || (mod && mod.tracking && mod.tracking.region) || '';
    sel.innerHTML = regions.map(([v, l]) => `<option value="${v}" ${currentRegion === v ? 'selected' : ''}>${l}</option>`).join('');
    sel.addEventListener('change', () => {
      state.checkpoint('Região do efeito');
      owner.tracking = owner.tracking || { type: det, mediaId: clip.mediaId };
      owner.tracking.type = owner.tracking.type || det;
      owner.tracking.region = sel.value || null;
      markLive();
    });
    box.appendChild(sel);
    if (det === 'face') {
      box.appendChild(Object.assign(document.createElement('div'), {
        className: 'hint',
        textContent: 'O efeito usa o rosto real do MediaPipe (olhos, boca, contorno) e acompanha o giro 3D da cabeça.',
      }));
    }
    container.appendChild(box);
  }

  /** Script livre (JavaScript/Canvas) executado sobre o efeito/região. */
  function renderScriptEditor(container, owner) {
    const box = document.createElement('div');
    box.className = 'mt8';
    const title = document.createElement('div');
    title.className = 'hint';
    title.innerHTML = '<b>Script do filtro</b> (avançado) — roda a cada quadro. Use <code>ctx</code>, <code>w</code>, <code>h</code>, <code>p</code> (parâmetros), <code>env.rect</code>, <code>env.features</code>, <code>helpers.metrics</code> e <code>helpers.region</code>.';
    box.appendChild(title);
    const ta = document.createElement('textarea');
    ta.className = 'input w100';
    ta.rows = 6;
    ta.spellcheck = false;
    ta.placeholder = '// Ex.: desenhar um círculo na boca quando abrir\nconst f = helpers.features; if (!f) return;\nctx.fillStyle = p.color;\nconst x = (env.rect.x + f.mouth.x * env.rect.w) * w;\nconst y = (env.rect.y + f.mouth.y * env.rect.h) * h;\nctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();';
    ta.value = owner.script || '';
    ta.addEventListener('focus', () => begin('Editar script do filtro'));
    ta.addEventListener('input', () => { owner.script = ta.value; markLive(); });
    box.appendChild(ta);
    const test = document.createElement('button');
    test.className = 'btn tiny ghost mt8';
    test.textContent = '▶ Testar no playhead';
    test.addEventListener('click', () => { markLive(); ctx.player.invalidate(); });
    box.appendChild(test);
    container.appendChild(box);
  }

  function addEffectSelect(parent, clip) {
    const isAudio = clip.type === 'audio';
    const list = isAudio ? registry.audio() : registry.video();
    const wrap = document.createElement('div');
    wrap.className = 'row gap mt8';
    const sel = document.createElement('select');
    sel.className = 'input grow';
    sel.innerHTML = `<option value="">＋ Adicionar efeito ${isAudio ? 'de áudio' : 'de vídeo'}...</option>` + list.sort((a, b) => a.name.localeCompare(b.name)).map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
    sel.addEventListener('change', () => {
      if (!sel.value) return;
      state.checkpoint('Adicionar efeito');
      addEffectRef(ctx, clip, sel.value, isAudio ? 'audio' : 'video');
      markLive();
      render();
    });
    wrap.appendChild(sel);
    parent.appendChild(wrap);
  }

  function renderProject() {
    const s = mkSection('Projeto');
    const name = document.createElement('input');
    name.className = 'input w100';
    name.value = state.project.name || '';
    name.addEventListener('focus', () => begin('Renomear projeto'));
    name.addEventListener('input', () => { state.project.name = name.value; state.markChanged('project:changed'); $('#projectName').value = name.value; });
    const f1 = document.createElement('label');
    f1.className = 'field';
    f1.innerHTML = '<span>Nome</span>';
    f1.appendChild(name);
    s.body.appendChild(f1);

    const res = document.createElement('select');
    res.className = 'input';
    res.innerHTML = RESOLUTIONS.map(([w, h, l]) => `<option value="${w}x${h}" ${state.width === w && state.height === h ? 'selected' : ''}>${l}</option>`).join('');
    res.addEventListener('change', () => {
      const [w, h] = res.value.split('x').map(Number);
      state.checkpoint('Alterar resolução');
      state.project.width = w; state.project.height = h;
      ctx.player.setQuality(ctx.player.quality);
      state.markChanged('project:changed');
      showToast(`Resolução: ${w}×${h}`, 'info');
      render();
    });
    const f2 = document.createElement('label');
    f2.className = 'field';
    f2.innerHTML = '<span>Resolução</span>';
    f2.appendChild(res);
    s.body.appendChild(f2);

    const fps = document.createElement('select');
    fps.className = 'input';
    fps.innerHTML = [24, 25, 30, 60].map((f) => `<option value="${f}" ${state.fps === f ? 'selected' : ''}>${f} fps</option>`).join('');
    fps.addEventListener('change', () => { state.checkpoint('Alterar FPS'); state.project.fps = Number(fps.value); state.markChanged('project:changed'); });
    const f3 = document.createElement('label');
    f3.className = 'field';
    f3.innerHTML = '<span>FPS</span>';
    f3.appendChild(fps);
    s.body.appendChild(f3);

    const info = document.createElement('div');
    info.className = 'hint';
    info.innerHTML = `Duração: <b>${formatShort(state.projectDuration())}</b> · ${state.project.media.length} mídia(s) · ${state.project.tracks.length} faixa(s)<br>Arquivo: ${escapeHtml((state.project.file || '').split(/[\\/]/).pop() || '—')}`;
    s.body.appendChild(info);

    const markers = mkSection('Marcadores');
    const list = document.createElement('div');
    list.className = 'track-labels';
    for (const m of state.project.markers || []) {
      const row = document.createElement('div');
      row.className = 'track-label';
      row.innerHTML = `<span class="swatch" style="background:#fbbf24"></span><span class="grow">${formatShort(m.t)} ${escapeHtml(m.label || 'Marcador')}</span><button class="btn tiny danger">×</button>`;
      row.querySelector('span.grow').addEventListener('click', () => ctx.player.seek(m.t));
      row.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); state.removeMarker(m.id); render(); });
      list.appendChild(row);
    }
    if (!(state.project.markers || []).length) list.innerHTML = '<div class="hint">Nenhum marcador. Use M ou ⚑ na timeline.</div>';
    markers.body.appendChild(list);
    root.appendChild(s.sec);
    root.appendChild(markers.sec);

    const tracks = mkSection('Faixas');
    const tlist = document.createElement('div');
    tlist.className = 'track-labels';
    for (const t of state.project.tracks) {
      const row = document.createElement('div');
      row.className = 'track-label';
      row.innerHTML = `<span class="swatch" style="background:${t.type === 'audio' ? '#22d3ee' : t.type === 'effect' ? '#c084fc' : t.type === 'lut' ? '#fbbf24' : '#818cf8'}"></span><span class="grow">${escapeHtml(t.name)} · ${t.clips.length} clipe(s)</span><span class="hint">${t.type}</span>`;
      tlist.appendChild(row);
    }
    tracks.body.appendChild(tlist);
    root.appendChild(tracks.sec);
  }

  function renderMultiple(clips) {
    const s = mkSection(`${clips.length} clipes selecionados`);
    const info = document.createElement('div');
    info.className = 'hint';
    info.textContent = clips.slice(0, 12).map((c) => c.label || c.type).join(' · ');
    s.body.appendChild(info);
    const row = document.createElement('div');
    row.className = 'row gap mt8 wrap';
    const del = document.createElement('button');
    del.className = 'btn tiny danger'; del.textContent = 'Excluir';
    del.addEventListener('click', () => state.removeClips(clips.map((c) => c.id)));
    const dup = document.createElement('button');
    dup.className = 'btn tiny'; dup.textContent = 'Duplicar';
    dup.addEventListener('click', () => state.duplicateClips(clips.map((c) => c.id)));
    const off = document.createElement('button');
    off.className = 'btn tiny'; off.textContent = 'Desativar';
    off.addEventListener('click', () => { state.checkpoint('Desativar clipes'); for (const c of clips) c.enabled = false; state.markChanged('clips:changed'); render(); });
    const copy = document.createElement('button');
    copy.className = 'btn tiny'; copy.textContent = 'Copiar';
    copy.addEventListener('click', () => { if (ctx.copySelection) ctx.copySelection(); });
    row.appendChild(del); row.appendChild(dup); row.appendChild(copy); row.appendChild(off);
    s.body.appendChild(row);
    const hint = document.createElement('div');
    hint.className = 'hint mt8';
    hint.textContent = 'Selecione vários com Shift/Ctrl+clique ou arrastando um retângulo na timeline. Delete, Ctrl+C, Ctrl+V e Ctrl+D agem em todos.';
    s.body.appendChild(hint);
    root.appendChild(s.sec);
  }

  function renderTransitionEditor(clip) {
    const transition = clip.transitionIn;
    if (!transition || state.activeTransitionId !== transition.id) return;
    const pair = transitionPair(state.clipTrack(clip.id), clip);
    if (!pair) return;
    const mod = registry.get(transition.effectId);
    const section = mkSection('Transição no corte');
    const intro = document.createElement('div');
    intro.className = 'hint';
    intro.textContent = `${pair.outgoing.label || 'Vídeo anterior'} → ${pair.incoming.label || 'Vídeo seguinte'} · centrada em ${formatShort(pair.cut)}.`;
    section.body.appendChild(intro);

    const choices = registry.byCategory('transition').slice().sort((a, b) => a.name.localeCompare(b.name));
    const select = document.createElement('select');
    select.className = 'input';
    select.innerHTML = choices.map((item) => `<option value="${escapeHtml(item.id)}"${item.id === transition.effectId ? ' selected' : ''}>${escapeHtml(item.name)}</option>`).join('');
    select.addEventListener('change', () => {
      state.checkpoint('Trocar transição');
      transition.effectId = select.value;
      transition.params = registry.defaults(select.value, state);
      transition.keyframes = {};
      markLive();
      render();
    });
    section.body.appendChild(fieldRow('Estilo', select));

    const maxDuration = Math.max(0.08, Math.min(20, pair.outgoing.duration * 2, pair.incoming.duration * 2));
    section.body.appendChild(fieldRow('Duração (s)', numberInput(transition.duration, {
      min: 0.08,
      max: maxDuration,
      step: 0.05,
      onBegin: () => begin('Ajustar duração da transição'),
      onChange: (value) => {
        transition.duration = clamp(value, 0.08, maxDuration);
        markLive();
      },
    })));

    if (mod) {
      transition.params = { ...registry.defaults(transition.effectId, state), ...(transition.params || {}) };
      for (const param of mod.params || []) {
        if (param.key === 'progress') continue;
        const value = transition.params[param.key] !== undefined ? transition.params[param.key] : param.default;
        section.body.appendChild(paramControl(
          param,
          value,
          (next) => { transition.params[param.key] = next; markLive(); },
          () => begin(`Ajustar ${param.label || mod.name}`),
        ));
      }
      const manual = document.createElement('label');
      manual.className = 'toggle';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = !!transition.manualProgress;
      checkbox.addEventListener('change', () => {
        begin('Modo do progresso da transição');
        transition.manualProgress = checkbox.checked;
        markLive();
        render();
      });
      manual.appendChild(checkbox);
      manual.appendChild(document.createTextNode(' Controlar o progresso manualmente'));
      section.body.appendChild(manual);
      const progressParam = (mod.params || []).find((param) => param.key === 'progress');
      if (progressParam && transition.manualProgress) {
        section.body.appendChild(paramControl(
          progressParam,
          transition.params.progress,
          (next) => { transition.params.progress = next; markLive(); },
          () => begin('Ajustar progresso da transição'),
        ));
      } else {
        const hint = document.createElement('div');
        hint.className = 'hint';
        hint.textContent = 'O progresso acompanha automaticamente a reprodução dentro desta duração.';
        section.body.appendChild(hint);
      }
    }

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn tiny danger mt8';
    remove.textContent = 'Remover transição';
    remove.addEventListener('click', () => {
      state.checkpoint('Remover transição');
      clip.transitionIn = null;
      state.activeTransitionId = null;
      markLive();
    });
    section.body.appendChild(remove);
    root.appendChild(section.sec);
  }

  function renderClip(clip) {
    const media = clip.mediaId ? state.media(clip.mediaId) : null;
    const title = document.createElement('div');
    title.className = 'insp-title';
    const typeLabel = clip.type === 'text' ? 'Texto' : clip.type === 'effect' ? 'Efeito' : clip.type === 'lut' ? 'LUT' : clip.type === 'audio' ? 'Áudio' : 'Vídeo';
    title.innerHTML = `<span class="badge ${clip.type}">${typeLabel}</span><div style="min-width:0"><div class="t">${escapeHtml(clip.label || (media && media.name) || 'Clipe')}</div><div class="s">${media ? escapeHtml(media.name) : clip.effectId || clip.lutId || ''}</div></div>`;
    root.appendChild(title);
    renderTransitionEditor(clip);

    const s = mkSection('Clipe');
    const label = document.createElement('input');
    label.className = 'input w100';
    label.value = clip.label || '';
    label.addEventListener('focus', () => begin('Renomear clipe'));
    label.addEventListener('input', () => { clip.label = label.value; markLive(); });
    const lf = document.createElement('label');
    lf.className = 'field';
    lf.innerHTML = '<span>Rótulo</span>';
    lf.appendChild(label);
    s.body.appendChild(lf);

    s.body.appendChild(fieldRow('Início (s)', numberInput(clip.start, {
      min: 0, step: 0.01,
      onBegin: () => begin('Mover clipe'),
      onChange: (v) => { state.setClipStart(clip.id, v); render(); },
    })));
    s.body.appendChild(fieldRow('Duração (s)', numberInput(clip.duration, {
      min: 0.05, step: 0.01,
      onBegin: () => begin('Alterar duração'),
      onChange: (v) => {
        clip.duration = Math.max(0.05, v);
        if (clip.type !== 'text' && clip.type !== 'effect' && clip.type !== 'lut') clip.out = clip.in + clip.duration * (clip.speed || 1);
        markLive();
      },
    })));
    if (clip.type !== 'text' && clip.type !== 'effect' && clip.type !== 'lut') {
      s.body.appendChild(fieldRow('Entrada (s)', numberInput(clip.in, {
        min: 0, step: 0.01,
        onBegin: () => begin('Ajustar entrada'),
        onChange: (v) => {
          const max = media && media.duration ? Math.max(0, media.duration - 0.05) : 1e9;
          clip.in = clamp(v, 0, max);
          clip.out = clip.in + clip.duration * (clip.speed || 1);
          markLive();
        },
      })));
      s.body.appendChild(fieldRow('Velocidade', numberInput(clip.speed || 1, {
        min: 0.1, max: 8, step: 0.05,
        onBegin: () => begin('Alterar velocidade'),
        onChange: (v) => {
          const old = clip.speed || 1;
          clip.speed = clamp(v, 0.1, 8);
          clip.duration = clip.duration * (old / clip.speed);
          clip.out = clip.in + clip.duration * clip.speed;
          markLive();
        },
      })));
    }
    const enabled = document.createElement('label');
    enabled.className = 'toggle';
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = clip.enabled !== false;
    cb.addEventListener('change', () => { state.checkpoint('Ativar clipe'); clip.enabled = cb.checked; markLive(); });
    enabled.appendChild(cb);
    enabled.appendChild(document.createTextNode(' Ativo'));
    s.body.appendChild(enabled);

    if (clip.type !== 'audio') {
      s.body.appendChild(kfRow('Opacidade', numberInput(clip.opacity == null ? 1 : clip.opacity, {
        min: 0, max: 1, step: 0.01,
        onBegin: () => begin('Ajustar opacidade'),
        onChange: (v) => { writeParam(clip, 'opacity', v, (x) => { clip.opacity = x; }); markLive(); },
      }), clip, 'opacity', () => Number(clip.opacity == null ? 1 : clip.opacity)));
      const blend = document.createElement('select');
      blend.className = 'input';
      blend.innerHTML = BLENDS.map(([v, l]) => `<option value="${v}" ${clip.blend === v ? 'selected' : ''}>${l}</option>`).join('');
      blend.addEventListener('change', () => { state.checkpoint('Alterar mesclagem'); clip.blend = blend.value; markLive(); });
      s.body.appendChild(fieldRow('Mesclagem', blend));
    }
    if (clip.type === 'video' || clip.type === 'audio') {
      s.body.appendChild(kfRow('Volume', numberInput(clip.volume == null ? 1 : clip.volume, {
        min: 0, max: 2, step: 0.01,
        onBegin: () => begin('Ajustar volume'),
        onChange: (v) => { writeParam(clip, 'volume', v, (x) => { clip.volume = x; }); markLive(); },
      }), clip, 'volume', () => Number(clip.volume == null ? 1 : clip.volume)));
      s.body.appendChild(fieldRow('Fade in (s)', numberInput(clip.fadeIn || 0, {
        min: 0, max: Math.max(0.1, clip.duration), step: 0.05,
        onBegin: () => begin('Fade in'),
        onChange: (v) => { clip.fadeIn = Math.min(v, clip.duration); markLive(); },
      })));
      s.body.appendChild(fieldRow('Fade out (s)', numberInput(clip.fadeOut || 0, {
        min: 0, max: Math.max(0.1, clip.duration), step: 0.05,
        onBegin: () => begin('Fade out'),
        onChange: (v) => { clip.fadeOut = Math.min(v, clip.duration); markLive(); },
      })));
      if (clip.type === 'video') {
        const mute = document.createElement('label');
        mute.className = 'toggle';
        const m = document.createElement('input');
        m.type = 'checkbox'; m.checked = !!clip.muteAudio;
        m.addEventListener('change', () => { state.checkpoint('Mudo no clipe'); clip.muteAudio = m.checked; markLive(); });
        mute.appendChild(m); mute.appendChild(document.createTextNode(' Silenciar áudio do clipe'));
        s.body.appendChild(mute);
        const unlink = document.createElement('button');
        unlink.className = 'btn tiny ghost mt8 w100';
        unlink.textContent = '⇱ Desvincular áudio do vídeo';
        unlink.title = 'Cria uma faixa de áudio alinhada e silencia o vídeo';
        unlink.addEventListener('click', () => unlinkAudio(clip));
        s.body.appendChild(unlink);
      }
      const rev = document.createElement('label');
      rev.className = 'toggle';
      const rv = document.createElement('input');
      rv.type = 'checkbox';
      rv.checked = !!clip.reverse;
      rv.addEventListener('change', () => { state.checkpoint('Reverter clipe'); clip.reverse = rv.checked; markLive(); });
      rev.appendChild(rv);
      rev.appendChild(document.createTextNode(' Reverter (toca de trás para frente)'));
      s.body.appendChild(rev);
    }
    root.appendChild(s.sec);

    if (clip.type !== 'audio' && clip.type !== 'effect' && clip.type !== 'lut') {
      const tr = mkSection('Transformação');
      const trObj = clip.transform || (clip.transform = { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false });
      const addTr = (key, label, min, max, step) => {
        const path = `transform.${key}`;
        const base = key === 'scale' ? 1 : 0;
        tr.body.appendChild(kfRow(label, numberInput(trObj[key] == null ? base : trObj[key], {
          min, max, step,
          onBegin: () => begin('Transformar clipe'),
          onChange: (v) => { writeParam(clip, path, v, (x) => { trObj[key] = x; }); markLive(); },
        }), clip, path, () => Number(keyframeValue(clip, path, state.playhead, trObj[key] == null ? base : trObj[key]))));
      };
      addTr('x', 'X (-1 a 1)', -2, 2, 0.01);
      addTr('y', 'Y (-1 a 1)', -2, 2, 0.01);
      addTr('scale', 'Escala / zoom', 0.05, 4, 0.01);
      addTr('rotation', 'Rotação (°)', -180, 180, 1);
      const flips = document.createElement('div');
      flips.className = 'row gap';
      for (const [key, label] of [['flipH', 'Espelhar H'], ['flipV', 'Espelhar V']]) {
        const l = document.createElement('label');
        l.className = 'toggle';
        const c = document.createElement('input');
        c.type = 'checkbox'; c.checked = !!trObj[key];
        c.addEventListener('change', () => { state.checkpoint('Espelhar'); trObj[key] = c.checked; markLive(); });
        l.appendChild(c); l.appendChild(document.createTextNode(' ' + label));
        flips.appendChild(l);
      }
      tr.body.appendChild(flips);
      root.appendChild(tr.sec);
    }

    function paramRow(clp, path, label, value, p, onChange, getValue) {
      const wrap = document.createElement('div');
      wrap.className = 'kf-param';
      const ctrl = rangeParam(label, value, p, onChange, () => begin('Ajustar ' + label), {});
      wrap.appendChild(kfButtons(clp, path, getValue));
      wrap.appendChild(ctrl);
      return wrap;
    }

    if (clip.type !== 'audio') {
      const cs = mkSection('Cor e luz');
      const cObj = clip.color || (clip.color = { brightness: 0, contrast: 0, saturation: 0, hue: 0 });
      const items = [
        ['brightness', 'Brilho', -1, 1, 0.01], ['contrast', 'Contraste', -1, 1, 0.01],
        ['saturation', 'Saturação', -1, 1, 0.01], ['hue', 'Matiz (°)', -180, 180, 1],
      ];
      for (const [key, label, min, max, step] of items) {
        const path = `color.${key}`;
        const getV = () => Number(keyframeValue(clip, path, state.playhead, Number(cObj[key]) || 0));
        cs.body.appendChild(paramRow(clip, path, label, Number(cObj[key]) || 0, { min, max, step }, (v) => {
          writeParam(clip, path, v, (x) => { cObj[key] = x; });
          markLive();
        }, getV));
      }
      root.appendChild(cs.sec);
    }

    if (clip.type === 'video' && clip.mediaId) {
      const as = mkSection('Remoção de fundo (MediaPipe)');
      const sub = clip.autoSubject || (clip.autoSubject = { enabled: false, mode: 'show', feather: 6 });
      const on = document.createElement('label');
      on.className = 'toggle';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!sub.enabled;
      cb.addEventListener('change', () => { state.checkpoint('Recorte de fundo do clipe'); sub.enabled = cb.checked; markLive(); render(); });
      on.appendChild(cb);
      on.appendChild(document.createTextNode(' Recortar a pessoa automaticamente'));
      as.body.appendChild(on);
      const desc = document.createElement('div');
      desc.className = 'hint';
      desc.textContent = 'O ImageSegmenter selfie do MediaPipe separa a pessoa do fundo em cada quadro. A borda é suavizada e acompanha o movimento.';
      as.body.appendChild(desc);
      const mode = document.createElement('select');
      mode.className = 'input w100 mt8';
      mode.innerHTML = `<option value="show" ${sub.mode !== 'remove' ? 'selected' : ''}>Manter a pessoa (remover o fundo)</option><option value="remove" ${sub.mode === 'remove' ? 'selected' : ''}>Remover a pessoa (manter o fundo)</option>`;
      mode.addEventListener('change', () => { state.checkpoint('Modo do recorte'); sub.mode = mode.value; markLive(); });
      as.body.appendChild(mode);
      as.body.appendChild(fieldRow('Borda suave (px)', numberInput(sub.feather == null ? 6 : sub.feather, {
        min: 0, max: 40, step: 1,
        onBegin: () => begin('Suavizar borda da segmentação'),
        onChange: (v) => { sub.feather = Math.max(0, v); markLive(); },
      })));
      root.appendChild(as.sec);
    }

    if (clip.type === 'audio' || (clip.type === 'video' && media && media.hasAudio)) {
      const eqs = mkSection('Áudio — volume e equalização');
      const eqObj = clip.eq || (clip.eq = { low: 0, mid: 0, high: 0 });
      for (const [key, label] of [['low', 'Graves'], ['mid', 'Médios'], ['high', 'Agudos']]) {
        const path = `eq.${key}`;
        const getV = () => Number(keyframeValue(clip, path, state.playhead, Number(eqObj[key]) || 0));
        eqs.body.appendChild(paramRow(clip, path, label + ' (dB)', Number(eqObj[key]) || 0, { min: -24, max: 24, step: 0.5 }, (v) => {
          writeParam(clip, path, v, (x) => { eqObj[key] = x; });
          markLive();
        }, getV));
      }
      const note = document.createElement('div');
      note.className = 'hint';
      note.textContent = 'Dica: arraste um efeito de áudio da biblioteca para a timeline. Ele vale como uma camada e afeta todo o áudio abaixo.';
      eqs.body.appendChild(note);
      const addAudioFx = document.createElement('button');
      addAudioFx.className = 'btn tiny ghost mt8 w100';
      addAudioFx.textContent = '＋ Adicionar efeito de áudio neste clipe';
      addAudioFx.addEventListener('click', () => { ctx.setLeftTab && ctx.setLeftTab('effects'); });
      eqs.body.appendChild(addAudioFx);
      root.appendChild(eqs.sec);
    }

    if (clip.type === 'text') {
      const tx = mkSection('Texto');
      const text = clip.text || (clip.text = { templateId: 'text-neon', text: 'Texto', params: {} });
      const ta = document.createElement('textarea');
      ta.className = 'input';
      ta.rows = 3;
      ta.value = text.text || '';
      ta.addEventListener('focus', () => begin('Editar texto'));
      ta.addEventListener('input', () => { text.text = ta.value; markLive(); });
      const tf = document.createElement('label');
      tf.className = 'field';
      tf.innerHTML = '<span>Conteúdo</span>';
      tf.appendChild(ta);
      tx.body.appendChild(tf);
      const tmpl = registry.get(text.templateId);
      if (tmpl) {
        text.params = { ...registry.defaults(text.templateId, state), ...(text.params || {}) };
        text.params.text = text.text;
        const holder = { params: text.params, mods: text.mods || (text.mods = {}) };
        renderEffectParams(tx.body, text.templateId, holder, tmpl.name, clip, 'text.param');
      }
      root.appendChild(tx.sec);
    }

    if (clip.type === 'effect' || clip.type === 'lut') {
      const fx = mkSection(clip.type === 'lut' ? 'LUT' : 'Efeito');
      const list = clip.type === 'lut' ? registry.lut() : registry.video();
      const sel = document.createElement('select');
      sel.className = 'input w100';
      sel.innerHTML = list.sort((a, b) => a.name.localeCompare(b.name)).map((m) => `<option value="${m.id}" ${(clip.effectId || clip.lutId) === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('');
      sel.addEventListener('change', () => {
        state.checkpoint('Trocar efeito');
        if (clip.type === 'lut') clip.lutId = sel.value; else clip.effectId = sel.value;
        const mod = registry.get(sel.value);
        clip.params = registry.defaults(sel.value, state);
        clip.label = mod ? mod.name : sel.value;
        markLive();
        render();
      });
      const sf = document.createElement('label');
      sf.className = 'field';
      sf.innerHTML = '<span>Tipo</span>';
      sf.appendChild(sel);
      fx.body.appendChild(sf);
      const holder = { params: clip.params || (clip.params = {}), mods: clip.mods || (clip.mods = {}) };
      renderEffectParams(fx.body, clip.effectId || clip.lutId, holder, clip.label || '', clip, 'param');
      renderFacePicker(fx.body, clip, clip, clip.effectId);
      renderDetectAdjust(fx.body, clip, clip, clip.effectId);
      renderRegion(fx.body, clip, clip, clip.effectId);
      renderConditions(fx.body, clip, clip);
      renderScriptEditor(fx.body, clip);
      renderEffectSound(fx.body, clip.effectId);
      root.appendChild(fx.sec);
    }

    const actions = mkSection('Ações');
    const row = document.createElement('div');
    row.className = 'row gap wrap';
    const mk = (label, fn, cls = 'btn tiny') => {
      const b = document.createElement('button');
      b.className = cls; b.textContent = label; b.addEventListener('click', fn);
      row.appendChild(b);
    };
    mk('Dividir', () => { state.splitClip(clip.id, state.playhead); });
    mk('Duplicar', () => { state.duplicateClips([clip.id]); });
    mk('Copiar', () => { state.clipboard = { clips: state.selectedClips().map((c) => JSON.parse(JSON.stringify(c))), at: state.playhead }; showToast('Clipes copiados.', 'info'); });
    mk('Excluir', async () => {
      const ok = await confirmModal({ title: 'Excluir clipe', message: 'Excluir o clipe selecionado?', confirmLabel: 'Excluir', danger: true });
      if (ok) state.removeClips([clip.id]);
    }, 'btn tiny danger');
    actions.body.appendChild(row);
    if (media) {
      const info = document.createElement('div');
      info.className = 'hint mt8';
      info.innerHTML = `${escapeHtml(media.kind)} · ${media.width || '?'}×${media.height || '?'} · ${formatShort(media.duration || 0)}${media.source ? `<br>Fonte: ${escapeHtml(media.source.provider || '')} ${escapeHtml(media.source.author || '')} · ${escapeHtml(media.source.license || '')}` : ''}`;
      actions.body.appendChild(info);

    }
    root.appendChild(actions.sec);
  }

  function renderEffectsTab(clip) {
    renderTransitionEditor(clip);
    if (clip.type === 'effect' || clip.type === 'lut') {
      const s = mkSection('Parâmetros do efeito');
      const holder = { params: clip.params || (clip.params = {}), mods: clip.mods || (clip.mods = {}) };
      renderEffectParams(s.body, clip.effectId || clip.lutId, holder, clip.label || '', clip, 'param');
      renderFacePicker(s.body, clip, clip, clip.effectId);
      renderDetectAdjust(s.body, clip, clip, clip.effectId);
      renderRegion(s.body, clip, clip, clip.effectId);
      renderConditions(s.body, clip, clip);
      renderScriptEditor(s.body, clip);
      renderEffectSound(s.body, clip.effectId);
      root.appendChild(s.sec);
      return;
    }
    if (clip.type === 'text') {
      const s = mkSection('Efeitos do texto');
      const text = clip.text || (clip.text = { templateId: 'text-neon', text: 'Texto', params: {} });
      const holder = { params: text.params || (text.params = {}), mods: text.mods || (text.mods = {}) };
      renderEffectParams(s.body, text.templateId, holder, 'Texto', clip, 'text.param');
      root.appendChild(s.sec);
      return;
    }
    const isAudio = clip.type === 'audio';
    const s = mkSection(isAudio ? 'Efeitos de áudio' : 'Efeitos de vídeo');
    const refs = isAudio ? (clip.audioFx || []) : (clip.effects || []);
    if (!refs.length) {
      const e = document.createElement('div');
      e.className = 'hint';
      e.textContent = 'Nenhum efeito. Escolha um abaixo ou arraste da biblioteca de efeitos.';
      s.body.appendChild(e);
    }
    for (const ref of refs) effectRow(s.body, ref, clip, isAudio ? 'audio' : 'video');
    addEffectSelect(s.body, clip);
    root.appendChild(s.sec);
    if (!isAudio) {
      const add = mkSection('Efeitos em faixa');
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = 'Efeitos de faixa (FX) afetam todas as camadas abaixo. Arraste um efeito para uma faixa FX na timeline.';
      add.body.appendChild(hint);
      const btn = document.createElement('button');
      btn.className = 'btn tiny ghost mt8';
      btn.textContent = 'Adicionar efeito no playhead';
      btn.addEventListener('click', () => { ctx.setLeftTab && ctx.setLeftTab('effects'); });
      add.body.appendChild(btn);
      root.appendChild(add.sec);
    }
  }

  function trackingSummary(clip) {
    const cfgs = [];
    if (clip.tracking) cfgs.push({ owner: clip, cfg: clip.tracking, label: 'Efeito da faixa' });
    for (const ref of clip.effects || []) {
      if (ref.tracking) cfgs.push({ owner: ref, cfg: ref.tracking, label: registry.get(ref.effectId)?.name || ref.effectId });
    }
    if (!cfgs.length) return null;
    const s = mkSection('Configuração de rastreio');
    for (const item of cfgs) {
      const card = document.createElement('div');
      card.className = 'fx-row open';
      const head = document.createElement('div');
      head.className = 'fx-head';
      head.innerHTML = `<span class="fx-name">${escapeHtml(item.label)}</span><span class="badge">${escapeHtml(item.cfg.type || '?')}</span>`;
      card.appendChild(head);
      const body = document.createElement('div');
      body.className = 'fx-body';
      const type = document.createElement('select');
      type.className = 'input w100';
      type.innerHTML = [['face', 'Rosto 3D (MediaPipe + Jeeliz)'], ['hand', 'Mão (MediaPipe)'], ['pose', 'Pose (MediaPipe)'], ['skin', 'Pele']].map(([v, l]) => `<option value="${v}" ${item.cfg.type === v ? 'selected' : ''}>${l}</option>`).join('');
      type.addEventListener('change', () => {
        state.checkpoint('Alterar detector');
        item.cfg.type = type.value;
        state.markChanged('clips:changed');
        ctx.tracking.ensureForEffect(clip);
        render();
      });
      body.appendChild(fieldRow('Detector', type));
      const info = document.createElement('div');
      info.className = 'hint';
      info.textContent = 'Deteção ao vivo nos 478 landmarks do MediaPipe; a pose 3D da cabeça vem do Jeeliz.';
      body.appendChild(info);
      const open = document.createElement('button');
      open.className = 'btn tiny ghost mt8';
      open.textContent = 'Abrir painel de rastreio';
      open.addEventListener('click', () => ctx.setLeftTab && ctx.setLeftTab('tracking'));
      body.appendChild(open);
      card.appendChild(body);
      s.body.appendChild(card);
    }
    return s.sec;
  }

  function renderTrackingTab(clip) {
    const summary = trackingSummary(clip);
    if (summary) root.appendChild(summary);
    else {
      const s = mkSection('Rastreio');
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = 'Este clipe não tem rastreio. Use o painel "Rastreio" à esquerda para detectar rostos, pose ou pele com MediaPipe.';
      s.body.appendChild(hint);
      const btn = document.createElement('button');
      btn.className = 'btn primary mt8';
      btn.textContent = 'Abrir painel de rastreio';
      btn.addEventListener('click', () => ctx.setLeftTab && ctx.setLeftTab('tracking'));
      s.body.appendChild(btn);
      root.appendChild(s.sec);
    }
  }

  function render() {
    root.innerHTML = '';
    const clips = state.selectedClips();
    if (!clips.length) {
      if (tab === 'props') renderProject();
      else root.innerHTML = `<div class="insp-empty">Selecione um clipe para ver ${tab === 'fx' ? 'efeitos' : 'rastreio'}.</div>`;
      return;
    }
    if (clips.length > 1 && tab === 'props') { renderMultiple(clips); return; }
    const clip = state.primaryClip() || clips[0];
    if (!clip) return;
    if (tab === 'props') renderClip(clip);
    else if (tab === 'fx') renderEffectsTab(clip);
    else if (tab === 'track') renderTrackingTab(clip);
  }

  bus.on('selection', () => render());
  bus.on('tracks:changed', () => scheduleRender(30));
  bus.on('effects:loaded', () => render());
  bus.on('project:changed', () => scheduleRender(30));
  bus.on('clips:changed', () => {
    if (root.contains(document.activeElement)) return;
    scheduleRender(120);
  });
  bus.on('tracking:analyzed', () => scheduleRender(50));
  bus.on('playback:ended', () => {});
  render();
  ctx.inspector = { render, setTab: (t) => { tab = t; render(); } };
}
