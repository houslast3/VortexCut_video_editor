import { escapeHtml } from '../core/util.js';

const stack = [];

export function openModal({
  title = '',
  subtitle = '',
  body = '',
  footer = '',
  size = '',
  closeOnBackdrop = true,
  onMount = null,
  onClose = null,
} = {}) {
  const root = document.getElementById('modalRoot');
  if (!root) throw new Error('modalRoot ausente');
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal ${size}" role="dialog" aria-modal="true">
      <div class="modal-head">
        <div>
          <div class="modal-title">${escapeHtml(title)}</div>
          ${subtitle ? `<div class="modal-sub">${escapeHtml(subtitle)}</div>` : ''}
        </div>
        <button class="modal-close" title="Fechar (Esc)">×</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>`;
  root.appendChild(backdrop);
  const modal = backdrop.querySelector('.modal');
  const bodyEl = backdrop.querySelector('.modal-body');
  const footEl = backdrop.querySelector('.modal-foot');
  let closed = false;
  const handle = {
    root: backdrop,
    modal,
    body: bodyEl,
    foot: footEl,
    get closed() { return closed; },
    close,
    setTitle(t) { const el = backdrop.querySelector('.modal-title'); if (el) el.textContent = t; },
    setBody(html) { if (bodyEl) bodyEl.innerHTML = html; },
    setFooter(html) { if (footEl) footEl.innerHTML = html; else { const f = document.createElement('div'); f.className = 'modal-foot'; f.innerHTML = html; modal.appendChild(f); } },
  };
  function onKey(e) {
    if (e.key === 'Escape' && stack[stack.length - 1] === handle) {
      e.preventDefault();
      close();
    }
  }
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    const i = stack.indexOf(handle);
    if (i >= 0) stack.splice(i, 1);
    try { onClose && onClose(handle); } catch (e) { console.error('[modal] close', e); }
  }
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop && closeOnBackdrop) close();
  });
  backdrop.querySelector('.modal-close').addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  stack.push(handle);
  try { onMount && onMount(handle); } catch (e) { console.error('[modal] mount', e); }
  return handle;
}

export function confirmModal({ title = 'Confirmar', message = '', confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    const m = openModal({
      title,
      size: 'narrow',
      body: `<div style="font-size:12.5px;line-height:1.6;color:var(--text)">${escapeHtml(message)}</div>`,
      footer: `<button class="btn ghost" data-x="cancel">${escapeHtml(cancelLabel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-x="ok">${escapeHtml(confirmLabel)}</button>`,
      onClose: () => done(false),
    });
    m.foot.querySelector('[data-x="cancel"]').onclick = () => { done(false); m.close(); };
    m.foot.querySelector('[data-x="ok"]').onclick = () => { done(true); m.close(); };
  });
}

export function promptModal({ title = 'Digite', label = '', value = '', placeholder = '', confirmLabel = 'OK' } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    const m = openModal({
      title,
      size: 'narrow',
      body: `<label class="field"><span>${escapeHtml(label)}</span><input class="input" id="promptInput" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" /></label>`,
      footer: `<button class="btn ghost" data-x="cancel">Cancelar</button><button class="btn primary" data-x="ok">${escapeHtml(confirmLabel)}</button>`,
      onClose: () => done(null),
      onMount: (h) => {
        const input = h.body.querySelector('#promptInput');
        setTimeout(() => { input.focus(); input.select(); }, 30);
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); done(input.value.trim()); h.close(); }
        });
      },
    });
    m.foot.querySelector('[data-x="cancel"]').onclick = () => { done(null); m.close(); };
    m.foot.querySelector('[data-x="ok"]').onclick = () => { const v = m.body.querySelector('#promptInput').value.trim(); done(v); m.close(); };
  });
}
