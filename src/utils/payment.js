import { getBankById } from '../data/banks.js';
import { copyText, fmtMoney } from './format.js';

/**
 * Payment links for all 5 apps (Zelle, Venmo, Apple Cash, Cash App, PayPal)
 * plus friendly $0 Nudge (Web Share API / sms:) and real visibilitychange/focus auto-return detector.
 */

export function cleanHandle(handle, prefix = '') {
  const val = String(handle || '').trim();
  if (!val) return '';
  if (prefix && val.startsWith(prefix)) return val.slice(prefix.length);
  return val;
}

function cleanSmsRecipient(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  // Preserve iMessage email addresses as-is
  if (val.includes('@')) return val;
  // Strip spaces, dashes, and parentheses from phone numbers for iOS Messages
  return val.replace(/[^0-9+]/g, '');
}

/**
 * Venmo Universal Link: opens the native Venmo app when installed on iOS/Android
 * and falls back cleanly to Venmo web without triggering an invalid-address error.
 */
export function buildVenmoLink(handle, amount, note) {
  const user = cleanHandle(handle, '@')
    .replace(/^https?:\/\/(www\.)?(account\.)?venmo\.com\/(u\/)?/i, '')
    .replace(/\/+$/, '');
  if (!user) return null;
  const amt = (Number(amount) || 0).toFixed(2);
  const encodedNote = encodeURIComponent(note || 'Tabby split');
  return `https://venmo.com/${encodeURIComponent(user)}?txn=pay&amount=${amt}&note=${encodedNote}&audience=private`;
}

export function buildCashAppLink(handle, amount) {
  const tag = cleanHandle(handle, '$')
    .replace(/^https?:\/\/(www\.)?cash\.app\/\$?/i, '')
    .replace(/\/+$/, '');
  if (!tag) return null;
  const amt = (Number(amount) || 0).toFixed(2);
  return `https://cash.app/$${encodeURIComponent(tag)}/${amt}`;
}

export function buildPayPalLink(handle, amount) {
  const user = cleanHandle(handle, '@')
    .replace(/^https?:\/\/(www\.)?paypal\.me\//i, '')
    .replace(/\/+$/, '');
  if (!user) return null;
  const amt = (Number(amount) || 0).toFixed(2);
  return `https://paypal.me/${encodeURIComponent(user)}/${amt}`;
}

export function buildAppleCashSmsLink(phoneOrEmail, amount, note) {
  const target = cleanSmsRecipient(phoneOrEmail);
  if (!target) return null;
  const body = `Sending ${fmtMoney(amount)} via Apple Cash for ${note || 'our Tabby split'}!`;
  return `sms:${target}?&body=${encodeURIComponent(body)}`;
}

export function getZelleBankLaunchUrl(bankId, customBankUrl) {
  if (bankId === 'other' && customBankUrl) {
    return /^https?:\/\//i.test(customBankUrl) ? customBankUrl : `https://${customBankUrl}`;
  }
  const bank = getBankById(bankId);
  return bank.url;
}

/**
 * Friendly $0 Nudge via Web Share API, falling back to sms: or clipboard.
 */
export async function sendFriendlyNudge({ friendName, phone, amount, myHandles, note }) {
  const preferredHandle =
    myHandles?.zelle
      ? `Zelle: ${myHandles.zelle}`
      : myHandles?.venmo
      ? `Venmo: ${myHandles.venmo}`
      : myHandles?.appleCash
      ? `Apple Cash: ${myHandles.appleCash}`
      : myHandles?.cashApp
      ? `Cash App: ${myHandles.cashApp}`
      : myHandles?.paypal
      ? `PayPal: paypal.me/${cleanHandle(myHandles.paypal, '@')}`
      : '';

  const text = `Hey ${friendName}! Quick Tabby nudge for ${fmtMoney(amount)}${
    note ? ` (${note})` : ''
  }.${preferredHandle ? ` You can send it to ${preferredHandle}` : ''} No rush!`;

  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Tabby Nudge',
        text,
      });
      return { method: 'share', text };
    } catch (err) {
      if (err && err.name === 'AbortError') return { method: 'cancelled', text };
    }
  }

  const cleanPhone = cleanSmsRecipient(phone);
  if (cleanPhone && !cleanPhone.includes('@')) {
    window.location.href = `sms:${cleanPhone}?&body=${encodeURIComponent(text)}`;
    return { method: 'sms', text };
  }

  await copyText(text);
  return { method: 'clipboard', text };
}

/**
 * Real Auto-Return Detection:
 * Arms a pending handoff before opening Zelle/Venmo/Cash App/PayPal/Apple Cash.
 * When the user returns (document.visibilitychange -> visible OR window.focus),
 * fires the registered callback to pop the "Welcome back — Did your payment go through?" sheet.
 */
let pendingHandoff = null;
let returnHandler = null;
let leftPage = false;

export function registerAutoReturnHandler(fn) {
  returnHandler = fn;
}

export function armPaymentHandoff(details) {
  pendingHandoff = {
    ...details,
    startedAt: Date.now(),
  };
  leftPage = false;
}

export function clearPendingHandoff() {
  pendingHandoff = null;
  leftPage = false;
}

export function getPendingHandoff() {
  return pendingHandoff;
}

export function initAutoReturnListeners() {
  const triggerIfReady = () => {
    if (!pendingHandoff || !returnHandler) return;
    const elapsed = Date.now() - pendingHandoff.startedAt;
    if (leftPage || elapsed >= 1200) {
      const handoff = pendingHandoff;
      pendingHandoff = null;
      leftPage = false;
      returnHandler(handoff);
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (pendingHandoff) leftPage = true;
    } else if (document.visibilityState === 'visible') {
      triggerIfReady();
    }
  });

  window.addEventListener('blur', () => {
    if (pendingHandoff) leftPage = true;
  });

  window.addEventListener('focus', () => {
    triggerIfReady();
  });
}
