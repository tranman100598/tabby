import QRCode from 'qrcode';
import {
  deleteReceipt,
  getFriendById,
  getParticipantFirstName,
  getParticipantName,
  getState,
  toggleItemClaim,
  toggleReceiptPaidStatus,
  updateReceipt,
} from '../../data/store.js';
import { computeReceiptBreakdown } from '../../utils/receiptMath.js';
import { buildGuestShareUrl } from '../../utils/guestCodec.js';
import {
  avatarColorFor,
  copyText,
  escHtml,
  fmtMoney,
  getInitials,
  round2,
  uid,
} from '../../utils/format.js';
import { sendFriendlyNudge } from '../../utils/payment.js';
import { renderPaperReceiptHtml } from '../paperReceipt.js';
import { openSheet } from '../modal.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';
import { openPaymentHandoffSheet } from './paymentSheet.js';

/**
 * Open full interactive Paper Receipt (Host View):
 * - Tap items to claim/unclaim for the selected person
 * - Edit / Add / Delete items & assign multiple claimers
 * - Tip % quick chips (0% / 15% / 18% / 20%) + editable tax
 * - Live "Who's Paid" confirmation list + rubber PAID ✓ stamp
 * - "Invite Guest QR" button (ONLY lives inside an open receipt!)
 */
