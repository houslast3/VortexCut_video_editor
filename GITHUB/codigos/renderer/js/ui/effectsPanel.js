import { bus } from '../core/bus.js';
import { $, escapeHtml } from '../core/util.js';
import { showToast } from './toast.js';
import { showContextMenu } from './contextmenu.js';
import { confirmModal } from './modal.js';
import { addEffectClip, applyEffectToSelection } from './actions.js';

const CATS = [
  { id: 'all', label: 'Todos' },
  { id: 'video', label: 'Vídeo' },
  { id: 'audio', label: 'Áudio' },
  { id: 'text', label: 'Texto' },
  { id: 'lut', label: 'LUT' },
  { id: 'transition', label: 'Transições' },
];

const CAT_ICON = { video: '🎞️', audio: '🔊', text: '🔤', lut: '🎨', tracking: '🎯', transition: '🔀' };

export function initEffectsPanel(ctx) {
  const { api, state, registry } = ctx;
  const search = $('#effectSearch');
  const cats = $('#effectCats');
  const list = $('#effectList');
  const errors = $('#effectErrors');
  let cat = 'all';

  cats.innerHTML = CATS.map((c) => `<button class="chip${c.id === 'all' ? ' active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('');

  function filtered() {
    const q = search.value.trim().toLowerCase();
    return registry.all().filter((m) => {
      if (cat !== 'all' && m.category !== cat) return false;
      if (!q) return true;
      return `${m.name} ${m.description || ''} ${m.id} ${m.category}`.toLowerCase().includes(q);
    }).sort((a, b) => (a.category === b.category ? a.name.localeCompare(b.name) : String(a.category).localeCompare(String(b.category))));
  }

  function render() {
    errors.innerHTML = '';
    for (const e of registry.errors || []) {
      const div = document.createElement('div');
      div.className = 'error-item';
      div.textContent = `${e.file}: ${e.message}`;
      errors.appendChild(div);
    }
    const items = filtered();
    list.innerHTML = '';
    if (!items.length) {
      list.innerHTML = `<div class="empty-state">Nenhum efeito encontrado. Use "Criar" para colar um efeito feito por IA.</div>`;
      return;
    }
    for (const mod of items) {
      const card = document.createElement('div');
      card.className = 'effect-card';
      card.dataset.effectCategory = mod.category || '';
      card.draggable = true;
      card.dataset.effectId = mod.id;
      card.innerHTML = `
        <div class="effect-icon">${escapeHtml(mod.icon || CAT_ICON[mod.category] || '✨')}</div>
        ${mod.category === 'transition' && mod.preview
          ? `<div class="transition-swatch" data-shape="${escapeHtml(mod.preview)}" aria-hidden="true"></div>`
          : ''}
        <div class="effect-meta">
          <div class="effect-name">${escapeHtml(mod.name || mod.id)}</div>
          <div class="effect-desc">${escapeHtml(mod.description || `${mod.params.length} parâmetro(s)`)}</div>
        </div>
        <div class="effect-actions">
          <button class="btn tiny" data-act="add" title="Aplicar / adicionar">＋</button>
          ${!mod.builtin ? `<button class="btn tiny" data-act="edit" title="Editar código">✎</button>` : ''}
        </div>`;
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        applyEffectToSelection(ctx, mod.id);
      });
      card.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        addEffectClip(ctx, mod.id, state.playhead);
      });
      card.addEventListener('dragstart', (e) => {
        const payload = { kind: 'effect', effectId: mod.id, category: mod.category, name: mod.name };
        state.dragPayload = payload;
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('application/x-vcut-effect', JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', mod.name || mod.id);
      });
      card.addEventListener('dragend', () => { state.dragPayload = null; });
      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showContextMenu([
          { label: 'Aplicar ao clipe selecionado', action: () => applyEffectToSelection(ctx, mod.id) },
          { label: 'Adicionar faixa no playhead', action: () => addEffectClip(ctx, mod.id, state.playhead) },
          { sep: true },
          { label: mod.builtin ? 'Efeito embutido' : 'Editar código', disabled: mod.builtin, action: () => ctx.openEffectCreator(mod) },
          { label: 'Excluir efeito', danger: true, disabled: mod.builtin, action: () => removeEffect(mod) },
        ], e.clientX, e.clientY);
      });
      const add = card.querySelector('[data-act="add"]');
      if (add) add.addEventListener('click', (e) => { e.stopPropagation(); applyEffectToSelection(ctx, mod.id); });
      const edit = card.querySelector('[data-act="edit"]');
      if (edit) edit.addEventListener('click', (e) => { e.stopPropagation(); ctx.openEffectCreator(mod); });
      list.appendChild(card);
    }
  }

  async function removeEffect(mod) {
    const ok = await confirmModal({ title: 'Excluir efeito', message: `Excluir "${mod.name}" da pasta de efeitos do usuário?`, confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    try {
      await api.effects.delete(mod.file);
      await registry.load();
      showToast('Efeito excluído.', 'success');
    } catch (e) { showToast('Falha ao excluir: ' + e.message, 'error'); }
  }

  cats.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    cat = b.dataset.cat;
    for (const c of cats.querySelectorAll('.chip')) c.classList.toggle('active', c === b);
    render();
  });
  search.addEventListener('input', render);
  $('#btnCreateEffect').addEventListener('click', () => ctx.openEffectCreator());
  $('#btnOpenEffectsFolder').addEventListener('click', () => api.effects.openFolder());
  $('#btnEffectDocs').addEventListener('click', () => ctx.openEffectDocs());
  bus.on('effects:loaded', render);

  render();
  ctx.effectsPanel = { render };
}
