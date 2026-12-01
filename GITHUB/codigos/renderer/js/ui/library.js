import { bus } from '../core/bus.js';
import { $, escapeHtml, formatShort } from '../core/util.js';
import { showToast } from './toast.js';
import { confirmModal } from './modal.js';
import { showContextMenu } from './contextmenu.js';
import { attachHoverPreview } from './hoverpreview.js';
import { addMediaClip } from './actions.js';

export function initLibrary(ctx) {
  const { api, state } = ctx;
  const grid = $('#mediaGrid');
  const count = $('#mediaCount');
  const search = $('#mediaSearch');
  const filter = $('#mediaFilter');
  const importBtn = $('#btnImport');
  const cleanBtn = $('#btnCleanCache');
  const bulkBar = $('#mediaBulkBar');
  const bulkCount = $('#mediaBulkCount');
  const bulkMute = $('#btnMediaMute');
  const bulkDelete = $('#btnMediaDelete');
  const bulkClear = $('#btnMediaClear');
  const bulkSelectAll = $('#btnMediaSelectAll');

  /** Seleção múltipla da biblioteca (Ctrl/Shift+clique). */
  let selected = new Set();
  let lastClicked = null;

  const selectedMedia = () => [...selected].map((id) => state.media(id)).filter(Boolean);
  const allMuted = (list) => list.length > 0 && list.every((m) => !!m.muted);

  function updateBulkBar() {
    const list = selectedMedia();
    bulkBar.classList.toggle('has-selection', list.length > 0);
    bulkCount.textContent = list.length ? `${list.length} selecionada(s)` : '';
    if (bulkMute) {
      bulkMute.textContent = allMuted(list) ? '🔊 Com áudio' : '🔇 Silenciar';
      bulkMute.disabled = !list.length;
    }
    if (bulkDelete) bulkDelete.disabled = !list.length;
    if (bulkClear) bulkClear.disabled = !list.length;
  }

  function updateSelectionUI() {
    for (const card of grid.querySelectorAll('.media-card')) {
      card.classList.toggle('multi-selected', selected.has(card.dataset.mediaId));
    }
    updateBulkBar();
  }

  function selectOnly(id) {
    selected = new Set(id ? [id] : []);
    lastClicked = id || null;
    updateSelectionUI();
  }

  function toggleSelected(id) {
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    lastClicked = id;
    updateSelectionUI();
  }

  function selectRange(id, list = filtered()) {
    const ids = list.map((m) => m.id);
    const a = lastClicked ? ids.indexOf(lastClicked) : -1;
    const b = ids.indexOf(id);
    if (a < 0 || b < 0) { selectOnly(id); return; }
    const [from, to] = a <= b ? [a, b] : [b, a];
    selected = new Set(ids.slice(from, to + 1));
    updateSelectionUI();
  }

  /** Mídia baixada da internet (gravações locais não contam como download). */
  const isDownloaded = (m) => !!(m && m.source && m.source.provider && m.source.provider !== 'record');

  const filtered = () => {
    const q = search.value.trim().toLowerCase();
    const f = filter.value;
    return state.project.media.filter((m) => {
      if (q && !String(m.name || '').toLowerCase().includes(q) && !String((m.tags || []).join(' ')).toLowerCase().includes(q)) return false;
      if (f === 'video' || f === 'image' || f === 'audio') return m.kind === f || (f === 'image' && m.kind === 'gif');
      if (f === 'downloaded') return isDownloaded(m);
      if (f === 'used') return state.mediaUsed(m.id);
      if (f === 'unused') return !state.mediaUsed(m.id);
      return true;
    });
  };

  const hoverItem = (m) => {
    const marked = state.rangeFor(m.id);
    return {
      type: m.kind,
      title: m.name,
      preview: m.kind === 'audio' ? m.audioUrl || m.src : m.src,
      thumb: m.thumbUrl,
      duration: Math.max(Number(m.duration) || 0, marked ? marked.out : 0, 0.1),
      range: marked,
      onRangeChange: (a, o) => state.setMediaRange(m.id, a, o),
      onAddRange: () => {
        addMediaClip(ctx, m, state.playhead, null, { useRange: true });
        bus.emit('toast', { message: `Intervalo de "${m.name}" adicionado na timeline.`, kind: 'success' });
      },
    };
  };

  function render() {
    const list = filtered();
    count.textContent = `${list.length} de ${state.project.media.length} itens`;
    // Mantém apenas seleções que ainda existem.
    const alive = new Set(state.project.media.map((m) => m.id));
    for (const id of [...selected]) if (!alive.has(id)) selected.delete(id);
    if (lastClicked && !alive.has(lastClicked)) lastClicked = null;
    grid.innerHTML = '';
    if (!list.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">Nenhuma mídia. Clique em Importar ou busque em "Buscar".</div>`;
      updateBulkBar();
      return;
    }
    for (const m of list) {
      const card = document.createElement('div');
      card.className = 'media-card'
        + (state.sourceMediaId === m.id ? ' selected' : '')
        + (selected.has(m.id) ? ' multi-selected' : '')
        + (m.muted ? ' muted' : '');
      card.draggable = true;
      card.dataset.mediaId = m.id;
      const used = state.mediaUsed(m.id);
      if (used) card.classList.add('used');
      const marked = state.rangeFor(m.id);
      const thumb = m.kind === 'audio'
        ? `<div class="audio-art">${m.thumbUrl ? `<img src="${escapeHtml(m.thumbUrl)}" alt="" style="width:100%;height:100%;object-fit:cover;opacity:.85" />` : '♫'}</div>`
        : `<img src="${escapeHtml(m.thumbUrl || '')}" alt="" loading="lazy" />`;
      const dur = Number(m.duration) || 0;
      card.innerHTML = `
        <div class="media-thumb">
          ${thumb}
          <span class="media-badge ${m.kind}">${m.kind === 'gif' ? 'GIF' : m.kind}</span>
          ${dur > 0 ? `<span class="media-dur">${formatShort(dur)}</span>` : ''}
          ${marked ? `<span class="media-range" title="Intervalo marcado">${formatShort(marked.in)}–${formatShort(marked.out)}</span>` : ''}
          ${m.muted ? '<span class="media-muted" title="Áudio silenciado">🔇</span>' : ''}
          ${isDownloaded(m) ? `<span class="media-dl" title="Baixado — fica salvo em Meus baixados">●</span>` : ''}
          <span class="used-dot"></span>
          <span class="media-check" title="Selecionada">✓</span>
          <div class="media-actions">
            <button data-act="mute" title="${m.muted ? 'Reativar áudio' : 'Silenciar mídia'}">${m.muted ? '🔇' : '🔊'}</button>
            <button data-act="add" title="Adicionar no playhead">＋</button>
            <button data-act="del" title="Remover da biblioteca">×</button>
          </div>
        </div>
        <div class="media-name" title="${escapeHtml(m.name)}">${escapeHtml(m.name)}</div>`;
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); toggleSelected(m.id); return; }
        if (e.shiftKey) { e.preventDefault(); selectRange(m.id, list); return; }
        selectOnly(m.id);
      });
      card.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        addMediaClip(ctx, m, state.playhead, null, { useRange: true });
        bus.emit('toast', { message: 'Clipe adicionado na timeline.', kind: 'success' });
      });
      card.addEventListener('dragstart', (e) => {
        // Se o card faz parte de uma seleção múltipla, arrasta todos juntos.
        let ids = selected.has(m.id) && selected.size > 1 ? [...selected] : [m.id];
        ids = ids.filter((id) => state.media(id));
        if (!ids.includes(m.id)) ids = [m.id];
        const items = ids.map((id) => {
          const media = state.media(id);
          const markedRange = state.rangeFor(id);
          return {
            mediaId: id,
            useRange: !!markedRange,
            in: markedRange ? markedRange.in : 0,
            duration: markedRange ? markedRange.duration : (Number(media.duration) || 5),
            name: media.name,
          };
        });
        const payload = items.length > 1
          ? { kind: 'media-batch', items }
          : { kind: 'media', ...items[0] };
        state.dragPayload = payload;
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData(items.length > 1 ? 'application/x-vcut-media-batch' : 'application/x-vcut-media', JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', items.length > 1 ? `${items.length} mídias` : m.name);
      });
      card.addEventListener('dragend', () => { state.dragPayload = null; });
      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (!selected.has(m.id)) selectOnly(m.id);
        const list = selectedMedia();
        const multi = list.length > 1;
        showContextMenu([
          { label: 'Adicionar no playhead', key: 'Enter', action: () => addMediaClip(ctx, m, state.playhead, null, { useRange: true }) },
          { label: 'Adicionar vídeo inteiro', action: () => addMediaClip(ctx, m, state.playhead, null, { useRange: false }) },
          { label: 'Limpar intervalo marcado', disabled: !state.rangeFor(m.id), action: () => { state.clearMediaRange(m.id); render(); } },
          { sep: true },
          { label: allMuted(list) ? 'Reativar áudio da mídia' : 'Silenciar áudio da mídia', action: () => toggleMuteSelected() },
          { label: 'Selecionar todas', action: () => { selected = new Set(filtered().map((x) => x.id)); updateSelectionUI(); } },
          { sep: true },
          { label: 'Mostrar na pasta', action: () => api.showItem(m.path) },
          { label: multi ? `Remover ${list.length} mídias da biblioteca` : 'Remover da biblioteca', danger: true, action: () => removeMany(list.length ? list : [m]) },
        ], e.clientX, e.clientY);
      });
      card.querySelector('[data-act="mute"]').addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMediaMute(m);
      });
      card.querySelector('[data-act="add"]').addEventListener('click', (e) => {
        e.stopPropagation();
        addMediaClip(ctx, m, state.playhead, null, { useRange: true });
      });
      card.querySelector('[data-act="del"]').addEventListener('click', async (e) => {
        e.stopPropagation();
        await removeMedia(m);
      });
      attachHoverPreview(card, () => hoverItem(m));
      grid.appendChild(card);
    }
    updateBulkBar();
  }

  async function removeMany(list) {
    const items = (list || []).filter(Boolean);
    if (!items.length) return;
    const used = items.filter((m) => state.mediaUsed(m.id));
    const ok = await confirmModal({
      title: items.length > 1 ? `Remover ${items.length} mídias` : 'Remover mídia',
      message: items.length > 1
        ? `${items.length} mídia(s) serão removidas da biblioteca e os arquivos do projeto serão apagados.${used.length ? ` ${used.length} delas estão na timeline e os clipes ficarão sem fonte.` : ''} Continuar?`
        : used.length
          ? `"${items[0].name}" está sendo usada na timeline. Os clipes continuarão existindo, mas ficarão sem fonte. Remover?`
          : `Remover "${items[0].name}" da biblioteca e apagar os arquivos do projeto?`,
      confirmLabel: items.length > 1 ? 'Remover todas' : 'Remover',
      danger: true,
    });
    if (!ok) return;
    let removed = 0;
    try {
      for (const m of items) {
        await api.media.delete(m.id);
        state.removeMedia(m.id);
        ctx.pool.releaseMedia(m.id);
        selected.delete(m.id);
        removed++;
      }
      bus.emit('media:changed', {});
      render();
      showToast(`${removed} mídia(s) removida(s).`, 'info');
    } catch (e) { showToast('Falha ao remover: ' + e.message, 'error'); }
  }

  function removeMedia(m) { return removeMany([m]); }

  function toggleMediaMute(m) {
    if (!m) return;
    const next = !m.muted;
    m.muted = next;
    state.markChanged('media:changed', { id: m.id });
    render();
    showToast(next ? `Áudio de "${m.name}" silenciado.` : `Áudio de "${m.name}" reativado.`, 'info', 2200);
  }

  function toggleMuteSelected() {
    const list = selectedMedia();
    if (!list.length) return;
    const next = !allMuted(list);
    for (const m of list) m.muted = next;
    state.markChanged('media:changed', { ids: list.map((m) => m.id) });
    render();
    showToast(next ? `${list.length} mídia(s) silenciada(s).` : `${list.length} mídia(s) com áudio reativado.`, 'info', 2600);
  }

  async function importDialog() {
    try {
      importBtn.disabled = true;
      importBtn.textContent = 'Importando...';
      const items = await api.media.importDialog();
      for (const item of items || []) state.upsertMedia(item);
      if (items && items.length) showToast(`${items.length} mídia(s) importada(s).`, 'success');
      render();
    } catch (e) {
      showToast('Falha ao importar: ' + e.message, 'error', 6000);
    } finally {
      importBtn.disabled = false;
      importBtn.textContent = '＋ Importar mídia';
    }
  }

  importBtn.addEventListener('click', importDialog);
  if (bulkSelectAll) bulkSelectAll.addEventListener('click', () => {
    selected = new Set(filtered().map((m) => m.id));
    lastClicked = selected.size ? [...selected][0] : null;
    updateSelectionUI();
  });
  if (bulkClear) bulkClear.addEventListener('click', () => { selected.clear(); lastClicked = null; updateSelectionUI(); });
  if (bulkDelete) bulkDelete.addEventListener('click', () => removeMany(selectedMedia()));
  if (bulkMute) bulkMute.addEventListener('click', () => toggleMuteSelected());
  cleanBtn.addEventListener('click', async () => {
    try {
      await api.media.cleanup();
      showToast('Cache não usado foi limpo.', 'success');
    } catch (e) { showToast('Falha ao limpar cache: ' + e.message, 'error'); }
  });
  search.addEventListener('input', render);
  filter.addEventListener('change', render);

  bus.on('media:changed', render);
  bus.on('ranges:changed', ({ id } = {}) => {
    for (const card of grid.querySelectorAll('.media-card')) {
      if (id && card.dataset.mediaId !== id) continue;
      const media = state.media(card.dataset.mediaId);
      if (!media) continue;
      const marked = state.rangeFor(media.id);
      let badge = card.querySelector('.media-range');
      if (marked && !badge) {
        badge = document.createElement('span');
        badge.className = 'media-range';
        badge.title = 'Intervalo marcado';
        card.querySelector('.media-thumb').appendChild(badge);
      }
      if (badge) {
        if (marked) badge.textContent = `${formatShort(marked.in)}–${formatShort(marked.out)}`;
        else badge.remove();
      }
    }
  });
  bus.on('state', () => {
    for (const card of grid.querySelectorAll('.media-card')) {
      card.classList.toggle('selected', card.dataset.mediaId === state.sourceMediaId);
      card.classList.toggle('used', state.mediaUsed(card.dataset.mediaId));
    }
  });
  bus.on('clips:changed', () => {
    for (const card of grid.querySelectorAll('.media-card')) card.classList.toggle('used', state.mediaUsed(card.dataset.mediaId));
  });

  api.on('media:added', (items) => {
    for (const item of items || []) state.upsertMedia(item);
    render();
  });
  api.on('media:updated', (item) => {
    if (item) state.upsertMedia(item);
    render();
  });
  api.on('media:removed', ({ id }) => {
    state.removeMedia(id);
    render();
  });
  api.on('import:error', ({ file, message }) => {
    showToast(`Falha ao importar ${file}: ${message}`, 'error', 6000);
  });

  render();
  ctx.library = {
    render,
    importDialog,
    setFilter(name) {
      filter.value = name;
      render();
    },
    select(id) { selectOnly(id); },
  };
}