export function openReceiptModal(receiptId) {
  let activeClaimerId = 'me';

  const sheet = openSheet({
    id: 'open-receipt-sheet',
    title: 'Paper Receipt',
    bodyHtml: '',
    onMount: (entry) => {
      const render = () => {
        const state = getState();
        const receipt = state.receipts.find((r) => r.id === receiptId);
        if (!receipt) {
          entry.close();
          return;
        }

        const breakdown = computeReceiptBreakdown(receipt);
        const allSelectablePeople = [
          { id: 'me', label: 'You' },
          ...state.friends.map((f) => ({ id: f.id, label: f.name.split(/\s+/)[0] })),
        ];
        // Include any guest participants already on the receipt
        (receipt.participants || []).forEach((pid) => {
          if (String(pid).startsWith('guest:')) {
            allSelectablePeople.push({ id: pid, label: String(pid).slice(6) });
          }
        });

        const claimerBarHtml = allSelectablePeople
          .map(
            (p) => `
              <button type="button" class="select-chip ${activeClaimerId === p.id ? 'active' : ''}" data-select-claimer="${escHtml(p.id)}">
                ${escHtml(p.label)}
              </button>
            `
          )
          .join('');

        const tipOptions = [0, 15, 18, 20];
        const tipChipsHtml = tipOptions
          .map(
            (pct) => `
              <button type="button" class="tip-chip ${Number(receipt.tipPct) === pct ? 'active' : ''}" data-tip-pct="${pct}">
                ${pct}%
              </button>
            `
          )
          .join('');

        const whosPaidRows = breakdown.participants
          .filter((pid) => (breakdown.shares[pid]?.total || 0) > 0.005 || pid === receipt.paidBy)
          .map((pid) => {
            const share = breakdown.shares[pid] || { subtotal: 0, tax: 0, tip: 0, total: 0 };
            const isPayer = pid === receipt.paidBy;
            const isPaid = isPayer || Boolean(receipt.paidByStatus?.[pid]);
            const name = getParticipantName(pid);
            const friendObj = pid !== 'me' ? getFriendById(pid) : null;

            return `
              <div class="paid-row">
                <div class="paid-row-left">
                  <div class="avatar avatar-sm" style="background:${avatarColorFor(pid)};">
                    ${escHtml(getInitials(name))}
                  </div>
                  <div style="min-width:0;">
                    <div style="font-size:13.5px;font-weight:700;display:flex;align-items:center;gap:6px;">
                      <span>${escHtml(pid === 'me' ? `${name} (You)` : name)}</span>
                      ${isPayer ? `<span class="claimer-chip is-me">Paid Bill</span>` : ''}
                    </div>
                    <div class="mono" style="font-size:11px;color:var(--text-secondary);">
                      ${fmtMoney(share.subtotal)} + ${fmtMoney(share.tax)} tax + ${fmtMoney(share.tip)} tip
                    </div>
                  </div>
                </div>
                <div class="paid-row-right">
                  <span class="mono" style="font-size:13.5px;font-weight:700;">${fmtMoney(share.total)}</span>
                  ${
                    isPayer
                      ? `<span class="paper-badge paid">HOST</span>`
                      : `
                        <button type="button" class="btn btn-xs ${isPaid ? 'btn-green' : 'btn-soft'}" data-toggle-paid="${escHtml(pid)}">
                          ${isPaid ? 'Paid ✓' : 'Pending'}
                        </button>
                      `
                  }
                  ${
                    !isPayer && !isPaid && receipt.paidBy === 'me' && friendObj
                      ? `<button type="button" class="btn btn-xs btn-accent-soft" data-nudge-pid="${escHtml(pid)}" aria-label="Nudge ${escHtml(name)}">${icon('share', 12)}</button>`
                      : ''
                  }
                  ${
                    !isPayer && !isPaid && pid === 'me' && receipt.paidBy !== 'me'
                      ? `<button type="button" class="btn btn-xs btn-primary" data-pay-host-btn="1">Pay</button>`
                      : ''
                  }
                </div>
              </div>
            `;
          })
          .join('');

        entry.setTitle(receipt.merchant);
        entry.setBody(`
          <!-- Invite Guest QR Action (Lives ONLY inside an open receipt) -->
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" id="btn-invite-guest-qr" class="btn btn-primary btn-sm" style="flex:1;">
              ${icon('qr', 15)} Invite Guest QR
            </button>
            <button type="button" id="btn-add-receipt-item" class="btn btn-glass btn-sm">
              ${icon('plus', 14)} Item
            </button>
            ${
              receipt.sourceUrl
                ? `<a href="${escHtml(receipt.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-sm" style="text-decoration:none;">${icon('external', 14)} Link</a>`
                : ''
            }
          </div>

          <!-- Active Claimer Selector -->
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:11.5px;font-weight:600;color:var(--text-secondary);padding-left:2px;">
              Tap items below to claim for:
            </div>
            <div class="chip-wrap">${claimerBarHtml}</div>
          </div>

          <!-- Tactile Paper Receipt -->
          ${renderPaperReceiptHtml(receipt, {
            mode: 'host',
            activeClaimerId,
          })}

          ${
            breakdown.unclaimedSubtotal > 0.005
              ? `<div style="font-size:12px;color:var(--amber);font-weight:600;text-align:center;">
                  ${fmtMoney(breakdown.unclaimedSubtotal)} unclaimed subtotal remaining
                </div>`
              : ''
          }

          <!-- Tax & Tip Controls -->
          <div class="glass-bubble" style="padding:14px;display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <span style="font-size:13px;font-weight:700;">Tip %</span>
              <div class="tip-chips" style="flex:1;max-width:240px;">${tipChipsHtml}</div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <label for="receipt-tax-input" style="font-size:13px;font-weight:700;">Tax ($)</label>
              <input id="receipt-tax-input" class="input input-mono" type="number" step="0.01" min="0" value="${Number(receipt.tax || 0).toFixed(2)}" style="max-width:120px;padding:8px 12px;text-align:right;" />
            </div>
          </div>

          <!-- Live Who's Paid Confirmation List -->
          <div class="section-head">
            <h3 class="section-title">Who's Paid</h3>
            <span class="mono" style="font-size:12px;color:var(--text-secondary);">${fmtMoney(breakdown.total)}</span>
          </div>
          <div class="paid-list">
            ${whosPaidRows || '<div class="empty-state" style="padding:14px;">Tap items to assign shares.</div>'}
          </div>

          <button type="button" class="btn btn-red btn-xs" id="btn-delete-receipt" style="align-self:flex-start;margin-top:4px;">
            ${icon('trash', 13)} Delete Bill
          </button>
        `);

        // Bind active claimer switcher
        entry.bodyEl.querySelectorAll('[data-select-claimer]').forEach((btn) => {
          btn.addEventListener('click', () => {
            activeClaimerId = btn.getAttribute('data-select-claimer');
            render();
          });
        });

        // Bind tap item to claim/unclaim
        entry.bodyEl.querySelectorAll('[data-toggle-claim]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const itemId = btn.getAttribute('data-toggle-claim');
            toggleItemClaim(receiptId, itemId, activeClaimerId);
            render();
          });
        });

        // Bind edit item modal
        entry.bodyEl.querySelectorAll('[data-edit-item]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const itemId = btn.getAttribute('data-edit-item');
            openItemEditorSheet(receiptId, itemId, render);
          });
        });

        // Bind add item
        entry.bodyEl.querySelector('#btn-add-receipt-item').addEventListener('click', () => {
          openItemEditorSheet(receiptId, null, render);
        });

        // Bind tip quick chips
        entry.bodyEl.querySelectorAll('[data-tip-pct]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const pct = Number(btn.getAttribute('data-tip-pct'));
            updateReceipt(receiptId, { tipPct: pct });
            render();
          });
        });

        // Bind tax edit
        const taxInput = entry.bodyEl.querySelector('#receipt-tax-input');
        taxInput.addEventListener('change', () => {
          const nextTax = Math.max(0, round2(parseFloat(taxInput.value) || 0));
          updateReceipt(receiptId, { tax: nextTax });
          render();
        });

        // Bind Who's Paid toggles
        entry.bodyEl.querySelectorAll('[data-toggle-paid]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const pid = btn.getAttribute('data-toggle-paid');
            toggleReceiptPaidStatus(receiptId, pid);
            const updated = getState().receipts.find((r) => r.id === receiptId);
            const isNowPaid = Boolean(updated?.paidByStatus?.[pid]);
            showToast(
              `${getParticipantFirstName(pid)} marked ${isNowPaid ? 'Paid ✓' : 'Pending'}`,
              isNowPaid ? 'success' : 'info'
            );
            render();
          });
        });

        // Bind Nudge on receipt row
        entry.bodyEl.querySelectorAll('[data-nudge-pid]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const pid = btn.getAttribute('data-nudge-pid');
            const friend = getFriendById(pid);
            const share = breakdown.shares[pid]?.total || 0;
            if (!friend) return;
            const res = await sendFriendlyNudge({
              friendName: friend.name.split(/\s+/)[0],
              phone: friend.handles?.appleCash || friend.handles?.zelle,
              amount: share,
              myHandles: getState().settings.profile.handles,
              note: receipt.merchant,
            });
            if (res.method === 'clipboard') {
              showToast('Nudge copied to clipboard', 'success');
            }
          });
        });

        // Bind Pay Host button when friend paid
        const payHostBtn = entry.bodyEl.querySelector('[data-pay-host-btn]');
        if (payHostBtn) {
          payHostBtn.addEventListener('click', () => {
            const payer = getFriendById(receipt.paidBy);
            const myShare = breakdown.shares.me?.total || 0;
            if (!payer) return;
            openPaymentHandoffSheet({
              recipientId: payer.id,
              recipientName: payer.name,
              handles: payer.handles,
              amount: myShare,
              note: receipt.merchant,
              receiptId: receipt.id,
              onConfirmed: () => {
                toggleReceiptPaidStatus(receipt.id, 'me');
                showToast(`Marked ${fmtMoney(myShare)} paid for ${receipt.merchant} ✓`, 'success');
                render();
              },
            });
          });
        }

        // Bind Invite Guest QR
        entry.bodyEl.querySelector('#btn-invite-guest-qr').addEventListener('click', () => {
          openInviteGuestQrSheet(receipt);
        });

        // Bind delete bill
        entry.bodyEl.querySelector('#btn-delete-receipt').addEventListener('click', () => {
          deleteReceipt(receiptId);
          showToast(`Deleted ${receipt.merchant}`, 'info');
          entry.close();
        });
      };

      render();
    },
  });

  return sheet;
}

