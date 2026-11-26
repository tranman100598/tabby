import { escHtml } from '../utils/format.js';

export function showToast(message, type = 'info', duration = 2600) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  root.innerHTML = '';
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-dot"></span><span>${escHtml(message)}</span>`;
  root.appendChild(el);

  window.setTimeout(() => {
    el.classList.add('leaving');
    window.setTimeout(() => el.remove(), 200);
  }, duration);
}
