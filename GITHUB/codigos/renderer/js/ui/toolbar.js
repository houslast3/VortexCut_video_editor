import { bus } from '../core/bus.js';
import { $, clamp, formatShort } from '../core/util.js';
import { showToast } from './toast.js';
import { confirmModal, promptModal } from './modal.js';

export function initToolbar(ctx) {
  const { api, state } = ctx;
  const nameInput = $('#projectName');
  const dirtyDot = $('#dirtyDot');
  const stats = $('#statsBadge');
  nameInput.value = state.project.name || 'Sem título';

  const autosave = {
    enabled: !(state.settings && state.settings.autosave && state.settings.autosave.enabled === false),
    seconds: clamp(Number(state.settings && state.settings.autosave && state.settings.autosave.seconds) || 60, 5, 3600),
  };

  const refreshDirty = () => {
    dirtyDot.classList.toggle('on', !!state.dirty);
    dirtyDot.title = `${state.dirty ? 'Alterações não salvas' : 'Salvo'} · salvamento automático ${autosave.enabled ? `a cada ${autosave.seconds}s` : 'desativado'}`;
    document.title = `${state.dirty ? '• ' : ''}${state.project.name || 'Sem título'} — VortexCut Studio`;
  };
  const refreshStats = () => {
    const clips = state.clips();
    const v = clips.filter((c) => c.type === 'video' || c.type === 'text').length;
    const a = clips.filter((c) => c.type === 'audio').length;
    const fx = clips.filter((c) => c.type === 'effect' || c.type === 'lut').length;
    stats.textContent = `${v}V · ${a}A · ${fx}FX · ${formatShort(state.projectDuration())}`;
  };
  bus.on('state', () => { refreshDirty(); refreshStats(); });
  bus.on('clips:changed', refreshStats);
  bus.on('tracks:changed', refreshStats);
  refreshDirty();
  refreshStats();

  nameInput.addEventListener('input', () => {
    state.project.name = nameInput.value;
    state.dirty = true;
    refreshDirty();
    bus.emit('autosave:schedule', {});
  });
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') nameInput.blur(); });

  async function save({ as = false } = {}) {
    try {
      state.project.name = nameInput.value || 'Sem título';
      const result = as
        ? await api.project.saveAs(state.serialize())
        : await api.project.save(state.serialize());
      if (result) {
        state.dirty = false;
        refreshDirty();
        showToast(as ? 'Projeto salvo como novo arquivo.' : 'Projeto salvo.', 'success');
      }
    } catch (e) {
      showToast('Falha ao salvar: ' + e.message, 'error', 6000);
    }
  }

  async function newProject() {
    if (state.dirty) {
      const ok = await confirmModal({
        title: 'Novo projeto',
        message: 'Há alterações não salvas. Criar um novo projeto mesmo assim?',
        confirmLabel: 'Criar novo',
      });
      if (!ok) return;
    }
    const name = await promptModal({ title: 'Novo projeto', label: 'Nome do projeto', value: 'Novo projeto', confirmLabel: 'Criar' });
    if (name == null) return;
    try {
      await api.project.new(name || 'Sem título');
      if (ctx.beginProjectSwitch) ctx.beginProjectSwitch();
      location.reload();
    } catch (e) { showToast('Falha ao criar projeto: ' + e.message, 'error'); }
  }

  async function openProject() {
    if (state.dirty) {
      const ok = await confirmModal({
        title: 'Abrir projeto',
        message: 'Há alterações não salvas. Abrir outro projeto mesmo assim?',
        confirmLabel: 'Abrir',
      });
      if (!ok) return;
    }
    try {
      const p = await api.project.open();
      if (p) {
        if (ctx.beginProjectSwitch) ctx.beginProjectSwitch();
        location.reload();
      }
    } catch (e) { showToast('Falha ao abrir: ' + e.message, 'error'); }
  }

  $('#btnNew').addEventListener('click', newProject);
  $('#btnOpen').addEventListener('click', openProject);
  $('#btnSave').addEventListener('click', () => save());
  $('#btnSave').addEventListener('contextmenu', (e) => { e.preventDefault(); save({ as: true }); });
  $('#btnUndo').addEventListener('click', () => state.undo());
  $('#btnRedo').addEventListener('click', () => state.redo());
  $('#btnExport').addEventListener('click', () => ctx.openExport && ctx.openExport());
  $('#btnSettings').addEventListener('click', () => ctx.openSettings && ctx.openSettings());
  $('#btnHelp').addEventListener('click', () => ctx.openHelp && ctx.openHelp());
  $('#btnRecord').addEventListener('click', () => ctx.openRecord && ctx.openRecord());
  const aiBtn = $('#btnAiVideo');
  if (aiBtn) aiBtn.addEventListener('click', () => ctx.openAiVideo && ctx.openAiVideo());

  let autosaveTimer = null;
  let autosaveRunning = false;

  async function autosaveNow(force = false) {
    if (autosaveRunning) return false;
    if (!force && !state.dirty) return false;
    autosaveRunning = true;
    try {
      state.project.name = nameInput.value || state.project.name || 'Sem título';
      await api.project.save(state.serialize());
      state.dirty = false;
      state.lastSavedAt = Date.now();
      refreshDirty();
      bus.emit('autosave:done', { at: state.lastSavedAt });
      return true;
    } catch (e) {
      console.warn('[autosave]', e.message);
      return false;
    } finally {
      autosaveRunning = false;
    }
  }

  function restartAutosave() {
    clearInterval(autosaveTimer);
    autosaveTimer = null;
    if (!autosave.enabled) return;
    autosaveTimer = setInterval(() => { autosaveNow(false); }, autosave.seconds * 1000);
  }

  function setAutosaveConfig(cfg = {}) {
    if (cfg.enabled != null) autosave.enabled = !!cfg.enabled;
    if (cfg.seconds != null) autosave.seconds = clamp(Number(cfg.seconds) || 60, 5, 3600);
    restartAutosave();
    refreshDirty();
  }

  bus.on('autosave:schedule', refreshDirty);
  bus.on('autosave:done', () => { state.lastSavedAt = Date.now(); refreshDirty(); });
  restartAutosave();

  api.on('project:saved', ({ file }) => {
    if (autosaveRunning) return;
    if (file) showToast('Salvo: ' + file.split(/[\\/]/).pop(), 'info', 1800);
  });
  api.on('project:loaded', () => {
    state.dirty = false;
    refreshDirty();
  });

  // O salvamento de saída fica em main.js e respeita a troca de projeto.

  ctx.toolbar = { save, newProject, openProject };
  ctx.autosave = {
    saveNow: autosaveNow,
    setConfig: setAutosaveConfig,
    get seconds() { return autosave.seconds; },
    get enabled() { return autosave.enabled; },
  };
}
