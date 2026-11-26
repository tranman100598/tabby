import {
  getBalanceBreakdown,
  getHeroTotals,
  getState,
  settleWithFriend,
  subscribe,
} from '../../data/store.js';
import {
  avatarColorFor,
  escHtml,
  fmtMoney,
  fmtShortDate,
  getInitials,
} from '../../utils/format.js';
import { sendFriendlyNudge } from '../../utils/payment.js';
import { openSheet } from '../modal.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';
import { openFriendDetailSheet } from './friendSheet.js';
import { openPaymentHandoffSheet } from './paymentSheet.js';
import { openReceiptModal } from './receiptModal.js';

/**
 * Interactive Liquid Glass Balance Breakdown Sheet
 * Opened by tapping the "Owed to you" or "You owe" hero bubble on Balances.
 * Shows every person, each open bill (with trip/group & date), and 1-tap Nudge / Pay / Mark Paid / History actions.
 */
export function openBalanceBreakdownSheet(initialMode = 'owed') {
  let mode = initialMode === 'owe' ? 'owe' : 'owed';
  let unsubscribe = null;

  const sheet = openSheet({
    id: 'balance-breakdown-sheet',
    title: mode === 'owed' ? 'Owed to You' : 'You Owe',
    bodyHtml: '',
    onClose: () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
        unsubscribe = null;
      }
    },
    onMount: (entry) => {
      const render = () => {
        const totals = getHeroTotals();
        const breakdown = getBalanceBreakdown(mode);
        const state = getState();
        const isOwed = mode === 'owed';

        entry.setTitle(isOwed ? 'Owed to You' : 'You Owe');

        const peopleCardsHtml =
          breakdown.people.length === 0
            ? `
              <div class="glass-bubble empty-state" style="padding:30px 18px;">
                <div style="width:44px;height:44px;border-radius:50%;background:var(--green-soft);color:var(--green);display:flex;align-items:center;justify-content:center;">
                  ${icon('check', 22)}
                </div>
                <div style="font-size:15px;font-weight:750;color:var(--text);">
                  ${isOwed ? 'Nobody owes you right now' : "You don't owe anyone"}
                </div>
                <div style="font-size:12.5px;color:var(--text-secondary);">
                  All balances in this category are settled up.
                </div>
              </div>
            `
            : breakdown.people
                .map((person) => {
                  const billsHtml = person.bills
                    .map((bill) => {
                      const isOffset = bill.direction !== mode;
                      const groupPill = bill.groupName
                        ? `<span class="breakdown-trip-pill">${escHtml(bill.groupEmoji)} ${escHtml(bill.groupName)}</span>`
                        : `<span class="breakdown-trip-pill direct">Direct Split</span>`;

                      return `
                        <button type="button" class="breakdown-bill-row" data-bd-receipt="${escHtml(bill.receiptId)}">
                          <div class="breakdown-bill-info">
                            <div class="breakdown-bill-merchant">${escHtml(bill.merchant)}</div>
                            <div class="breakdown-bill-meta">
                              ${groupPill}
                              <span>${escHtml(fmtShortDate(bill.date))}</span>
                            </div>
                          </div>
                          <div class="breakdown-bill-right">
                            <span class="mono" style="font-size:13.5px;font-weight:700;color:${
                              isOffset ? 'var(--text-muted)' : 'var(--text)'
                            };">
                              ${isOffset ? '-' : ''}${fmtMoney(bill.amount)}
                            </span>
                            <span style="color:var(--text-muted);display:flex;">${icon('chevronRight', 14)}</span>
                          </div>
                        </button>
                      `;
                    })
                    .join('');

                  const actionsHtml = isOwed
                    ? `
                      <button type="button" class="btn btn-soft btn-sm" style="flex:1;" data-bd-nudge="${escHtml(person.participantId)}">
                        ${icon('share', 14)} Nudge
                      </button>
                      <button type="button" class="btn btn-green btn-sm" style="flex:1;" data-bd-received="${escHtml(person.participantId)}">
                        ${icon('check', 14)} Received
                      </button>
                      ${
                        person.friend
                          ? `<button type="button" class="btn btn-glass btn-sm" data-bd-history="${escHtml(person.participantId)}" aria-label="View ${escHtml(person.name)} history">History</button>`
                          : ''
                      }
                    `
                    : `
                      <button type="button" class="btn btn-primary btn-sm" style="flex:1.25;" data-bd-pay="${escHtml(person.participantId)}">
                        Pay ${fmtMoney(person.amount)}
                      </button>
                      <button type="button" class="btn btn-soft btn-sm" data-bd-mark-paid="${escHtml(person.participantId)}">
                        ${icon('check', 14)} Mark Paid
                      </button>
                      ${
                        person.friend
                          ? `<button type="button" class="btn btn-glass btn-sm" data-bd-history="${escHtml(person.participantId)}" aria-label="View ${escHtml(person.name)} history">History</button>`
                          : ''
                      }
                    `;

                  return `
                    <div class="glass-bubble breakdown-person-card">
                      <div class="breakdown-person-head">
                        <div style="display:flex;align-items:center;gap:11px;min-width:0;">
                          <div class="avatar" style="background:${avatarColorFor(person.participantId)};width:40px;height:40px;font-size:14px;">
                            ${escHtml(getInitials(person.name))}
                          </div>
                          <div style="min-width:0;">
                            <div style="font-size:15.5px;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                              ${escHtml(person.name)}
                            </div>
                            <div style="font-size:12px;color:var(--text-secondary);">
                              ${person.bills.length} open ${person.bills.length === 1 ? 'bill' : 'bills'}
                            </div>
                          </div>
                        </div>
                        <div class="mono" style="font-size:18px;font-weight:800;color:${
                          isOwed ? 'var(--green)' : 'var(--red)'
                        };">
                          ${fmtMoney(person.amount)}
                        </div>
                      </div>

                      <div class="breakdown-bills-list">
                        ${billsHtml}
                      </div>

                      <div class="breakdown-actions">
                        ${actionsHtml}
                      </div>
                    </div>
                  `;
                })
                .join('');

        entry.setBody(`
          <div class="segmented" role="tablist" aria-label="Breakdown view">
            <button type="button" id="bd-tab-owed" class="segmented-btn ${isOwed ? 'active' : ''}" data-bd-mode="owed">
              Owed to you • <span class="mono">${fmtMoney(totals.owedToYou)}</span>
            </button>
            <button type="button" id="bd-tab-owe" class="segmented-btn ${!isOwed ? 'active' : ''}" data-bd-mode="owe">
              You owe • <span class="mono">${fmtMoney(totals.youOwe)}</span>
            </button>
          </div>

          <div class="breakdown-summary-pill ${isOwed ? 'owed' : 'owe'}">
            <div>
              <div style="font-size:12px;font-weight:650;color:var(--text-secondary);">
                ${isOwed ? 'Total Owed to You' : 'Total You Owe'}
              </div>
              <div class="mono" style="font-size:28px;font-weight:800;letter-spacing:-0.03em;color:${
                isOwed ? 'var(--green)' : 'var(--red)'
              };">
                ${fmtMoney(breakdown.total)}
              </div>
            </div>
            <div style="text-align:right;font-size:12px;color:var(--text-secondary);font-weight:600;">
              <div>${breakdown.people.length} ${breakdown.people.length === 1 ? 'person' : 'people'}</div>
              <div style="color:var(--text-muted);font-weight:500;margin-top:2px;">Tap any bill for receipt</div>
            </div>
          </div>

          <div class="section-stack">
            ${peopleCardsHtml}
          </div>
        `);

        // Switch Owed to you / You owe tabs
        entry.bodyEl.querySelectorAll('[data-bd-mode]').forEach((btn) => {
          btn.addEventListener('click', () => {
            mode = btn.getAttribute('data-bd-mode');
            render();
          });
        });

        // Open individual paper receipt
        entry.bodyEl.querySelectorAll('[data-bd-receipt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            openReceiptModal(btn.getAttribute('data-bd-receipt'));
          });
        });

        // Nudge with rich context (trip/merchant names)
        entry.bodyEl.querySelectorAll('[data-bd-nudge]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const pid = btn.getAttribute('data-bd-nudge');
            const person = breakdown.people.find((p) => p.participantId === pid);
            if (!person) return;
            const summaryNote = person.bills
              .slice(0, 2)
              .map((b) => (b.groupName ? `${b.merchant} • ${b.groupName}` : b.merchant))
              .join(', ');
            const res = await sendFriendlyNudge({
              friendName: person.name.split(/\s+/)[0],
              phone: person.friend?.handles?.appleCash || person.friend?.handles?.zelle,
              amount: person.amount,
              myHandles: state.settings.profile.handles,
              note: summaryNote,
            });
            if (res.method === 'clipboard') {
              showToast(`Copied nudge for ${person.name}`, 'success');
            } else if (res.method !== 'cancelled') {
              showToast(`Nudge ready for ${person.name}`, 'success');
            }
          });
        });

        // Mark Received
        entry.bodyEl.querySelectorAll('[data-bd-received]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const pid = btn.getAttribute('data-bd-received');
            const person = breakdown.people.find((p) => p.participantId === pid);
            if (!person) return;
            const amt = settleWithFriend(pid, 'received', 'Direct');
            showToast(`Marked ${fmtMoney(amt)} received from ${person.name} ✓`, 'success');
          });
        });

        // 1-Tap Pay (5-App Handoff)
        entry.bodyEl.querySelectorAll('[data-bd-pay]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const pid = btn.getAttribute('data-bd-pay');
            const person = breakdown.people.find((p) => p.participantId === pid);
            if (!person) return;
            const note = person.bills[0]
              ? person.bills[0].groupName || person.bills[0].merchant
              : 'Tabby balance';
            openPaymentHandoffSheet({
              recipientId: pid,
              recipientName: person.name,
              handles: person.friend?.handles || {},
              amount: person.amount,
              note,
            });
          });
        });

        // Manual Mark Paid
        entry.bodyEl.querySelectorAll('[data-bd-mark-paid]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const pid = btn.getAttribute('data-bd-mark-paid');
            const person = breakdown.people.find((p) => p.participantId === pid);
            if (!person) return;
            const amt = settleWithFriend(pid, 'paid', 'Direct');
            showToast(`Marked ${fmtMoney(amt)} paid to ${person.name} ✓`, 'success');
          });
        });

        // Friend History
        entry.bodyEl.querySelectorAll('[data-bd-history]').forEach((btn) => {
          btn.addEventListener('click', () => {
            openFriendDetailSheet(btn.getAttribute('data-bd-history'));
          });
        });
      };

      unsubscribe = subscribe(() => render());
      render();
    },
  });

  return sheet;
}
