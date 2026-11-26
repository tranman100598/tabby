import { escHtml } from '../utils/format.js';
import { icon } from './icons.js';

const stack = [];

/**
 * Open a frosted Liquid Glass bottom sheet modal.
 * Supports stacking (e.g., Open Receipt -> Invite Guest QR or Payment Handoff).
 */
export function openSheet({ title = '', bodyHtml = '', id = '', onMount, onClose } = {}) {
  const root = document.getElementById('modal-root');
  if (!root) return null;

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  if (id) backdrop.id = id;
  backdrop.style.zIndex = String(80 + stack.length * 4);

  backdrop.innerHTML = `
    <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${escHtml(title)}">
      <div class="sheet-handle-bar"><div class="sheet-handle"></div></div>
      <div class="sheet-header">
        <h2 class="sheet-title">${escHtml(title)}</h2>
        <button type="button" class="sheet-close" data-sheet-close aria-label="Close">
          ${icon('close', 16)}
        </button>
      </div>
      <div class="sheet-body">${bodyHtml}</div>
    </div>
  `;

  const entry = {
    backdrop,
    bodyEl: backdrop.querySelector('.sheet-body'),
    titleEl: backdrop.querySelector('.sheet-title'),
    close: () => closeSheet(entry),
    setTitle: (nextTitle) => {
      entry.titleEl.textContent = nextTitle;
    },
    setBody: (html) => {
      entry.bodyEl.innerHTML = html;
    },
    onClose,
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) entry.close();
  });

  backdrop.querySelector('[data-sheet-close]').addEventListener('click', () => {
    entry.close();
  });

  stack.push(entry);
  root.appendChild(backdrop);

  if (typeof onMount === 'function') {
    onMount(entry);
  }

  return entry;
}

export function closeSheet(entry) {
  const idx = stack.indexOf(entry);
  if (idx !== -1) stack.splice(idx, 1);
  if (entry?.backdrop?.parentNode) {
    entry.backdrop.remove();
  }
  if (typeof entry?.onClose === 'function') {
    entry.onClose();
  }
}

export function closeAllSheets() {
  while (stack.length > 0) {
    closeSheet(stack[stack.length - 1]);
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length > 0) {
    closeSheet(stack[stack.length - 1]);
  }
});
