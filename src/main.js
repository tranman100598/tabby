import './styles/tokens.css';
import './styles/glass.css';
import './styles/receipt.css';
import './styles/app.css';

import {
  applyThemeAttributes,
  getState,
  setActiveUserScope,
  subscribe,
} from './data/store.js';
import { getAuthState, initAuth, subscribeAuth } from './data/auth.js';
import { startCloudSync, stopCloudSync } from './data/syncEngine.js';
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
import { renderAuthScreen } from './ui/screens/authScreen.js';
import { openNewSplitSheet } from './ui/screens/newSplit.js';
import { renderGuestView } from './ui/screens/guestView.js';
import { openWelcomeBackSheet } from './ui/screens/paymentSheet.js';
import { closeAllSheets } from './ui/modal.js';
import { showToast } from './ui/toast.js';

let activeTab = 'balances';
let isGuestMode = false;
let lastSignedInKey = null;

async function init() {
  applyThemeAttributes();

  // Real visibilitychange / window.focus auto-return payment detector
  initAutoReturnListeners();
  registerAutoReturnHandler((handoff) => {
    openWelcomeBackSheet(handoff);
  });

  // 1. Zero-Account Guest QR URL (?guest=<base64url>) bypasses login completely!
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

  // 2. React to store updates when signed in
  subscribe(() => {
    if (!isGuestMode && getAuthState().user) {
      renderApp();
    }
  });

  // 3. React to auth changes (Google Sign-In, Email/Phone + Password, Demo, Sign Out)
  subscribeAuth((auth) => {
    if (isGuestMode) return;
    handleAuthTransition(auth);
  });

  await initAuth();
  registerServiceWorker();
}

function handleAuthTransition(auth) {
  if (!auth.initialized) return;

  if (!auth.user) {
    lastSignedInKey = null;
    stopCloudSync();
    closeAllSheets();
    hideDock();
    const appEl = document.getElementById('app');
    if (appEl) {
      appEl.classList.remove('guest-mode');
      renderAuthScreen(appEl);
    }
    return;
  }

  const nextKey = `${auth.mode}:${auth.user.id}`;
  if (nextKey !== lastSignedInKey) {
    lastSignedInKey = nextKey;
    activeTab = 'balances';
    setActiveUserScope(auth.user, { isDemo: auth.mode === 'demo' });
    if (auth.mode === 'supabase') {
      startCloudSync();
    } else {
      stopCloudSync();
    }
  }

  renderApp();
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
  appEl.classList.remove('guest-mode', 'auth-mode');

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
