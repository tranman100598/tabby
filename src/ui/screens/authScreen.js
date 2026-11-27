import {
  createAccount,
  enterDemoMode,
  signInWithGoogle,
  signInWithPassword,
} from '../../data/auth.js';
import { isSupabaseConfigured } from '../../data/supabaseClient.js';
import { escHtml } from '../../utils/format.js';
import { showToast } from '../toast.js';

const GOOGLE_G_SVG = `
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"/>
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"/>
    <path fill="#FBBC05" d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.29a12 12 0 0 0 0 10.8l4-3.1z"/>
    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.29 6.6l4 3.1c.94-2.84 3.59-4.95 6.71-4.95z"/>
  </svg>
`;

/**
 * Liquid Glass Auth Screen:
 * - Google Sign-In ONLY (social provider)
 * - Plus Email + Password OR Phone Number + Password for Sign In & Account Creation
 */
export function renderAuthScreen(container) {
  let mode = 'signin'; // 'signin' | 'signup'
  let channel = 'email'; // 'email' | 'phone'
  let busy = false;
  let errorMsg = '';
  let infoMsg = '';
  let showPassword = false;
  let draftName = '';
  let draftIdentifier = '';
  let draftPassword = '';

  const cloudReady = isSupabaseConfigured();

  const render = () => {
    container.classList.add('auth-mode');
    container.innerHTML = `
      <div class="auth-stage">
        <div class="auth-brand">
          <img src="/icon.svg" alt="Tabby" class="auth-logo" />
          <h1 class="auth-heading">Tabby</h1>
          <p class="auth-tagline">Split receipts &amp; pay friends — zero fees.</p>
        </div>

        <div class="glass-bubble auth-card">
          <!-- Google Sign-In ONLY -->
          <button type="button" id="btn-google-signin" class="btn-google" ${busy ? 'disabled' : ''}>
            ${GOOGLE_G_SVG}
            <span>Continue with Google</span>
          </button>

          <div class="auth-divider"><span>or with password</span></div>

          <!-- Sign In / Create Account -->
          <div class="segmented" role="tablist" aria-label="Account mode">
            <button type="button" id="auth-tab-signin" class="segmented-btn ${mode === 'signin' ? 'active' : ''}" data-auth-mode="signin">
              Sign In
            </button>
            <button type="button" id="auth-tab-signup" class="segmented-btn ${mode === 'signup' ? 'active' : ''}" data-auth-mode="signup">
              Create Account
            </button>
          </div>

          <!-- Email / Phone Switcher -->
          <div class="auth-channel-row" role="group" aria-label="Email or Phone">
            <button type="button" id="auth-ch-email" class="select-chip ${channel === 'email' ? 'active' : ''}" data-auth-channel="email" style="flex:1;justify-content:center;">
              Email
            </button>
            <button type="button" id="auth-ch-phone" class="select-chip ${channel === 'phone' ? 'active' : ''}" data-auth-channel="phone" style="flex:1;justify-content:center;">
              Phone Number
            </button>
          </div>

          ${
            errorMsg
              ? `<div class="auth-banner error" role="alert">${escHtml(errorMsg)}</div>`
              : ''
          }
          ${
            infoMsg
              ? `<div class="auth-banner info" role="status">${escHtml(infoMsg)}</div>`
              : ''
          }

          <form id="auth-password-form" style="display:flex;flex-direction:column;gap:11px;">
            ${
              mode === 'signup'
                ? `
                  <div class="field">
                    <label class="field-label" for="auth-name">Your Name</label>
                    <input id="auth-name" class="input" type="text" autocomplete="name" required placeholder="e.g. Alex Chen" value="${escHtml(draftName)}" />
                  </div>
                `
                : ''
            }

            <div class="field">
              <label class="field-label" for="auth-identifier">
                ${channel === 'phone' ? 'Phone Number' : 'Email Address'}
              </label>
              <input
                id="auth-identifier"
                class="input ${channel === 'phone' ? 'input-mono' : ''}"
                type="${channel === 'phone' ? 'tel' : 'email'}"
                autocomplete="${channel === 'phone' ? 'tel' : 'email'}"
                required
                placeholder="${channel === 'phone' ? '+1 (415) 555-0142' : 'you@example.com'}"
                value="${escHtml(draftIdentifier)}"
              />
            </div>

            <div class="field">
              <label class="field-label" for="auth-password">Password</label>
              <div class="password-field-wrap">
                <input
                  id="auth-password"
                  class="input"
                  type="${showPassword ? 'text' : 'password'}"
                  autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}"
                  minlength="6"
                  required
                  placeholder="${mode === 'signup' ? 'At least 6 characters' : 'Enter password'}"
                  value="${escHtml(draftPassword)}"
                  style="padding-right:64px;"
                />
                <button type="button" id="btn-toggle-pw" class="password-toggle-btn">
                  ${showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <button type="submit" id="btn-auth-submit" class="btn btn-primary btn-block" style="margin-top:4px;padding:14px 18px;" ${busy ? 'disabled' : ''}>
              ${
                busy
                  ? 'Please wait…'
                  : mode === 'signup'
                  ? 'Create Account'
                  : 'Sign In'
              }
            </button>
          </form>
        </div>

        <div class="auth-footer">
          <button type="button" id="btn-explore-demo" class="btn btn-glass btn-sm">
            Try Demo Data Without Account
          </button>
          <div class="auth-sync-hint">
            ${
              cloudReady
                ? 'Cloud sync connected via Supabase'
                : 'Local accounts active now • Add Supabase env vars on Vercel for Google Sign-In & cloud sync'
            }
          </div>
        </div>
      </div>
    `;

    // Bind Google Sign-In
    container.querySelector('#btn-google-signin').addEventListener('click', async () => {
      errorMsg = '';
      infoMsg = '';
      busy = true;
      render();
      try {
        await signInWithGoogle();
      } catch (err) {
        errorMsg = err?.message || 'Google Sign-In failed.';
        busy = false;
        render();
      }
    });

    // Mode tabs
    container.querySelectorAll('[data-auth-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.getAttribute('data-auth-mode');
        errorMsg = '';
        infoMsg = '';
        render();
      });
    });

    // Channel switch (Email vs Phone)
    container.querySelectorAll('[data-auth-channel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-auth-channel');
        if (next !== channel) {
          channel = next;
          draftIdentifier = '';
          errorMsg = '';
          infoMsg = '';
          render();
        }
      });
    });

    // Keep draft values synced across rerenders
    const nameEl = container.querySelector('#auth-name');
    if (nameEl) {
      nameEl.addEventListener('input', () => {
        draftName = nameEl.value;
      });
    }
    const idEl = container.querySelector('#auth-identifier');
    idEl.addEventListener('input', () => {
      draftIdentifier = idEl.value;
    });
    const pwEl = container.querySelector('#auth-password');
    pwEl.addEventListener('input', () => {
      draftPassword = pwEl.value;
    });

    container.querySelector('#btn-toggle-pw').addEventListener('click', () => {
      showPassword = !showPassword;
      render();
    });

    // Submit email/phone + password
    container.querySelector('#auth-password-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      errorMsg = '';
      infoMsg = '';
      busy = true;
      render();

      try {
        if (mode === 'signup') {
          const result = await createAccount({
            name: draftName,
            channel,
            identifier: draftIdentifier,
            password: draftPassword,
          });
          if (result.needsVerification) {
            infoMsg = result.message;
            mode = 'signin';
            busy = false;
            render();
            return;
          }
          showToast(`Welcome to Tabby, ${result.user.name}!`, 'success');
        } else {
          const user = await signInWithPassword({
            channel,
            identifier: draftIdentifier,
            password: draftPassword,
          });
          showToast(`Welcome back, ${user.name}!`, 'success');
        }
      } catch (err) {
        errorMsg = err?.message || 'Authentication failed.';
        busy = false;
        render();
      }
    });

    // Explore Demo button
    container.querySelector('#btn-explore-demo').addEventListener('click', () => {
      enterDemoMode();
      showToast('Exploring Tabby with sample data', 'info');
    });
  };

  render();
}
