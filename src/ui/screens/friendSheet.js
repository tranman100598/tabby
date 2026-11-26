import {
  addFriend,
  getFriendBalances,
  getFriendById,
  getFriendHistory,
  getState,
  removeFriend,
  settleWithFriend,
  updateFriend,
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
import { openPaymentHandoffSheet } from './paymentSheet.js';
import { openReceiptModal } from './receiptModal.js';

export function openFriendEditorSheet(existingFriend = null) {
  const isEdit = Boolean(existingFriend);
  const h = existingFriend?.handles || {};

  openSheet({
    id: 'friend-editor-sheet',
    title: isEdit ? `Edit ${existingFriend.name}` : 'Add Friend',
    bodyHtml: `
      <form id="friend-form" style="display:flex;flex-direction:column;gap:12px;">
        <div class="field">
          <label class="field-label" for="friend-name-input">Name</label>
          <input id="friend-name-input" class="input" type="text" required placeholder="e.g. Taylor Kim" value="${escHtml(existingFriend?.name || '')}" />
        </div>

        <div class="divider-line"></div>
        <div style="font-size:12px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.04em;">
          5 Payout Handles (Optional)
        </div>

        <div class="field">
          <label class="field-label" for="f-zelle">Zelle (Email or Phone)</label>
          <input id="f-zelle" class="input input-mono" type="text" placeholder="name@email.com or 415-555-0100" value="${escHtml(h.zelle || '')}" />
        </div>

        <div class="field">
          <label class="field-label" for="f-venmo">Venmo</label>
          <input id="f-venmo" class="input input-mono" type="text" placeholder="@username" value="${escHtml(h.venmo || '')}" />
        </div>

        <div class="field">
          <label class="field-label" for="f-applecash">Apple Cash (Phone or Email)</label>
          <input id="f-applecash" class="input input-mono" type="text" placeholder="+1 (415) 555-0100" value="${escHtml(h.appleCash || '')}" />
        </div>

        <div class="field">
          <label class="field-label" for="f-cashapp">Cash App</label>
          <input id="f-cashapp" class="input input-mono" type="text" placeholder="$cashtag" value="${escHtml(h.cashApp || '')}" />
        </div>

        <div class="field">
          <label class="field-label" for="f-paypal">PayPal</label>
          <input id="f-paypal" class="input input-mono" type="text" placeholder="username (paypal.me/username)" value="${escHtml(h.paypal || '')}" />
        </div>

        <button type="submit" class="btn btn-primary btn-block" style="margin-top:4px;">
          ${isEdit ? 'Save Changes' : 'Add Friend'}
        </button>
      </form>
    `,
    onMount: (entry) => {
      entry.bodyEl.querySelector('#friend-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = entry.bodyEl.querySelector('#friend-name-input').value.trim();
        if (!name) return;
        const handles = {
          zelle: entry.bodyEl.querySelector('#f-zelle').value.trim(),
          venmo: entry.bodyEl.querySelector('#f-venmo').value.trim(),
          appleCash: entry.bodyEl.querySelector('#f-applecash').value.trim(),
          cashApp: entry.bodyEl.querySelector('#f-cashapp').value.trim(),
          paypal: entry.bodyEl.querySelector('#f-paypal').value.trim(),
        };
        if (isEdit) {
          updateFriend(existingFriend.id, { name, handles });
          showToast(`Updated ${name}`, 'success');
        } else {
          addFriend({ name, handles });
          showToast(`Added ${name}`, 'success');
        }
        entry.close();
      });
    },
  });
}

