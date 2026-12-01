import { escapeHtml } from '../core/util.js';

let openEl = null;
let cleanup = null;

export function closeContextMenu() {
  if (openEl) { openEl.classList.add('hidden'); openEl = null; }
  if (cleanup) { cleanup(); cleanup = null; }
}

export function showContextMenu(items, x, y) {
  closeContextMenu();
  const root = document.getElementById('contextMenu');
  if (!root) return;
  root.innerHTML = '';
  for (const item of items || []) {
    if (!item) continue;
    if (item.sep) {
      const sep = document.createElement('div');
      sep.className = 'sep';
      root.appendChild(sep);
      continue;
    }
    const b = document.createElement('button');
    b.innerHTML = `<span>${escapeHtml(item.label)}</span>${item.key ? `<span class="key">${escapeHtml(item.key)}</span>` : ''}`;
    if (item.danger) b.style.color = '#fca5a5';
    if (item.disabled) b.disabled = true;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      closeContextMenu();
      try { item.action && item.action(); } catch (err) { console.error('[contextmenu]', err); }
    });
    root.appendChild(b);
  }
  root.classList.remove('hidden');
  const rect = root.getBoundingClientRect();
  const left = Math.min(window.innerWidth - rect.width - 8, Math.max(8, x));
  const top = Math.min(window.innerHeight - rect.height - 8, Math.max(8, y));
  root.style.left = left + 'px';
  root.style.top = top + 'px';
  openEl = root;
  const onDown = (e) => { if (!root.contains(e.target)) closeContextMenu(); };
  const onKey = (e) => { if (e.key === 'Escape') closeContextMenu(); };
  setTimeout(() => {
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
  }, 0);
  cleanup = () => {
    document.removeEventListener('mousedown', onDown, true);
    document.removeEventListener('keydown', onKey);
  };
}
