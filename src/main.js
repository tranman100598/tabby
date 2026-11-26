import './styles/tokens.css';
import './styles/glass.css';
import './styles/receipt.css';
import './styles/app.css';

import { applyThemeAttributes, getState, subscribe } from './data/store.js';
import { decodeGuestPayload } from './utils/guestCodec.js';
import {
  initAutoReturnListeners,
  registerAutoReturnHandler,
} from './utils/payment.js';
import { hideDock, renderDock } from './ui/dock.js';
import { renderBalancesScreen } from './ui/screens/balances.js';
import { renderGroupsScreen } from './ui/screens/groups.js';
import { renderReceiptsScreen } from './ui/screens/receipts.js';
import { renderSettingsScreen } from './ui/screens/settings.js';
import { openNewSplitSheet } from './ui/screens/newSplit.js';
import { renderGuestView } from './ui/screens/guestView.js';
import { openWelcomeBackSheet } from './ui/screens/paymentSheet.js';
import { showToast } from './ui/toast.js';

let activeTab = 'balances';
let isGuestMode = false;

function init() {
  applyThemeAttributes();

  // Real visibilitychange / window.focus auto-return payment detector
  initAutoReturnListeners();
  registerAutoReturnHandler((handoff) => {
    openWelcomeBackSheet(handoff);
  });

  // Check for stateless Zero-Account Guest QR URL (?guest=<base64url>)
  const params = new URLSearchParams(window.location.search);
  const guestToken = params.get('guest');
  if (guestToken) {
    const decoded = decodeGuestPayload(guestToken);
    if (decoded) {
      isGuestMode = true;
      hideDock();
      const appEl = document.getElementById('app');
      renderGuestView(appEl, decoded);
      registerServiceWorker();
      return;
    }
    showToast('Invalid or expired guest receipt link', 'error');
  }

  subscribe(() => {
    if (!isGuestMode) renderApp();
  });

  renderApp();
  registerServiceWorker();
}

function navigateTo(tab) {
  if (!['balances', 'groups', 'receipts', 'settings'].includes(tab)) return;
  activeTab = tab;
  window.scrollTo({ top: 0, behavior: 'instant' });
  renderApp();
}

function renderApp() {
  const appEl = document.getElementById('app');
  if (!appEl) return;
  appEl.classList.remove('guest-mode');

  const state = getState();

  if (activeTab === 'balances') {
    renderBalancesScreen(appEl, { onNavigate: navigateTo });
  } else if (activeTab === 'groups') {
    renderGroupsScreen(appEl);
  } else if (activeTab === 'receipts') {
    renderReceiptsScreen(appEl);
  } else if (activeTab === 'settings') {
    renderSettingsScreen(appEl);
  }

  renderDock({
    activeTab,
    unreadCount: (state.eReceipts || []).length,
    onSelectTab: navigateTo,
    onOpenNewSplit: () => openNewSplitSheet(),
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Silent fallback in dev/unsupported contexts
      });
    });
  }
}

init();
