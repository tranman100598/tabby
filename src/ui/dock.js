import { ICONS } from './icons.js';

/**
 * Symmetrical 5-slot floating Liquid Glass pill dock:
 * Balances · Groups · centered glowing + bubble · Receipts (with unread badge) · Settings
 */
export function renderDock({ activeTab, unreadCount, onSelectTab, onOpenNewSplit }) {
  const root = document.getElementById('dock-root');
  if (!root) return;

  const badgeHtml =
    unreadCount > 0
      ? `<span class="dock-badge" aria-label="${unreadCount} unread e-receipts">${unreadCount > 9 ? '9+' : unreadCount}</span>`
      : '';

  root.innerHTML = `
    <nav class="dock-wrapper" aria-label="Main navigation">
      <div class="liquid-dock">
        <button type="button" id="dock-balances" class="dock-item ${activeTab === 'balances' ? 'active' : ''}" data-tab="balances" aria-label="Balances">
          ${ICONS.balances}
          <span class="dock-label">Balances</span>
        </button>

        <button type="button" id="dock-groups" class="dock-item ${activeTab === 'groups' ? 'active' : ''}" data-tab="groups" aria-label="Groups">
          ${ICONS.groups}
          <span class="dock-label">Groups</span>
        </button>

        <div class="dock-plus-slot">
          <button type="button" id="dock-new-split" class="dock-plus-btn" aria-label="New Split">
            ${ICONS.plus}
          </button>
        </div>

        <button type="button" id="dock-receipts" class="dock-item ${activeTab === 'receipts' ? 'active' : ''}" data-tab="receipts" aria-label="Receipts">
          ${ICONS.receipts}
          ${badgeHtml}
          <span class="dock-label">Receipts</span>
        </button>

        <button type="button" id="dock-settings" class="dock-item ${activeTab === 'settings' ? 'active' : ''}" data-tab="settings" aria-label="Settings">
          ${ICONS.settings}
          <span class="dock-label">Settings</span>
        </button>
      </div>
    </nav>
  `;

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectTab(btn.getAttribute('data-tab'));
    });
  });

  const plusBtn = root.querySelector('#dock-new-split');
  if (plusBtn) {
    plusBtn.addEventListener('click', () => onOpenNewSplit());
  }
}

export function hideDock() {
  const root = document.getElementById('dock-root');
  if (root) root.innerHTML = '';
}