function openItemEditorSheet(receiptId, itemId, onDone) {
  const state = getState();
  const receipt = state.receipts.find((r) => r.id === receiptId);
  if (!receipt) return;
  const existing = itemId ? receipt.items.find((i) => i.id === itemId) : null;
  const selectedClaimers = new Set(existing?.claimers || ['me']);

  const people = [
    { id: 'me', name: 'You' },
    ...state.friends.map((f) => ({ id: f.id, name: f.name })),
  ];

  openSheet({
    id: 'item-editor-sheet',
    title: existing ? 'Edit Item' : 'Add Receipt Item',
    bodyHtml: `
      <form id="item-edit-form" style="display:flex;flex-direction:column;gap:12px;">
        <div class="field">
          <label class="field-label" for="ie-name">Item Name</label>
          <input id="ie-name" class="input" type="text" required placeholder="e.g. Spicy Tuna Roll" value="${escHtml(existing?.name || '')}" />
        </div>
        <div class="field">
          <label class="field-label" for="ie-price">Price ($)</label>
          <input id="ie-price" class="input input-mono" type="number" step="0.01" min="0" required placeholder="0.00" value="${existing ? Number(existing.price).toFixed(2) : ''}" />
        </div>
        <div class="field">
          <span class="field-label">Assign Claimers (splits equally if multiple)</span>
          <div class="chip-wrap" id="ie-claimers-wrap">
            ${people
              .map(
                (p) => `
                  <button type="button" class="select-chip ${selectedClaimers.has(p.id) ? 'active' : ''}" data-ie-claimer="${escHtml(p.id)}">
                    ${escHtml(p.name)}
                  </button>
                `
              )
              .join('')}
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:4px;">
          <button type="submit" class="btn btn-primary" style="flex:1;">
            ${existing ? 'Save Item' : 'Add Item'}
          </button>
          ${
            existing
              ? `<button type="button" class="btn btn-red" id="ie-delete">${icon('trash', 15)}</button>`
              : ''
          }
        </div>
      </form>
    `,
    onMount: (entry) => {
      entry.bodyEl.querySelectorAll('[data-ie-claimer]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pid = btn.getAttribute('data-ie-claimer');
          if (selectedClaimers.has(pid)) selectedClaimers.delete(pid);
          else selectedClaimers.add(pid);
          btn.classList.toggle('active', selectedClaimers.has(pid));
        });
      });

      entry.bodyEl.querySelector('#item-edit-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = entry.bodyEl.querySelector('#ie-name').value.trim();
        const price = round2(parseFloat(entry.bodyEl.querySelector('#ie-price').value) || 0);
        if (!name) return;
        const claimers = Array.from(selectedClaimers);

        updateReceipt(receiptId, (r) => {
          const nextParticipants = Array.from(new Set([...(r.participants || []), ...claimers]));
          if (existing) {
            return {
              ...r,
              participants: nextParticipants,
              items: r.items.map((it) =>
                it.id === existing.id ? { ...it, name, price, claimers } : it
              ),
            };
          }
          return {
            ...r,
            participants: nextParticipants,
            items: [...r.items, { id: uid('it'), name, price, claimers }],
          };
        });

        entry.close();
        if (onDone) onDone();
      });

      const delBtn = entry.bodyEl.querySelector('#ie-delete');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          updateReceipt(receiptId, (r) => ({
            ...r,
            items: r.items.filter((it) => it.id !== existing.id),
          }));
          showToast('Item deleted', 'info');
          entry.close();
          if (onDone) onDone();
        });
      }
    },
  });
}

