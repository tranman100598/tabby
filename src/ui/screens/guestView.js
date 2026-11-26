import { computeGuestShare } from '../../utils/receiptMath.js';
import { downloadReceiptPng } from '../../utils/receiptCanvas.js';
import { escHtml, fmtMoney, fmtReceiptDate } from '../../utils/format.js';
import { renderPaperReceiptHtml } from '../paperReceipt.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';
import { openPaymentHandoffSheet } from './paymentSheet.js';

/**
 * Zero-Account Guest QR View (?guest=<base64url>):
 * - No login, no bottom dock
 * - Enter guest name
 * - Tap food items to claim/unclaim (with proportional tax + tip)
 * - Download PNG receipt card via <canvas>
 * - Email receipt copy via mailto:
 * - Pay Host via 5-App Payment Handoff + rubber PAID ✓ stamp
 */
export function renderGuestView(container, guestReceipt) {
  const storageKey = `tabby_guest_${guestReceipt.id}`;
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) || '{}') || {};
  } catch {
    saved = {};
  }

  let guestName = saved.guestName || '';
  const claimedIds = new Set(Array.isArray(saved.claimedIds) ? saved.claimedIds : []);
  let isPaid = Boolean(saved.isPaid);

  const persist = () => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          guestName,
          claimedIds: Array.from(claimedIds),
          isPaid,
        })
      );
    } catch {
      // ignore storage errors in private Safari
    }
  };

  const render = () => {
    const share = computeGuestShare(guestReceipt, claimedIds);

    const emailSubject = encodeURIComponent(
      `Receipt Copy: ${guestReceipt.merchant} (${fmtMoney(share.guestTotal)})`
    );
    const lines = [
      `${guestReceipt.merchant} — ${fmtReceiptDate(guestReceipt.date)}`,
      `Host: ${guestReceipt.hostName}`,
      `Guest: ${guestName || 'Guest'}`,
      '',
      'Your Claimed Items:',
      ...share.claimedItems.map(
        (it) =>
          `- ${it.name}${it.splitCount > 1 ? ` (1/${it.splitCount})` : ''}: ${fmtMoney(it.myShare)}`
      ),
      '',
      `Subtotal: ${fmtMoney(share.guestSubtotal)}`,
      `Proportional Tax: ${fmtMoney(share.guestTax)}`,
      `Proportional Tip (${share.tipPct}%): ${fmtMoney(share.guestTip)}`,
      `Total: ${fmtMoney(share.guestTotal)}`,
      '',
      'Split with Tabby',
    ];
    const mailtoHref = `mailto:?subject=${emailSubject}&body=${encodeURIComponent(lines.join('\n'))}`;

    container.classList.add('guest-mode');
    container.innerHTML = `
      <h1 class="sr-only">Guest Receipt — ${escHtml(guestReceipt.merchant)}</h1>

      <!-- Zero-Account Guest Header Bubble -->
      <section class="glass-bubble guest-banner">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--accent);">
              Guest Receipt • No Account Needed
            </div>
            <div style="font-size:17px;font-weight:800;letter-spacing:-0.02em;margin-top:2px;">
              Shared by ${escHtml(guestReceipt.hostName)}
            </div>
          </div>
          <a href="${escHtml(window.location.pathname)}" class="btn btn-soft btn-xs" style="text-decoration:none;">
            Open Tabby
          </a>
        </div>

        <div class="field">
          <label class="field-label" for="guest-name-input">Your Name (for your receipt copy)</label>
          <input id="guest-name-input" class="input" type="text" placeholder="Enter your name" value="${escHtml(guestName)}" />
        </div>
      </section>

      <!-- Interactive Tactile Paper Receipt -->
      <section class="section-stack">
        <div class="section-head">
          <h2 class="section-title">Tap Your Items to Claim</h2>
          <span class="mono" style="font-size:12px;color:var(--text-secondary);">${claimedIds.size} selected</span>
        </div>
        ${renderPaperReceiptHtml(guestReceipt, {
          mode: 'guest',
          guestClaimedIds: claimedIds,
          isPaidStamp: isPaid,
        })}
      </section>

      <!-- Live Proportional Tax + Tip Breakdown & Actions -->
      <section class="glass-bubble guest-summary-card">
        <div class="guest-total-line">
          <span style="font-size:14px;font-weight:700;color:var(--text-secondary);">Your Total</span>
          <span class="guest-total-amount" id="guest-total-value">${fmtMoney(share.guestTotal)}</span>
        </div>

        <div class="mono" style="font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;">
          <span>Items ${fmtMoney(share.guestSubtotal)}</span>
          <span>Tax ${fmtMoney(share.guestTax)}</span>
          <span>Tip ${fmtMoney(share.guestTip)}</span>
        </div>

        <button type="button" id="btn-guest-pay-host" class="btn btn-primary btn-block" ${
          share.guestTotal <= 0 ? 'disabled style="opacity:0.55;"' : ''
        }>
          ${isPaid ? `${icon('check', 16)} Paid ${escHtml(guestReceipt.hostName)} ✓` : `Pay ${escHtml(guestReceipt.hostName)} ${fmtMoney(share.guestTotal)}`}
        </button>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" id="btn-guest-download-png" class="btn btn-glass btn-sm">
            ${icon('download', 14)} Save PNG
          </button>
          <a href="${mailtoHref}" id="btn-guest-email-copy" class="btn btn-glass btn-sm" style="text-decoration:none;">
            ${icon('mail', 14)} Email Copy
          </a>
        </div>
      </section>
    `;

    // Bind guest name input
    const nameInput = container.querySelector('#guest-name-input');
    nameInput.addEventListener('input', () => {
      guestName = nameInput.value;
      persist();
    });

    // Bind item claim toggles
    container.querySelectorAll('[data-guest-toggle-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const itemId = btn.getAttribute('data-guest-toggle-item');
        if (claimedIds.has(itemId)) claimedIds.delete(itemId);
        else claimedIds.add(itemId);
        persist();
        render();
      });
    });

    // Bind Pay Host -> 5-App Payment Handoff
    const payBtn = container.querySelector('#btn-guest-pay-host');
    payBtn.addEventListener('click', () => {
      if (share.guestTotal <= 0) {
        showToast('Tap at least one item to claim first', 'info');
        return;
      }
      openPaymentHandoffSheet({
        recipientName: guestReceipt.hostName,
        handles: guestReceipt.hostHandles,
        amount: share.guestTotal,
        note: `${guestReceipt.merchant}${guestName ? ` (${guestName})` : ''}`,
        onConfirmed: () => {
          isPaid = true;
          persist();
          showToast(`Paid ${fmtMoney(share.guestTotal)} to ${guestReceipt.hostName} ✓`, 'success');
          render();
        },
      });
    });

    // Bind PNG receipt download via <canvas>
    container.querySelector('#btn-guest-download-png').addEventListener('click', () => {
      downloadReceiptPng({
        merchant: guestReceipt.merchant,
        date: guestReceipt.date,
        guestName: guestName || 'Guest',
        hostName: guestReceipt.hostName,
        claimedItems: share.claimedItems,
        subtotal: share.guestSubtotal,
        tax: share.guestTax,
        tip: share.guestTip,
        tipPct: share.tipPct,
        total: share.guestTotal,
        isPaid,
      });
      showToast('Downloaded PNG receipt copy ✓', 'success');
    });
  };

  render();
}
