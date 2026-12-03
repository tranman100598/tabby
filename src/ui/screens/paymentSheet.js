import QRCode from 'qrcode';
import { getState, settleWithFriend, toggleReceiptPaidStatus } from '../../data/store.js';
import { getBankById } from '../../data/banks.js';
import {
  armPaymentHandoff,
  buildAppleCashSmsLink,
  buildCashAppLink,
  buildPayPalLink,
  buildVenmoLink,
  getZelleBankLaunchUrl,
} from '../../utils/payment.js';
import { copyText, escHtml, fmtMoney } from '../../utils/format.js';
import { openSheet } from '../modal.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';

/**
 * Open the 5-App Payment Handoff sheet (Zelle, Venmo, Cash App, PayPal, Apple Cash).
 * Uses real <a> Universal Links so iOS Safari / Home Screen PWAs never block launches
 * and open native banking/payment apps directly when installed.
 */
export function openPaymentHandoffSheet({
  recipientId = null,
  recipientName = 'Friend',
  handles = {},
  zelleQrDataUrl = '',
  amount = 0,
  note = 'Tabby split',
  receiptId = null,
  onConfirmed = null,
}) {
  const { settings } = getState();
  const selectedBank = getBankById(settings.zelleBank);
  const bankLaunchUrl = getZelleBankLaunchUrl(settings.zelleBank, settings.customBankUrl);

  const zelleHandle = handles?.zelle || '';
  const venmoUrl = buildVenmoLink(handles?.venmo, amount, note);
  const cashAppUrl = buildCashAppLink(handles?.cashApp, amount);
  const paypalUrl = buildPayPalLink(handles?.paypal, amount);
  const appleCashUrl = buildAppleCashSmsLink(handles?.appleCash, amount, note);

  const sheet = openSheet({
    id: 'payment-handoff-sheet',
    title: `Pay ${recipientName}`,
    bodyHtml: `
      <div class="glass-bubble" style="padding:14px 16px;display:flex;align-items:center;justify-content:space-between;">
        <div>
          <div style="font-size:12px;color:var(--text-secondary);font-weight:600;">Amount Due</div>
          <div class="mono" style="font-size:28px;font-weight:800;letter-spacing:-0.03em;">${fmtMoney(amount)}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:12px;color:var(--text-muted);">${escHtml(note)}</div>
          <div style="font-size:11.5px;color:var(--accent);font-weight:600;margin-top:2px;">1-Tap Handoff • No Fees</div>
        </div>
      </div>

      <div class="pay-app-list">
        <!-- 1. Zelle -->
        <div class="pay-app-card">
          <div class="pay-app-top">
            <div class="pay-app-brand">
              <div class="pay-brand-dot zelle">Z</div>
              <div>
                <div style="font-weight:700;font-size:14.5px;">Zelle</div>
                <div class="pay-handle-text">${escHtml(zelleHandle || 'No Zelle email/phone saved')}</div>
              </div>
            </div>
            ${
              zelleHandle
                ? `<button type="button" class="btn btn-soft btn-xs" id="btn-copy-zelle">${icon('copy', 13)} Copy</button>`
                : ''
            }
          </div>

          ${
            zelleQrDataUrl || zelleHandle
              ? `
                <div style="display:flex;align-items:center;gap:12px;padding:10px;border-radius:14px;background:var(--bg-chip);">
                  <div id="zelle-qr-box" style="width:74px;height:74px;background:#fff;border-radius:10px;padding:4px;display:flex;align-items:center;justify-content:center;flex-shrink:0;"></div>
                  <div style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--text-secondary);">
                    <strong style="color:var(--text);font-size:12.5px;">Scannable Zelle QR</strong>
                    <span>${
                      zelleQrDataUrl
                        ? 'Using uploaded bank Zelle QR.'
                        : 'Scan in your banking app or copy handle above.'
                    }</span>
                  </div>
                </div>
              `
              : ''
          }

          <div style="display:flex;gap:8px;">
            <a
              href="${escHtml(bankLaunchUrl)}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-primary btn-sm"
              style="flex:1;text-decoration:none;"
              id="btn-launch-bank"
            >
              ${icon('external', 14)} Open ${escHtml(selectedBank.name)} for Zelle
            </a>
          </div>
        </div>

        <!-- 2. Venmo -->
        <div class="pay-app-card">
          <div class="pay-app-top">
            <div class="pay-app-brand">
              <div class="pay-brand-dot venmo">V</div>
              <div>
                <div style="font-weight:700;font-size:14.5px;">Venmo</div>
                <div class="pay-handle-text">${escHtml(handles?.venmo || 'Not set')}</div>
              </div>
            </div>
            ${
              venmoUrl
                ? `<a href="${escHtml(venmoUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-accent-soft btn-sm" style="text-decoration:none;" data-pay-method="Venmo">Pay ${fmtMoney(amount)}</a>`
                : `<span style="font-size:12px;color:var(--text-muted);">Add handle</span>`
            }
          </div>
        </div>

        <!-- 3. Apple Cash -->
        <div class="pay-app-card">
          <div class="pay-app-top">
            <div class="pay-app-brand">
              <div class="pay-brand-dot applecash"></div>
              <div>
                <div style="font-weight:700;font-size:14.5px;">Apple Cash</div>
                <div class="pay-handle-text">${escHtml(handles?.appleCash || 'Not set')}</div>
              </div>
            </div>
            ${
              appleCashUrl
                ? `<a href="${escHtml(appleCashUrl)}" class="btn btn-accent-soft btn-sm" style="text-decoration:none;" data-pay-method="Apple Cash">Messages</a>`
                : `<span style="font-size:12px;color:var(--text-muted);">Add phone</span>`
            }
          </div>
        </div>

        <!-- 4. Cash App -->
        <div class="pay-app-card">
          <div class="pay-app-top">
            <div class="pay-app-brand">
              <div class="pay-brand-dot cashapp">$</div>
              <div>
                <div style="font-weight:700;font-size:14.5px;">Cash App</div>
                <div class="pay-handle-text">${escHtml(handles?.cashApp || 'Not set')}</div>
              </div>
            </div>
            ${
              cashAppUrl
                ? `<a href="${escHtml(cashAppUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-accent-soft btn-sm" style="text-decoration:none;" data-pay-method="Cash App">Pay ${fmtMoney(amount)}</a>`
                : `<span style="font-size:12px;color:var(--text-muted);">Add $cashtag</span>`
            }
          </div>
        </div>

        <!-- 5. PayPal -->
        <div class="pay-app-card">
          <div class="pay-app-top">
            <div class="pay-app-brand">
              <div class="pay-brand-dot paypal">P</div>
              <div>
                <div style="font-weight:700;font-size:14.5px;">PayPal</div>
                <div class="pay-handle-text">${escHtml(handles?.paypal ? `paypal.me/${handles.paypal.replace(/^@/, '')}` : 'Not set')}</div>
              </div>
            </div>
            ${
              paypalUrl
                ? `<a href="${escHtml(paypalUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-accent-soft btn-sm" style="text-decoration:none;" data-pay-method="PayPal">Pay ${fmtMoney(amount)}</a>`
                : `<span style="font-size:12px;color:var(--text-muted);">Add handle</span>`
            }
          </div>
        </div>
      </div>

      <button type="button" class="btn btn-green btn-block" id="btn-manual-mark-paid">
        ${icon('check', 16)} I Already Paid ${escHtml(recipientName)} (${fmtMoney(amount)})
      </button>
    `,
    onMount: (entry) => {
      // Render Zelle QR (uploaded photo OR generated QR)
      const qrBox = entry.bodyEl.querySelector('#zelle-qr-box');
      if (qrBox) {
        if (zelleQrDataUrl) {
          qrBox.innerHTML = `<img src="${zelleQrDataUrl}" alt="Zelle QR" style="width:66px;height:66px;object-fit:contain;border-radius:6px;" />`;
        } else if (zelleHandle) {
          const canvas = document.createElement('canvas');
          qrBox.appendChild(canvas);
          QRCode.toCanvas(
            canvas,
            `zelle:${zelleHandle}`,
            { width: 66, margin: 1, color: { dark: '#111827', light: '#FFFFFF' } },
            () => {}
          );
        }
      }

      // Copy Zelle handle
      const copyBtn = entry.bodyEl.querySelector('#btn-copy-zelle');
      if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
          await copyText(zelleHandle);
          showToast(`Copied Zelle: ${zelleHandle}`, 'success');
        });
      }

      // Launch configured Bank for Zelle (native <a> navigation never blocked on iOS!)
      const bankLink = entry.bodyEl.querySelector('#btn-launch-bank');
      if (bankLink) {
        bankLink.addEventListener('click', () => {
          if (zelleHandle) copyText(zelleHandle);
          armPaymentHandoff({
            recipientId,
            recipientName,
            amount,
            method: `Zelle (${selectedBank.name})`,
            receiptId,
            onConfirmed,
          });
          showToast(
            zelleHandle
              ? `Copied Zelle handle — opening ${selectedBank.name}`
              : `Opening ${selectedBank.name}`,
            'info'
          );
          window.setTimeout(() => entry.close(), 120);
        });
      }

      // Venmo / Apple Cash / Cash App / PayPal native links
      entry.bodyEl.querySelectorAll('[data-pay-method]').forEach((link) => {
        link.addEventListener('click', () => {
          const method = link.getAttribute('data-pay-method');
          armPaymentHandoff({
            recipientId,
            recipientName,
            amount,
            method,
            receiptId,
            onConfirmed,
          });
          showToast(`Opening ${method}…`, 'info');
          window.setTimeout(() => entry.close(), 120);
        });
      });

      // Manual confirmation fallback
      entry.bodyEl.querySelector('#btn-manual-mark-paid').addEventListener('click', () => {
        confirmPaymentSettlement({
          recipientId,
          recipientName,
          amount,
          method: 'Manual',
          receiptId,
          onConfirmed,
        });
        entry.close();
      });
    },
  });

  return sheet;
}

