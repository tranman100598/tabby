import { getBankById } from '../data/banks.js';
import { copyText, fmtMoney } from './format.js';

/**
 * Payment deep links for all 5 apps (Zelle, Venmo, Apple Cash, Cash App, PayPal)
 * plus friendly $0 Nudge (Web Share API / sms:) and real visibilitychange/focus auto-return detector.
 */

export function cleanHandle(handle, prefix = '') {
  const val = String(handle || '').trim();
  if (!val) return '';
  if (prefix && val.startsWith(prefix)) return val.slice(prefix.length);
  return val;
}

export function buildVenmoLink(handle, amount, note) {
  const user = cleanHandle(handle, '@');
  if (!user) return null;
  const amt = (Number(amount) || 0).toFixed(2);
  const encodedNote = encodeURIComponent(note || 'Tabby split');
  return {
    deepLink: `venmo://paycharge?txn=pay&recipients=${encodeURIComponent(user)}&amount=${amt}&note=${encodedNote}`,
    webFallback: `https://venmo.com/${encodeURIComponent(user)}?txn=pay&amount=${amt}&note=${encodedNote}`,
  };
}

export function buildCashAppLink(handle, amount) {
  const tag = cleanHandle(handle, '$');
  if (!tag) return null;
  const amt = (Number(amount) || 0).toFixed(2);
  return `https://cash.app/$${encodeURIComponent(tag)}/${amt}`;
}

export function buildPayPalLink(handle, amount) {
  const user = cleanHandle(handle, '@').replace(/^https?:\/\/(www\.)?paypal\.me\//i, '');
  if (!user) return null;
  const amt = (Number(amount) || 0).toFixed(2);
  return `https://paypal.me/${encodeURIComponent(user)}/${amt}`;
}

export function buildAppleCashSmsLink(phoneOrEmail, amount, note) {
  const target = String(phoneOrEmail || '').trim();
  if (!target) return null;
  const body = `Sending ${fmtMoney(amount)} via Apple Cash for ${note || 'our Tabby split'}!`;
  return `sms:${encodeURIComponent(target)}&body=${encodeURIComponent(body)}`;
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

  if (phone) {
    const cleanPhone = String(phone).replace(/[^0-9+]/g, '');
    if (cleanPhone) {
      window.location.href = `sms:${cleanPhone}&body=${encodeURIComponent(text)}`;
      return { method: 'sms', text };
    }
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
