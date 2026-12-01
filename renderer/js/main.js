import { bus } from './core/bus.js';
import { $, $$, clamp, uid, clone } from './core/util.js';
import { EditorState } from './state.js';
import { EffectRegistry } from './engine/effects.js';
import { MediaPool } from './engine/mediapool.js';
import { AudioEngine } from './engine/audio.js';
import { TrackingService } from './engine/tracking.js';
import { initAutoCatalog } from './engine/catalog.js';
import { Compositor } from './engine/compositor.js';
import { Player } from './engine/player.js';
import { initToasts, showToast } from './ui/toast.js';
import { initHoverPreview } from './ui/hoverpreview.js';
import { initTransport } from './ui/transport.js';
import { initTimeline } from './ui/timeline.js';
import { initToolbar } from './ui/toolbar.js';
import { initLibrary } from './ui/library.js';
import { initEffectsPanel } from './ui/effectsPanel.js';
import { initTextPanel } from './ui/textPanel.js';
import { initTrackingPanel } from './ui/trackingPanel.js';
import { initInspector } from './ui/inspector.js';
import { initSearch } from './ui/search.js';
import { initExportModal } from './ui/exportModal.js';
import { initSettingsModal } from './ui/settingsModal.js';
import { initRecordModal } from './ui/recordModal.js';
import { initAiVideoModal } from './ui/aiVideoModal.js';
import { initEffectCreator } from './ui/effectCreator.js';
import { initHelpModal } from './ui/helpModal.js';
import { addMediaClip, nextFreeStart } from './ui/actions.js';
import { evaluateConditions, metricsFromRects, CONDITION_TYPES } from './engine/conditions.js';
import { installFX3D } from './engine/fx3d.js';
import { installChaosFX } from './engine/chaos-fx.js';
import { installTextEngine } from './engine/text-engine.js';
import { renderFrames, encodeWav } from './engine/offline.js';

function kindOf(clip) {
  if (!clip) return 'video';
  if (clip.type === 'audio') return 'audio';
  if (clip.type === 'effect') return 'effect';
  if (clip.type === 'lut') return 'lut';
  return 'video';
}

function fatal(message) {
  const root = document.getElementById('modalRoot') || document.body;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:24px;z-index:9999;background:#160b0e;color:#ffd9d9;border:1px solid #6b1d24;border-radius:12px;padding:18px;overflow:auto;font-family:Consolas,monospace;font-size:12px;white-space:pre-wrap';
  box.textContent = 'VortexCut falhou ao iniciar:\n\n' + message;
  root.appendChild(box);
}