/**
 * Frosted Liquid Glass "Welcome back — Did your payment go through?" confirmation sheet
 * triggered automatically by visibilitychange / window.focus after a payment handoff.
 */
export function openWelcomeBackSheet(handoff) {
  openSheet({
    id: 'welcome-back-sheet',
    title: 'Welcome back',
    bodyHtml: `
      <div class="glass-bubble" style="padding:18px;text-align:center;display:flex;flex-direction:column;gap:8px;align-items:center;">
        <div style="width:48px;height:48px;border-radius:50%;background:var(--green-soft);color:var(--green);display:flex;align-items:center;justify-content:center;">
          ${icon('check', 24)}
        </div>
        <div style="font-size:17px;font-weight:750;letter-spacing:-0.02em;">Did your payment go through?</div>
        <div style="font-size:13.5px;color:var(--text-secondary);">
          Sending <strong class="mono">${fmtMoney(handoff.amount)}</strong> to <strong>${escHtml(handoff.recipientName)}</strong> via ${escHtml(handoff.method)}
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <button type="button" class="btn btn-primary btn-block" id="btn-confirm-went-through">
          ${icon('check', 16)} Yes, Mark Paid ✓
        </button>
        <button type="button" class="btn btn-soft btn-block" id="btn-not-yet">
          Not Yet
        </button>
      </div>
    `,
    onMount: (entry) => {
      entry.bodyEl.querySelector('#btn-confirm-went-through').addEventListener('click', () => {
        confirmPaymentSettlement(handoff);
        entry.close();
      });
      entry.bodyEl.querySelector('#btn-not-yet').addEventListener('click', () => {
        showToast('No problem — balance left open', 'info');
        entry.close();
      });
    },
  });
}

function confirmPaymentSettlement(handoff) {
  if (typeof handoff.onConfirmed === 'function') {
    handoff.onConfirmed(handoff);
    return;
  }
  if (handoff.recipientId) {
    settleWithFriend(handoff.recipientId, 'paid', handoff.method || 'Zelle', handoff.receiptId || null);
    showToast(`Marked ${fmtMoney(handoff.amount)} paid to ${handoff.recipientName} ✓`, 'success');
  } else if (handoff.receiptId) {
    toggleReceiptPaidStatus(handoff.receiptId, 'me');
    showToast('Marked paid ✓', 'success');
  }
}