export function openFriendDetailSheet(friendId) {
  const friend = getFriendById(friendId);
  if (!friend) return;

  const sheet = openSheet({
    id: 'friend-detail-sheet',
    title: friend.name,
    bodyHtml: '',
    onMount: (entry) => {
      const render = () => {
        const current = getFriendById(friendId);
        if (!current) {
          entry.close();
          return;
        }
        const balances = getFriendBalances();
        const bal = balances[friendId] || 0;
        const history = getFriendHistory(friendId);
        const h = current.handles || {};

        const statusBadge =
          bal > 0.005
            ? `<div style="color:var(--green);font-weight:700;font-size:14px;">Owes you <span class="mono">${fmtMoney(bal)}</span></div>`
            : bal < -0.005
            ? `<div style="color:var(--red);font-weight:700;font-size:14px;">You owe <span class="mono">${fmtMoney(bal)}</span></div>`
            : `<div style="color:var(--text-secondary);font-weight:600;font-size:14px;">All settled up ✓</div>`;

        const actionBtns =
          bal > 0.005
            ? `
              <button type="button" class="btn btn-soft btn-sm" style="flex:1;" id="fd-nudge">${icon('share', 14)} Nudge</button>
              <button type="button" class="btn btn-green btn-sm" style="flex:1;" id="fd-mark-received">${icon('check', 14)} Mark Received</button>
            `
            : bal < -0.005
            ? `
              <button type="button" class="btn btn-primary btn-sm" style="flex:1;" id="fd-pay">Pay ${fmtMoney(bal)}</button>
            `
            : '';

        const handlePills = [
          ['Zelle', h.zelle],
          ['Venmo', h.venmo],
          ['Apple Cash', h.appleCash],
          ['Cash App', h.cashApp],
          ['PayPal', h.paypal],
        ]
          .filter(([, v]) => Boolean(v))
          .map(
            ([label, v]) =>
              `<span class="select-chip" style="font-size:11.5px;padding:5px 10px;"><strong>${label}:</strong> <span class="mono">${escHtml(v)}</span></span>`
          )
          .join('');

        const historyHtml =
          history.length === 0
            ? `<div class="empty-state" style="padding:18px 8px;">No shared bills or payments yet.</div>`
            : history
                .map((item) => {
                  const isPos = item.delta > 0;
                  const amountClass = item.settled
                    ? 'color:var(--text-muted);'
                    : isPos
                    ? 'color:var(--green);'
                    : 'color:var(--red);';
                  return `
                    <div class="tx-row" ${item.receiptId ? `data-open-tx-receipt="${escHtml(item.receiptId)}" style="cursor:pointer;"` : ''}>
                      <div>
                        <div style="font-size:14px;font-weight:650;">${escHtml(item.title)}</div>
                        <div style="font-size:11.5px;color:var(--text-secondary);">
                          ${escHtml(fmtShortDate(item.date))}${item.settled ? ' • Settled ✓' : ' • Open'}
                        </div>
                      </div>
                      <div class="mono" style="font-weight:700;font-size:14px;${amountClass}">
                        ${isPos ? '+' : '-'}${fmtMoney(item.delta)}
                      </div>
                    </div>
                  `;
                })
                .join('');

        entry.setTitle(current.name);
        entry.setBody(`
          <div class="glass-bubble" style="padding:16px;display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <div class="avatar" style="background:${avatarColorFor(current.id)};width:48px;height:48px;font-size:17px;">
                ${escHtml(getInitials(current.name))}
              </div>
              <div style="flex:1;min-width:0;">
                <div style="font-size:17px;font-weight:750;">${escHtml(current.name)}</div>
                ${statusBadge}
              </div>
              <button type="button" class="btn btn-soft btn-xs" id="fd-edit">${icon('edit', 13)} Edit</button>
            </div>
            ${actionBtns ? `<div style="display:flex;gap:8px;">${actionBtns}</div>` : ''}
            ${
              handlePills
                ? `<div class="chip-wrap">${handlePills}</div>`
                : `<div style="font-size:12px;color:var(--text-muted);">No payout handles yet — tap Edit to add Zelle, Venmo, Apple Cash, Cash App, or PayPal.</div>`
            }
          </div>

          <div class="section-head">
            <h3 class="section-title">History</h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:7px;">
            ${historyHtml}
          </div>

          <button type="button" class="btn btn-red btn-sm" id="fd-remove" style="align-self:flex-start;margin-top:4px;">
            ${icon('trash', 14)} Remove Friend
          </button>
        `);

        const editBtn = entry.bodyEl.querySelector('#fd-edit');
        if (editBtn) {
          editBtn.addEventListener('click', () => {
            entry.close();
            openFriendEditorSheet(current);
          });
        }

        const nudgeBtn = entry.bodyEl.querySelector('#fd-nudge');
        if (nudgeBtn) {
          nudgeBtn.addEventListener('click', async () => {
            const res = await sendFriendlyNudge({
              friendName: current.name.split(/\s+/)[0],
              phone: current.handles?.appleCash || current.handles?.zelle,
              amount: bal,
              myHandles: getState().settings.profile.handles,
            });
            if (res.method === 'clipboard') {
              showToast('Nudge message copied to clipboard', 'success');
            } else if (res.method !== 'cancelled') {
              showToast(`Nudge ready for ${current.name}`, 'success');
            }
          });
        }

        const receivedBtn = entry.bodyEl.querySelector('#fd-mark-received');
        if (receivedBtn) {
          receivedBtn.addEventListener('click', () => {
            const amt = settleWithFriend(current.id, 'received', 'Direct');
            showToast(`Marked ${fmtMoney(amt)} received from ${current.name} ✓`, 'success');
            render();
          });
        }

        const payBtn = entry.bodyEl.querySelector('#fd-pay');
        if (payBtn) {
          payBtn.addEventListener('click', () => {
            openPaymentHandoffSheet({
              recipientId: current.id,
              recipientName: current.name,
              handles: current.handles,
              amount: Math.abs(bal),
              note: `Tabby balance`,
              onConfirmed: () => {
                settleWithFriend(current.id, 'paid', 'Payment App');
                showToast(`Marked ${fmtMoney(Math.abs(bal))} paid to ${current.name} ✓`, 'success');
                render();
              },
            });
          });
        }

        entry.bodyEl.querySelectorAll('[data-open-tx-receipt]').forEach((row) => {
          row.addEventListener('click', () => {
            const rid = row.getAttribute('data-open-tx-receipt');
            openReceiptModal(rid);
          });
        });

        const removeBtn = entry.bodyEl.querySelector('#fd-remove');
        if (removeBtn) {
          removeBtn.addEventListener('click', () => {
            removeFriend(current.id);
            showToast(`Removed ${current.name}`, 'info');
            entry.close();
          });
        }
      };

      render();
    },
  });

  return sheet;
}
