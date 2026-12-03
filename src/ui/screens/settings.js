import {
  clearAllData,
  getState,
  updateProfile,
  updateSettings,
} from '../../data/store.js';
import { getAuthState, signOut } from '../../data/auth.js';
import { pullFromCloud, pushToCloud } from '../../data/syncEngine.js';
import { ZELLE_BANKS } from '../../data/banks.js';
import { avatarColorFor, escHtml, getInitials } from '../../utils/format.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';

/**
 * Settings Tab:
 * - Account & Cloud Sync (Google / Email / Phone, Sync Now, Sign Out)
 * - Light Glass / OLED Dark Glass toggle (ONLY lives here!)
 * - Blue / Mint / Coral accent bubble picker
 * - Your Bank for Zelle (Amex default + 9 other banks, NO Plaid)
 * - Editable Profile, Personal E-Receipt Email & 5 Payout Handles + Zelle QR photo upload
 * - Clear All Data
 */
export function renderSettingsScreen(container) {
  const { settings } = getState();
  const auth = getAuthState();
  const user = auth.user;
  const profile = settings.profile;
  const h = profile.handles || {};

  const providerLabel =
    user?.provider === 'google'
      ? 'Google Account'
      : user?.provider === 'phone'
      ? 'Phone Account'
      : 'Email Account';

  const syncBadgeHtml =
    auth.mode === 'supabase'
      ? auth.syncStatus === 'syncing'
        ? `<span class="paper-badge">Syncing…</span>`
        : auth.syncStatus === 'error'
        ? `<span class="paper-badge" style="background:var(--red-soft);color:var(--red);">Sync Error</span>`
        : `<span class="paper-badge paid">Cloud Synced ✓</span>`
      : `<span class="paper-badge">Device Storage</span>`;

  const avatarHtml = user?.avatarUrl
    ? `<img src="${escHtml(user.avatarUrl)}" alt="${escHtml(user.name)}" style="width:44px;height:44px;border-radius:50%;object-fit:cover;flex-shrink:0;" />`
    : `<div class="avatar" style="background:${avatarColorFor(user?.id || 'me')};width:44px;height:44px;font-size:15px;">${escHtml(
        getInitials(user?.name || profile.name || 'You')
      )}</div>`;

  const banksHtml = ZELLE_BANKS.map(
    (bank) => `
      <button type="button" class="bank-option ${settings.zelleBank === bank.id ? 'active' : ''}" data-select-bank="${escHtml(bank.id)}">
        <span class="mono" style="font-size:11px;font-weight:700;opacity:0.75;">${escHtml(bank.badge)}</span>
        <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(bank.name)}</span>
      </button>
    `
  ).join('');

  container.innerHTML = `
    <h1 class="sr-only">Settings</h1>

    <!-- Account & Cloud Sync -->
    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">Account</h2>
        ${syncBadgeHtml}
      </div>

      <div class="glass-bubble settings-group">
        <div style="display:flex;align-items:center;gap:12px;">
          ${avatarHtml}
          <div style="flex:1;min-width:0;">
            <div style="font-size:16px;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escHtml(user?.name || profile.name || 'You')}
            </div>
            <div class="mono" style="font-size:12px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escHtml(user?.email || user?.phone || providerLabel)}
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
              ${escHtml(providerLabel)}
            </div>
          </div>
        </div>

        <div style="display:flex;gap:8px;">
          ${
            auth.mode === 'supabase'
              ? `<button type="button" id="btn-sync-now" class="btn btn-glass btn-sm" style="flex:1;">Sync Now</button>`
              : ''
          }
          <button type="button" id="btn-sign-out" class="btn btn-red btn-sm" style="flex:1;">
            Sign Out
          </button>
        </div>
      </div>
    </section>

    <!-- Appearance: Light/Dark Glass + Blue/Mint/Coral Accent -->
    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">Appearance</h2>
      </div>

      <div class="glass-bubble settings-group">
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">Glass Theme</span>
            <span class="settings-row-sub">Light Glass or OLED Dark Glass</span>
          </div>
        </div>
        <div class="segmented" role="group" aria-label="Theme mode">
          <button type="button" id="theme-btn-light" class="segmented-btn ${settings.theme === 'light' ? 'active' : ''}" data-set-theme="light">
            Light Glass
          </button>
          <button type="button" id="theme-btn-dark" class="segmented-btn ${settings.theme === 'dark' ? 'active' : ''}" data-set-theme="dark">
            OLED Dark
          </button>
        </div>

        <div class="divider-line"></div>

        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">Accent Bubble</span>
            <span class="settings-row-sub">Tints dock glow, chips &amp; primary actions</span>
          </div>
        </div>
        <div class="accent-swatches">
          <button type="button" class="accent-swatch ${settings.accent === 'blue' ? 'active' : ''}" data-set-accent="blue">
            <span class="swatch-dot blue"></span> Blue
          </button>
          <button type="button" class="accent-swatch ${settings.accent === 'mint' ? 'active' : ''}" data-set-accent="mint">
            <span class="swatch-dot mint"></span> Mint
          </button>
          <button type="button" class="accent-swatch ${settings.accent === 'coral' ? 'active' : ''}" data-set-accent="coral">
            <span class="swatch-dot coral"></span> Coral
          </button>
        </div>
      </div>
    </section>

    <!-- Your Bank for Zelle (Default Amex, NO Plaid) -->
    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">Your Bank for Zelle</h2>
        <span class="paper-badge">No Plaid</span>
      </div>

      <div class="glass-bubble settings-group">
        <div style="font-size:12.5px;color:var(--text-secondary);">
          Choose which bank opens when you tap 1-tap Zelle handoff.
        </div>
        <div class="bank-grid">${banksHtml}</div>
        ${
          settings.zelleBank === 'other'
            ? `
              <div class="field">
                <label class="field-label" for="set-custom-bank-url">Other Bank URL (Optional)</label>
                <input id="set-custom-bank-url" class="input input-mono" type="url" placeholder="https://yourbank.com" value="${escHtml(settings.customBankUrl || '')}" />
              </div>
            `
            : ''
        }
      </div>
    </section>

    <!-- Profile, E-Receipt Email & 5 Payout Handles + Zelle QR Upload -->
    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">Your Payout Handles</h2>
      </div>

      <form id="settings-profile-form" class="glass-bubble settings-group">
        <div class="field">
          <label class="field-label" for="sp-name">Display Name (shown on Guest QR)</label>
          <input id="sp-name" class="input" type="text" value="${escHtml(profile.name || '')}" placeholder="Alex" />
        </div>

        <div class="field">
          <label class="field-label" for="sp-email">Personal E-Receipt Email</label>
          <input id="sp-email" class="input input-mono" type="email" value="${escHtml(profile.checkoutEmail || 'alex@r.tabby.app')}" placeholder="alex@r.tabby.app" />
        </div>

        <div class="divider-line"></div>

        <div class="field">
          <label class="field-label" for="sp-zelle">Zelle (Email or Phone)</label>
          <input id="sp-zelle" class="input input-mono" type="text" value="${escHtml(h.zelle || '')}" placeholder="you@email.com" />
        </div>

        <div class="field">
          <label class="field-label" for="sp-venmo">Venmo</label>
          <input id="sp-venmo" class="input input-mono" type="text" value="${escHtml(h.venmo || '')}" placeholder="@username" />
        </div>

        <div class="field">
          <label class="field-label" for="sp-applecash">Apple Cash (Phone or Email)</label>
          <input id="sp-applecash" class="input input-mono" type="text" value="${escHtml(h.appleCash || '')}" placeholder="+1 (415) 555-0100" />
        </div>

        <div class="field">
          <label class="field-label" for="sp-cashapp">Cash App</label>
          <input id="sp-cashapp" class="input input-mono" type="text" value="${escHtml(h.cashApp || '')}" placeholder="$cashtag" />
        </div>

        <div class="field">
          <label class="field-label" for="sp-paypal">PayPal</label>
          <input id="sp-paypal" class="input input-mono" type="text" value="${escHtml(h.paypal || '')}" placeholder="username" />
        </div>

        <!-- Upload Bank Zelle QR Photo -->
        <div class="field">
          <span class="field-label">Your Bank's Zelle QR Photo</span>
          <div class="zelle-qr-preview">
            ${
              profile.zelleQrDataUrl
                ? `<img class="zelle-qr-thumb" src="${profile.zelleQrDataUrl}" alt="Uploaded Zelle QR" />`
                : `<div class="zelle-qr-thumb" style="display:flex;align-items:center;justify-content:center;color:#9CA3AF;">${icon('qr', 26)}</div>`
            }
            <div style="display:flex;flex-direction:column;gap:6px;flex:1;">
              <label class="btn btn-glass btn-xs" style="align-self:flex-start;cursor:pointer;">
                ${icon('camera', 13)} ${profile.zelleQrDataUrl ? 'Replace QR Photo' : 'Upload Zelle QR'}
                <input id="sp-zelle-qr-input" type="file" accept="image/*" style="display:none;" />
              </label>
              ${
                profile.zelleQrDataUrl
                  ? `<button type="button" id="sp-clear-zelle-qr" class="btn btn-soft btn-xs" style="align-self:flex-start;">Remove Photo</button>`
                  : `<span style="font-size:11.5px;color:var(--text-muted);">Screenshot your Zelle QR from your bank app.</span>`
              }
            </div>
          </div>
        </div>

        <button type="submit" class="btn btn-primary btn-block">Save Profile &amp; Handles</button>
      </form>
    </section>

    <!-- Data Controls -->
    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">Data</h2>
      </div>
      <div class="glass-bubble settings-group">
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">Clear All Bills &amp; Friends</span>
            <span class="settings-row-sub">Removes all bills, groups &amp; friends (keeps your profile &amp; handles)</span>
          </div>
          <button type="button" id="btn-clear-all-data" class="btn btn-red btn-sm">Clear</button>
        </div>
      </div>
    </section>
  `;

  // Account: Sync Now & Sign Out
  const syncNowBtn = container.querySelector('#btn-sync-now');
  if (syncNowBtn) {
    syncNowBtn.addEventListener('click', async () => {
      await pushToCloud();
      await pullFromCloud();
      showToast('Synced with cloud ✓', 'success');
    });
  }

  const signOutBtn = container.querySelector('#btn-sign-out');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      await signOut();
      showToast('Signed out', 'info');
    });
  }

  // Theme toggle
  container.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTheme = btn.getAttribute('data-set-theme');
      updateSettings({ theme: nextTheme });
      showToast(nextTheme === 'dark' ? 'OLED Dark Glass enabled' : 'Light Glass enabled', 'info');
    });
  });

  // Accent switcher
  container.querySelectorAll('[data-set-accent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const accent = btn.getAttribute('data-set-accent');
      updateSettings({ accent });
    });
  });

  // Bank selector
  container.querySelectorAll('[data-select-bank]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bankId = btn.getAttribute('data-select-bank');
      updateSettings({ zelleBank: bankId });
      showToast(`Zelle bank set to ${btn.textContent.trim()}`, 'success');
    });
  });

  const customBankInput = container.querySelector('#set-custom-bank-url');
  if (customBankInput) {
    customBankInput.addEventListener('change', () => {
      updateSettings({ customBankUrl: customBankInput.value.trim() });
    });
  }

  // Zelle QR upload (auto-resize to max 380px so it stays lightweight in localStorage)
  const qrInput = container.querySelector('#sp-zelle-qr-input');
  if (qrInput) {
    qrInput.addEventListener('change', async () => {
      const file = qrInput.files?.[0];
      if (!file) return;
      try {
        const compressed = await resizeImageToDataUrl(file, 380);
        updateProfile({ zelleQrDataUrl: compressed });
        showToast('Zelle QR photo saved ✓', 'success');
      } catch {
        showToast('Could not read QR image', 'error');
      }
    });
  }

  const clearQrBtn = container.querySelector('#sp-clear-zelle-qr');
  if (clearQrBtn) {
    clearQrBtn.addEventListener('click', () => {
      updateProfile({ zelleQrDataUrl: '' });
      showToast('Removed Zelle QR photo', 'info');
    });
  }

  // Save profile & payout handles
  container.querySelector('#settings-profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    updateProfile({
      name: container.querySelector('#sp-name').value.trim() || 'Alex',
      checkoutEmail: container.querySelector('#sp-email').value.trim() || 'alex@r.tabby.app',
      handles: {
        zelle: container.querySelector('#sp-zelle').value.trim(),
        venmo: container.querySelector('#sp-venmo').value.trim(),
        appleCash: container.querySelector('#sp-applecash').value.trim(),
        cashApp: container.querySelector('#sp-cashapp').value.trim(),
        paypal: container.querySelector('#sp-paypal').value.trim(),
      },
    });
    showToast('Saved profile & payout handles ✓', 'success');
  });

  // Clear All Data (two-tap confirmation to avoid accidental wipes)
  const clearBtn = container.querySelector('#btn-clear-all-data');
  let armedClear = false;
  clearBtn.addEventListener('click', () => {
    if (!armedClear) {
      armedClear = true;
      clearBtn.textContent = 'Confirm Clear';
      showToast('Tap "Confirm Clear" again to erase bills & friends', 'info');
      window.setTimeout(() => {
        armedClear = false;
        if (clearBtn.isConnected) clearBtn.textContent = 'Clear';
      }, 4000);
      return;
    }
    clearAllData();
    showToast('Cleared all bills, groups & friends', 'info');
  });
}

function resizeImageToDataUrl(file, maxSize = 380) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
