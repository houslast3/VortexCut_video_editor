import { bus } from '../core/bus.js';
import { $, escapeHtml } from '../core/util.js';
import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { showContextMenu } from './contextmenu.js';
import { addTextClip } from './actions.js';

export function initTextPanel(ctx) {
  const { state, registry } = ctx;
  const list = $('#textList');

  function drawPreview(canvas, mod, text) {
    const w = 260;
    const h = 76;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#08080e';
    c.fillRect(0, 0, w, h);
    const renderer = registry.textRenderer(mod.id);
    if (!renderer) return;
    const params = { ...registry.defaults(mod.id, state), text };
    try {
      renderer.render(c, w, h, params, {
        localTime: 0.7, duration: 2, progress: 0.35, w, h,
        audio: { level: 0, bass: 0.2, mid: 0.1, treble: 0.1, beat: 0 },
        state, time: 0.7, clip: null,
        rand: (i) => Math.abs(Math.sin(i * 12.3)) % 1,
      });
    } catch (e) { console.warn('[text preview]', mod.id, e); }
  }

  function render() {
    const items = registry.text().sort((a, b) => a.name.localeCompare(b.name));
    // 200 previews: desenha só o que está visível (IntersectionObserver).
    list.innerHTML = '';
    if (!items.length) {
      list.innerHTML = `<div class="empty-state">Nenhum template. Use "Criar" ou cole um template via Criar Efeito.</div>`;
      return;
    }
    for (const mod of items) {
      const card = document.createElement('div');
      card.className = 'text-card';
      card.draggable = true;
      card.dataset.templateId = mod.id;
      card.innerHTML = `<div class="text-preview"><canvas></canvas></div><div class="text-name">${escapeHtml(mod.name || mod.id)}</div>`;
      const canvas = card.querySelector('canvas');
      const paint = () => drawPreview(canvas, mod, (mod.params.find((p) => p.key === 'text') || {}).default || 'Texto');
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
          for (const en of entries) if (en.isIntersecting) { paint(); io.disconnect(); }
        }, { root: list, rootMargin: '120px' });
        io.observe(card);
      } else paint();
      card.addEventListener('click', () => {
        addTextClip(ctx, mod.id, state.playhead);
        bus.emit('toast', { message: 'Texto adicionado na timeline.', kind: 'success' });
      });
      card.addEventListener('dragstart', (e) => {
        const payload = { kind: 'text', templateId: mod.id, name: mod.name };
        state.dragPayload = payload;
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('application/x-vcut-text', JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', mod.name || mod.id);
      });
      card.addEventListener('dragend', () => { state.dragPayload = null; });
      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showContextMenu([
          { label: 'Adicionar no playhead', action: () => addTextClip(ctx, mod.id, state.playhead) },
          { sep: true },
          { label: mod.builtin ? 'Template embutido' : 'Editar template', disabled: mod.builtin, action: () => ctx.openEffectCreator(mod) },
        ], e.clientX, e.clientY);
      });
      list.appendChild(card);
    }
  }

  function createTextModal() {
    const templates = registry.text();
    const options = templates.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('');
    const m = openModal({
      title: 'Criar texto',
      subtitle: 'Escolha um template, escreva o texto e adicione na timeline.',
      size: 'narrow',
      body: `
        <label class="field"><span>Template</span><select class="input" id="txtTemplate">${options}</select></label>
        <label class="field"><span>Texto</span><textarea class="input" id="txtText" rows="3">Seu texto aqui</textarea></label>
        <label class="field"><span>Duração (s)</span><input class="input" id="txtDuration" type="number" min="0.2" step="0.1" value="5" /></label>
        <div class="hint">Para criar um template novo com código, use o editor de efeitos na categoria "text".</div>`,
      footer: `<button class="btn ghost" data-x="code">Editor de código</button><span class="grow"></span><button class="btn ghost" data-x="cancel">Cancelar</button><button class="btn primary" data-x="add">Adicionar</button>`,
    });
    m.foot.querySelector('[data-x="cancel"]').onclick = () => m.close();
    m.foot.querySelector('[data-x="add"]').onclick = () => {
      const templateId = m.body.querySelector('#txtTemplate').value;
      const text = m.body.querySelector('#txtText').value;
      const duration = Number(m.body.querySelector('#txtDuration').value) || 5;
      addTextClip(ctx, templateId, state.playhead, { text, duration });
      showToast('Texto adicionado.', 'success');
      m.close();
    };
    m.foot.querySelector('[data-x="code"]').onclick = () => {
      m.close();
      ctx.openEffectCreator(null, { category: 'text' });
    };
  }

  $('#btnCreateText').addEventListener('click', createTextModal);
  bus.on('effects:loaded', render);
  render();
  ctx.textPanel = { render };
}
