import { bus } from '../core/bus.js';

export function showToast(message, kind = 'info', ms = 3400) {
  const wrap = document.getElementById('toasts');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = String(message == null ? '' : message);
  wrap.appendChild(el);
  const life = Math.max(1200, Number(ms) || 3400);
  setTimeout(() => {
    el.style.transition = 'opacity .22s, transform .22s';
    el.style.opacity = '0';
    el.style.transform = 'translateX(16px)';
    setTimeout(() => el.remove(), 260);
  }, life);
  return el;
}

export function initToasts() {
  bus.on('toast', ({ message, kind, ms } = {}) => showToast(message, kind, ms));
}
