import {
  convertEReceiptToBill,
  dismissEReceipt,
  getState,
  simulateIncomingEReceipt,
} from '../../data/store.js';
import { computeReceiptBreakdown } from '../../utils/receiptMath.js';
import { copyText, escHtml, fmtMoney, fmtShortDate, round2 } from '../../utils/format.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';
import { openReceiptModal } from './receiptModal.js';

export function renderReceiptsScreen(container) {
  const state = getState();
  const personalEmail = state.settings.profile.checkoutEmail || 'alex@r.tabby.app';
  const sharedEmail = 'receipts@tabby.app';
  const waiting = state.eReceipts || [];
  const bills = state.receipts || [];

  const waitingHtml =
    waiting.length === 0
      ? `
        <div class="glass-bubble empty-state">
          <div>No waiting e-receipts right now.</div>
          <span style="font-size:12px;color:var(--text-muted);">Give <code>${escHtml(personalEmail)}</code> at checkout or tap Test below.</span>
        </div>
      `
      : waiting
          .map((er) => {
            const sub = (er.items || []).reduce((s, it) => s + (Number(it.price) || 0), 0);
            const tip = sub * ((Number(er.tipPct) || 0) / 100);
            const total = round2(sub + (Number(er.tax) || 0) + tip);
            return `
              <div class="glass-bubble waiting-receipt-card">
                <div class="waiting-top">
                  <div>
                    <div class="waiting-merchant">${escHtml(er.merchant)}</div>
                    <div class="waiting-meta">
                      ${escHtml(er.provider || 'E-Receipt')} • ${(er.items || []).length} items • ${escHtml(
              er.sourceEmail || personalEmail
            )}
                    </div>
                  </div>
                  <div class="waiting-amount">${fmtMoney(total)}</div>
                </div>
                <div class="waiting-actions">
                  <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-split-ereceipt="${escHtml(er.id)}">
                    Split This →
                  </button>
                  <button type="button" class="btn btn-soft btn-sm" data-solo-ereceipt="${escHtml(er.id)}">
                    Solo
                  </button>
                </div>
              </div>
            `;
          })
          .join('');

  const pastBillsHtml =
    bills.length === 0
      ? `<div class="glass-bubble empty-state">No split bills yet — tap + to create one.</div>`
      : bills
          .map((r) => {
            const bd = computeReceiptBreakdown(r);
            return `
              <button type="button" class="glass-bubble interactive" style="padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;text-align:left;" data-open-bill="${escHtml(r.id)}">
                <div style="min-width:0;">
                  <div style="font-size:15px;font-weight:700;display:flex;align-items:center;gap:7px;">
                    <span>${escHtml(r.merchant)}</span>
                    ${bd.allPaid ? `<span class="paper-badge paid">PAID ✓</span>` : ''}
                  </div>
                  <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">
                    ${escHtml(fmtShortDate(r.date))} • ${r.items.length} ${r.items.length === 1 ? 'item' : 'items'}
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                  <span class="mono" style="font-weight:750;font-size:15px;">${fmtMoney(bd.total)}</span>
                  <span style="color:var(--text-muted);">${icon('chevronRight', 16)}</span>
                </div>
              </button>
            `;
          })
          .join('');

  container.innerHTML = `
    <h1 class="sr-only">Receipts Inbox</h1>

    <!-- E-Receipt Forwarding Addresses -->
    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">E-Receipt Inbox</h2>
        <span class="paper-badge">Promos Filtered</span>
      </div>

      <div class="glass-bubble inbox-email-card">
        <div class="email-row">
          <div class="email-row-text">
            <span class="email-row-label">Personal Checkout Email (Edit in Settings)</span>
            <span class="email-row-addr" id="inbox-personal-email">${escHtml(personalEmail)}</span>
          </div>
          <button type="button" class="btn btn-soft btn-xs" data-copy-email="${escHtml(personalEmail)}">
            ${icon('copy', 13)} Copy
          </button>
        </div>

        <div class="email-row">
          <div class="email-row-text">
            <span class="email-row-label">Shared Forward Email</span>
            <span class="email-row-addr">${escHtml(sharedEmail)}</span>
          </div>
          <button type="button" class="btn btn-soft btn-xs" data-copy-email="${escHtml(sharedEmail)}">
            ${icon('copy', 13)} Copy
          </button>
        </div>
      </div>
    </section>

    <!-- Waiting E-Receipts -->
    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">Waiting to Split (${waiting.length})</h2>
        <button type="button" id="btn-sim-ereceipt" class="btn btn-glass btn-xs">
          ${icon('sparkle', 13)} Test E-Receipt
        </button>
      </div>
      ${waitingHtml}
    </section>

    <!-- All Split Bills -->
    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">All Bills</h2>
      </div>
      ${pastBillsHtml}
    </section>
  `;

  container.querySelectorAll('[data-copy-email]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const addr = btn.getAttribute('data-copy-email');
      await copyText(addr);
      showToast(`Copied ${addr}`, 'success');
    });
  });

  container.querySelector('#btn-sim-ereceipt').addEventListener('click', () => {
    const added = simulateIncomingEReceipt();
    showToast(`New e-receipt from ${added.merchant} arrived!`, 'success');
  });

  container.querySelectorAll('[data-split-ereceipt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-split-ereceipt');
      const receipt = convertEReceiptToBill(id);
      if (receipt) {
        showToast(`Opened ${receipt.merchant} for splitting`, 'success');
        openReceiptModal(receipt.id);
      }
    });
  });

  container.querySelectorAll('[data-solo-ereceipt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-solo-ereceipt');
      dismissEReceipt(id);
      showToast('Marked as solo receipt', 'info');
    });
  });

  container.querySelectorAll('[data-open-bill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openReceiptModal(btn.getAttribute('data-open-bill'));
    });
  });
}