/**
 * Real scannable Guest QR sheet using `qrcode` npm package encoding stateless `?guest=<base64url>`.
 */
function openInviteGuestQrSheet(receipt) {
  const { settings } = getState();
  const guestUrl = buildGuestShareUrl(receipt, settings.profile);

  openSheet({
    id: 'invite-guest-qr-sheet',
    title: 'Invite Guest QR',
    bodyHtml: `
      <div class="qr-stage">
        <div class="qr-frame" id="guest-qr-frame">
          <canvas id="guest-qr-canvas" aria-label="Scannable Guest Receipt QR Code"></canvas>
        </div>
        <div style="text-align:center;">
          <div style="font-size:15px;font-weight:750;">${escHtml(receipt.merchant)}</div>
          <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">
            Friends scan with iPhone Camera — opens in Safari with zero login.
          </div>
        </div>
      </div>

      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-primary" style="flex:1;" id="btn-share-guest-link">
          ${icon('share', 15)} Share Link
        </button>
        <button type="button" class="btn btn-glass" style="flex:1;" id="btn-copy-guest-link">
          ${icon('copy', 15)} Copy Link
        </button>
      </div>

      <a href="${escHtml(guestUrl)}" id="btn-open-guest-preview" class="btn btn-soft btn-block" style="text-decoration:none;">
        ${icon('external', 15)} Open Guest View on This Device
      </a>
    `,
    onMount: (entry) => {
      const canvas = entry.bodyEl.querySelector('#guest-qr-canvas');
      QRCode.toCanvas(
        canvas,
        guestUrl,
        {
          width: 220,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#111827', light: '#FFFFFF' },
        },
        (err) => {
          if (err) {
            console.error('QR generation failed:', err);
            showToast('Could not generate QR code', 'error');
          }
        }
      );

      entry.bodyEl.querySelector('#btn-copy-guest-link').addEventListener('click', async () => {
        await copyText(guestUrl);
        showToast('Guest link copied ✓', 'success');
      });

      entry.bodyEl.querySelector('#btn-share-guest-link').addEventListener('click', async () => {
        if (navigator.share) {
          try {
            await navigator.share({
              title: `${receipt.merchant} — Tabby Split`,
              text: `Claim your items on ${receipt.merchant} (no account needed):`,
              url: guestUrl,
            });
            return;
          } catch {
            // fallback to copy
          }
        }
        await copyText(guestUrl);
        showToast('Guest link copied to share ✓', 'success');
      });
    },
  });
}
