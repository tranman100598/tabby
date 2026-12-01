import {
  createAccount,
  enterDemoMode,
  resendPhoneOtp,
  signInWithGoogle,
  signInWithPassword,
  verifyPhoneOtp,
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
 * - Email + Password OR Phone Number + Password for Sign In & Account Creation
 * - 6-Digit SMS OTP Verification screen with native iOS autocomplete="one-time-code" AutoFill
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

  // 6-digit SMS verification state
  let pendingPhoneVerify = null; // { phone: '+14155550199' }
  let otpCode = '';
  let resendCooldown = 0;
  let cooldownTimer = null;

  const cloudReady = isSupabaseConfigured();

  const stopCooldown = () => {
    if (cooldownTimer) {
      window.clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
    resendCooldown = 0;
  };

  const startCooldown = (seconds = 30) => {
    stopCooldown();
    resendCooldown = seconds;
    cooldownTimer = window.setInterval(() => {
      resendCooldown = Math.max(0, resendCooldown - 1);
      const resendBtn = container.querySelector('#btn-resend-otp');
      if (resendBtn) {
        resendBtn.disabled = resendCooldown > 0 || busy;
        resendBtn.textContent =
          resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend SMS Code';
      }
      if (resendCooldown <= 0) stopCooldown();
    }, 1000);
  };

  const submitOtpVerification = async () => {
    if (!pendingPhoneVerify || busy) return;
    const digits = otpCode.replace(/\D/g, '');
    if (digits.length !== 6) {
      errorMsg = 'Enter all 6 digits from your SMS message.';
      render();
      return;
    }
    errorMsg = '';
    infoMsg = '';
    busy = true;
    render();
    try {
      const user = await verifyPhoneOtp({
        phone: pendingPhoneVerify.phone,
        token: digits,
      });
      stopCooldown();
      showToast(`Phone verified — welcome, ${user.name}!`, 'success');
    } catch (err) {
      errorMsg = err?.message || 'Verification failed. Please try again.';
      busy = false;
      render();
    }
  };

  const renderOtpScreen = () => {
    container.classList.add('auth-mode');
    container.innerHTML = `
      <div class="auth-stage">
        <div class="auth-brand">
          <img src="/icon.svg" alt="Tabby" class="auth-logo" />
          <h1 class="auth-heading">Verify Phone</h1>
          <p class="auth-tagline">
            We texted a 6-digit code to <strong class="mono">${escHtml(pendingPhoneVerify.phone)}</strong>
          </p>
        </div>

        <div class="glass-bubble auth-card">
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

          <form id="otp-verify-form" style="display:flex;flex-direction:column;gap:14px;">
            <div class="field">
              <label class="field-label" for="auth-otp-input" style="text-align:center;">
                6-Digit SMS Verification Code
              </label>
              <input
                id="auth-otp-input"
                class="input otp-input"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                maxlength="6"
                autocomplete="one-time-code"
                autofocus
                required
                placeholder="••••••"
                value="${escHtml(otpCode)}"
              />
            </div>

            <button type="submit" id="btn-verify-otp" class="btn btn-primary btn-block" style="padding:14px 18px;" ${busy ? 'disabled' : ''}>
              ${busy ? 'Verifying…' : 'Verify & Continue'}
            </button>

            <div style="display:flex;gap:8px;">
              <button type="button" id="btn-resend-otp" class="btn btn-glass btn-sm" style="flex:1;" ${resendCooldown > 0 || busy ? 'disabled' : ''}>
                ${resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend SMS Code'}
              </button>
              <button type="button" id="btn-otp-back" class="btn btn-soft btn-sm" style="flex:1;" ${busy ? 'disabled' : ''}>
                ← Back
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    const otpInput = container.querySelector('#auth-otp-input');
    otpInput.focus();
    otpInput.addEventListener('input', () => {
      const clean = otpInput.value.replace(/\D/g, '').slice(0, 6);
      if (otpInput.value !== clean) otpInput.value = clean;
      otpCode = clean;
      if (clean.length === 6) {
        submitOtpVerification();
      }
    });

    container.querySelector('#otp-verify-form').addEventListener('submit', (e) => {
      e.preventDefault();
      submitOtpVerification();
    });

    container.querySelector('#btn-resend-otp').addEventListener('click', async () => {
      if (resendCooldown > 0 || busy) return;
      errorMsg = '';
      infoMsg = '';
      busy = true;
      render();
      try {
        await resendPhoneOtp(pendingPhoneVerify.phone);
        infoMsg = `Sent a fresh 6-digit code to ${pendingPhoneVerify.phone}.`;
        busy = false;
        startCooldown(30);
        render();
      } catch (err) {
        errorMsg = err?.message || 'Could not resend SMS code.';
        busy = false;
        render();
      }
    });

    container.querySelector('#btn-otp-back').addEventListener('click', () => {
      stopCooldown();
      pendingPhoneVerify = null;
      otpCode = '';
      errorMsg = '';
      infoMsg = '';
      render();
    });
  };

  const render = () => {
    if (pendingPhoneVerify) {
      renderOtpScreen();
      return;
    }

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
            busy = false;
            if (result.channel === 'phone' && result.phone) {
              pendingPhoneVerify = { phone: result.phone };
              otpCode = '';
              infoMsg = '';
              startCooldown(30);
            } else {
              infoMsg = result.message;
              mode = 'signin';
            }
            render();
            return;
          }
          showToast(`Welcome to Tabby, ${result.user.name}!`, 'success');
        } else {
          const result = await signInWithPassword({
            channel,
            identifier: draftIdentifier,
            password: draftPassword,
          });
          if (result.needsVerification && result.channel === 'phone' && result.phone) {
            busy = false;
            pendingPhoneVerify = { phone: result.phone };
            otpCode = '';
            infoMsg = result.message || '';
            startCooldown(30);
            render();
            return;
          }
          showToast(`Welcome back, ${result.user.name}!`, 'success');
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