async function boot() {
  installFX3D();
  installChaosFX();
  installTextEngine();
  const api = window.api;
  if (!api) throw new Error('Preload não carregado (window.api ausente).');
  const init = await api.init();
  const project = init.project || (await api.project.new('Sem título'));
  if (!init.project) init.project = project;

  const state = new EditorState(project, init.settings || {});
  state.snap = init.settings && init.settings.ui ? init.settings.ui.snap !== false : true;
  state.zoom = clamp(Number(init.settings && init.settings.ui && init.settings.ui.timelineZoom) || 90, 12, 420);

  const registry = new EffectRegistry(api, init);
  await registry.load();

  const pool = new MediaPool(state);
  pool.onError = (media) => showToast(`Não foi possível carregar "${media.name}".`, 'error');
  // Um quadro novo é necessário quando imagem/vídeo termina de carregar ou
  // faz seek (o player só redesenha quando algo mudou).
  pool.onReady = () => { try { player.invalidate(); } catch (e) { /* player ainda não criado */ } };
  const audio = new AudioEngine(state, registry);
  const tracking = new TrackingService(api, state, registry, pool, init);
  const compositor = new Compositor($('#previewCanvas'), $('#overlayCanvas'), state, registry, pool, audio, tracking);
  tracking._compositor = compositor;
  const player = new Player(state, compositor, audio, pool, tracking);
  compositor.onMaskReady = () => { try { player.invalidate(); } catch (e) { /* noop */ } };

  state.quality = (init.settings && init.settings.preview && init.settings.preview.quality) || '540p';
  player.quality = state.quality;
  player.playbackQuality = (init.settings && init.settings.preview && init.settings.preview.playbackQuality) || '480p';
  state.masterVolume = (init.settings && init.settings.audio && init.settings.audio.masterVolume) || 1;

  const ctx = { api, init, state, registry, pool, audio, tracking, compositor, player, bus, beginProjectSwitch };
  ctx.renderFrames = (opts) => renderFrames(ctx, opts);
  ctx.encodeWav = encodeWav;
  const catalog = initAutoCatalog(ctx);
  ctx.catalog = catalog;

  player.init($('#previewCanvas'));
  player.setAutoQuality(!(init.settings && init.settings.preview && init.settings.preview.autoQuality === false));
  player.loop = false;
  audio.setVolume(state.masterVolume);

  initToasts();
  initHoverPreview();

  function setLeftTab(name) {
    for (const t of $$('#leftTabs .tab')) t.classList.toggle('active', t.dataset.tab === name);
    for (const p of $$('#leftPanel .pane')) p.classList.toggle('active', p.id === 'pane-' + name);
    try { api.settings.set('ui.leftTab', name); } catch (e) { /* noop */ }
  }
  ctx.setLeftTab = setLeftTab;
  for (const t of $$('#leftTabs .tab')) t.addEventListener('click', () => setLeftTab(t.dataset.tab));

  initTransport(ctx);
  initTimeline(ctx);
  initLibrary(ctx);
  initEffectsPanel(ctx);
  initTextPanel(ctx);
  initTrackingPanel(ctx);
  initInspector(ctx);
  initSearch(ctx);
  initToolbar(ctx);
  initExportModal(ctx);
  initSettingsModal(ctx);
  initRecordModal(ctx);
  initAiVideoModal(ctx);
  initEffectCreator(ctx);
  initHelpModal(ctx);

  /* ---------------- manter o preview vivo ---------------- */
  // Qualquer mudança (inclusive arrastar clipes) sincroniza a mídia do
  // playhead e pede um quadro novo. Sem isso o canvas podia ficar preto
  // até o usuário apertar play.
  let warmRaf = 0;
  function warmPreview() {
    if (warmRaf) return;
    warmRaf = requestAnimationFrame(() => {
      warmRaf = 0;
      try { pool.sync(state.playhead, state.playing && !player.pending); } catch (e) { /* noop */ }
      try { player.invalidate(); } catch (e) { /* noop */ }
    });
  }
  bus.on('clips:changed', warmPreview);
  bus.on('project:changed', warmPreview);
  bus.on('media:changed', warmPreview);
  bus.on('tracks:changed', warmPreview);

  // Ao trocar de projeto a janela é recarregada. Sem esta trava, o evento
  // `beforeunload` salvava o projeto ANTIGO por cima do projeto recém-criado.
  let suppressUnloadSave = false;
  function beginProjectSwitch() {
    suppressUnloadSave = true;
    state.dirty = false;
    state.selection.clear();
    state.primaryClipId = null;
  }

  /* ---------------- menu nativo ---------------- */
  async function handleMenuAction(msg) {
    if (!msg || !msg.action) return;
    switch (msg.action) {
      case 'new': ctx.toolbar.newProject(); return;
      case 'open': ctx.toolbar.openProject(); return;
      case 'openRecent':
        try {
          // Salva o estado atual antes de trocar de projeto.
          if (state.dirty) await api.project.save(state.serialize());
          beginProjectSwitch();
          await api.project.openPath(msg.file);
          location.reload();
        } catch (e) { showToast('Falha ao abrir: ' + e.message, 'error', 6000); }
        return;
      case 'save': ctx.toolbar.save(); return;
      case 'saveAs': ctx.toolbar.save({ as: true }); return;
      case 'autosaveNow': ctx.autosave.saveNow(true); return;
      case 'export': ctx.openExport(); return;
      case 'record': ctx.openRecord(); return;
      case 'undo': state.undo(); return;
      case 'redo': state.redo(); return;
      case 'cut': cutSelection(); return;
      case 'copy': copySelection(); return;
      case 'paste': pasteClipboard(); return;
      case 'duplicate': duplicateSelection(); return;
      case 'delete': if (state.selection.size) state.removeClips([...state.selection]); return;
      case 'selectAll': selectAllClips(); return;
      case 'marker': state.addMarker(state.playhead, `Marcador ${(state.project.markers || []).length + 1}`); return;
      case 'split': ctx.timeline.splitAtPlayhead(); return;
      case 'playPause': player.toggle(); return;
      case 'stop': player.pause(); player.seek(0); return;
      case 'viewerProgram': ctx.setViewer('program'); return;
      case 'viewerSource': ctx.setViewer('source'); return;
      case 'goStart': player.seek(0); return;
      case 'goEnd': player.seek(state.projectDuration()); return;
      case 'settings': ctx.openSettings(); return;
      case 'help': ctx.openHelp(); return;
      case 'effectDocs': if (ctx.openEffectDocs) ctx.openEffectDocs(); return;
      default: return;
    }
  }
  api.on('menu:action', handleMenuAction);

  /* ---------------- clipboard ---------------- */
  function copySelection() {
    const clips = state.selectedClips();
    if (!clips.length) { showToast('Selecione um clipe para copiar.', 'warn', 1600); return; }
    const base = Math.min(...clips.map((c) => c.start));
    state.clipboard = {
      base,
      clips: clips.map((c) => {
        const t = state.clipTrack(c.id);
        const obj = clone(c);
        obj._trackType = t ? t.type : kindOf(c);
        obj._trackIndex = t ? state.project.tracks.filter((x) => x.type === t.type).indexOf(t) : 0;
        return obj;
      }),
    };
    showToast(`${clips.length} clipe(s) copiado(s).`, 'info', 1800);
  }

  function cutSelection() {
    const clips = state.selectedClips();
    if (!clips.length) return;
    copySelection();
    state.removeClips(clips.map((c) => c.id));
  }

  function pasteClipboard() {
    const cb = state.clipboard;
    if (!cb || !cb.clips || !cb.clips.length) { showToast('Nada para colar.', 'warn', 1600); return; }
    state.checkpoint('Colar clipes');
    const at = state.playhead;
    const created = [];
    for (const src of cb.clips) {
      const kind = src._trackType || kindOf(src);
      const tracks = state.project.tracks.filter((t) => t.type === kind && !t.locked);
      if (!tracks.length) continue;
      const target = tracks[Math.min(src._trackIndex || 0, tracks.length - 1)] || tracks[0];
      const copy = clone(src);
      delete copy._trackType;
      delete copy._trackIndex;
      copy.id = uid('clip');
      copy.effects = (copy.effects || []).map((e) => ({ ...e, id: uid('fx') }));
      copy.audioFx = (copy.audioFx || []).map((e) => ({ ...e, id: uid('fx') }));
      copy.start = nextFreeStart(target, Math.max(0, at + (src.start - cb.base)), copy.duration);
      target.clips.push(copy);
      target.clips.sort((a, b) => a.start - b.start);
      created.push(copy);
    }
    if (!created.length) { showToast('Sem faixa compatível para colar.', 'warn'); return; }
    state.selection = new Set(created.map((c) => c.id));
    state.primaryClipId = created[created.length - 1].id;
    state.markChanged('clips:changed');
    bus.emit('selection', {});
    showToast(`${created.length} clipe(s) colado(s).`, 'success');
  }

  function duplicateSelection() {
    if (!state.selection.size) { showToast('Nada selecionado para duplicar.', 'warn', 1600); return; }
    state.duplicateClips([...state.selection]);
    showToast('Seleção duplicada.', 'success', 1600);
  }

  function selectAllClips() {
    state.selectMany(state.clips().map((c) => c.id));
  }

  function zoomBy(factor) {
    state.zoom = clamp(state.zoom * factor, 12, 420);
    ctx.timeline.render();
    try { api.settings.set('ui.timelineZoom', state.zoom); } catch (e) { /* noop */ }
  }

  Object.assign(ctx, { copySelection, cutSelection, pasteClipboard, duplicateSelection, selectAllClips, zoomBy });

  /* ---------------- keyboard ---------------- */
  function isTyping(target) {
    return !!(target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]'));
  }

  function modalOpen() { return !!document.querySelector('.modal-backdrop'); }

  // Espaço = play/pause. Roda na fase de CAPTURA para o botão/div que estiver
  // com foco não receber o "clique" do espaço (antes o espaço acionava o
  // último elemento focado em vez de dar play).
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.key !== ' ') return;
    if (isTyping(e.target) || modalOpen()) return;
    const active = document.activeElement;
    e.preventDefault();
    e.stopPropagation();
    if (active && active !== document.body && typeof active.blur === 'function') active.blur();
    player.toggle();
  }, true);

  window.addEventListener('keydown', (e) => {
    if (isTyping(e.target)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key;
    const k = key.length === 1 ? key.toLowerCase() : key;

    if (key === 'Escape') {
      if (modalOpen()) return;
      const ctxMenu = $('#contextMenu');
      if (ctxMenu && !ctxMenu.classList.contains('hidden')) return;
      state.select(null);
      return;
    }
    if (modalOpen()) return;

    if (ctrl) {
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) state.redo(); else state.undo(); return; }
      if (k === 'y') { e.preventDefault(); state.redo(); return; }
      if (k === 'c') { e.preventDefault(); copySelection(); return; }
      if (k === 'x') { e.preventDefault(); cutSelection(); return; }
      if (k === 'v') { e.preventDefault(); pasteClipboard(); return; }
      if (k === 'd') { e.preventDefault(); duplicateSelection(); return; }
      if (k === 'a') { e.preventDefault(); selectAllClips(); return; }
      if (k === 's') { e.preventDefault(); ctx.toolbar.save({ as: e.shiftKey }); return; }
      if (k === 'e') { e.preventDefault(); ctx.openExport(); return; }
      if (k === 'o') { e.preventDefault(); ctx.toolbar.openProject(); return; }
      if (k === 'n') { e.preventDefault(); ctx.toolbar.newProject(); return; }
      return;
    }

    if (key === 'ArrowLeft') { e.preventDefault(); if (e.shiftKey) player.seek(state.playhead - 1); else player.stepFrame(-1); return; }
    if (key === 'ArrowRight') { e.preventDefault(); if (e.shiftKey) player.seek(state.playhead + 1); else player.stepFrame(1); return; }
    if (key === 'ArrowUp') {
      e.preventDefault();
      const sel = state.primaryClip();
      if (sel) {
        const idx = state.project.tracks.indexOf(state.clipTrack(sel.id));
        const kind = kindOf(sel);
        for (let i = idx - 1; i >= 0; i--) {
          if (state.project.tracks[i].type === kind && !state.project.tracks[i].locked) { state.moveClip(sel.id, state.project.tracks[i].id, sel.start); break; }
        }
      }
      return;
    }
    if (key === 'ArrowDown') {
      e.preventDefault();
      const sel = state.primaryClip();
      if (sel) {
        const tracks = state.project.tracks;
        const idx = tracks.indexOf(state.clipTrack(sel.id));
        const kind = kindOf(sel);
        for (let i = idx + 1; i < tracks.length; i++) {
          if (tracks[i].type === kind && !tracks[i].locked) { state.moveClip(sel.id, tracks[i].id, sel.start); break; }
        }
      }
      return;
    }
    if (key === 'Home') { e.preventDefault(); player.seek(0); return; }
    if (key === 'End') { e.preventDefault(); player.seek(state.projectDuration()); return; }
    if (key === 'Delete' || key === 'Backspace') {
      if (state.selection.size) { e.preventDefault(); state.removeClips([...state.selection]); }
      return;
    }
    if (k === 's') { e.preventDefault(); ctx.timeline.splitAtPlayhead(); return; }
    if (k === 'v') { state.tool = 'select'; ctx.timeline.render(); return; }
    if (k === 'c') { state.tool = state.tool === 'razor' ? 'select' : 'razor'; ctx.timeline.render(); return; }
    if (k === 'f') { e.preventDefault(); ctx.timeline.fitZoom(); return; }
    if (k === 'm') { e.preventDefault(); state.addMarker(state.playhead, `Marcador ${(state.project.markers || []).length + 1}`); showToast('Marcador adicionado.', 'success', 1500); return; }
    if (k === 'i') { ctx.transport.markIn(); return; }
    if (k === 'o') { ctx.transport.markOut(); return; }
    if (k === 'r') { e.preventDefault(); ctx.openRecord(); return; }
    if (key === '+' || key === '=') { e.preventDefault(); zoomBy(1.2); return; }
    if (key === '-') { e.preventDefault(); zoomBy(1 / 1.2); return; }
    if (key === '?') { e.preventDefault(); ctx.openHelp(); return; }
  });

  /* ---------------- global drag & drop ---------------- */
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault();
  });
  window.addEventListener('drop', async (e) => {
    if (e.defaultPrevented) return;
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    if (e.target.closest && e.target.closest('#trackList')) return;
    e.preventDefault();
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
    if (!paths.length) return;
    try {
      const items = await api.media.importPaths(paths);
      for (const item of items || []) state.upsertMedia(item);
      if (items && items.length) {
        showToast(`${items.length} arquivo(s) importado(s) para a biblioteca.`, 'success');
        setLeftTab('media');
      }
    } catch (err) { showToast('Falha ao importar: ' + err.message, 'error', 6000); }
  });

  /* ---------------- timeline resize ---------------- */
  const resizer = $('#timelineResizer');
  resizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--timeline-h')) || 302;
    const move = (ev) => {
      const h = clamp(startH - (ev.clientY - startY), 150, window.innerHeight * 0.72);
      document.documentElement.style.setProperty('--timeline-h', h + 'px');
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      player.invalidate();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
  });

  /* ---------------- misc ---------------- */
  api.on('project:loaded', () => {
    state.dirty = false;
  });

  window.addEventListener('beforeunload', () => {
    if (suppressUnloadSave) return;
    try { api.project.save(state.serialize()); } catch (e) { /* noop */ }
  });

  const settingsTab = init.settings && init.settings.ui && init.settings.ui.leftTab;
  if (settingsTab) setLeftTab(settingsTab);

  bus.emit('effects:loaded', { count: registry.modules.size, errors: registry.errors });
  bus.emit('media:changed', {});
  bus.emit('state', {});

  window.__vcut = {
    ready: true,
    api,
    init,
    state,
    registry,
    pool,
    audio,
    tracking,
    catalog,
    compositor,
    player,
    conditions: { evaluateConditions, metricsFromRects, CONDITION_TYPES },
    ctx,
    copySelection,
    cutSelection,
    pasteClipboard,
    duplicateSelection,
    selectAllClips,
    addMediaClip: (mediaId, start, opts) => addMediaClip(ctx, state.media(mediaId), start == null ? state.playhead : start, null, opts || { useRange: true }),
    version: init.versions && init.versions.app,
  };
  console.log(`[VortexCut] pronto · ${registry.modules.size} efeitos · ${state.project.tracks.length} faixas`);
}

boot().catch((e) => {
  console.error('[boot]', e);
  fatal(String((e && e.stack) || e));
});
