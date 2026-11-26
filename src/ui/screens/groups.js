import {
  addGroup,
  deleteGroup,
  getFriendBalances,
  getFriendById,
  getState,
} from '../../data/store.js';
import { computeReceiptBreakdown } from '../../utils/receiptMath.js';
import {
  avatarColorFor,
  escHtml,
  fmtMoney,
  fmtShortDate,
  getInitials,
  round2,
} from '../../utils/format.js';
import { openSheet } from '../modal.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';
import { openNewSplitSheet } from './newSplit.js';
import { openReceiptModal } from './receiptModal.js';
import { openPaymentHandoffSheet } from './paymentSheet.js';

const GROUP_EMOJIS = ['🏔️', '🍜', '✈️', '🏖️', '🎉', '🏡', '🍕', '🍻', '🎸', '🚗'];

export function renderGroupsScreen(container) {
  const state = getState();

  const cardsHtml =
    state.groups.length === 0
      ? `
        <div class="glass-bubble empty-state">
          <div>Create a group for trips, dinners, or roommates.</div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-empty-new-group">+ New Group</button>
        </div>
      `
      : state.groups
          .map((group) => {
            const groupBalances = getFriendBalances(group.id);
            const groupReceipts = state.receipts.filter((r) => r.groupId === group.id);
            let owed = 0;
            let owe = 0;
            group.memberIds.forEach((fid) => {
              const v = groupBalances[fid] || 0;
              if (v > 0.005) owed += v;
              else if (v < -0.005) owe += Math.abs(v);
            });

            let balanceHtml = `<div class="group-balance-lbl">Settled</div>`;
            if (owed > 0.005) {
              balanceHtml = `
                <div class="group-balance-val green">+${fmtMoney(round2(owed))}</div>
                <div class="group-balance-lbl">owed to you</div>
              `;
            } else if (owe > 0.005) {
              balanceHtml = `
                <div class="group-balance-val red">-${fmtMoney(round2(owe))}</div>
                <div class="group-balance-lbl">you owe</div>
              `;
            }

            return `
              <button type="button" class="glass-bubble interactive group-card" data-open-group="${escHtml(group.id)}">
                <div class="group-left">
                  <div class="group-emoji-bubble">${escHtml(group.emoji)}</div>
                  <div style="min-width:0;">
                    <div class="group-name">${escHtml(group.name)}</div>
                    <div class="group-meta">${group.memberIds.length + 1} members • ${groupReceipts.length} ${
              groupReceipts.length === 1 ? 'bill' : 'bills'
            }</div>
                  </div>
                </div>
                <div class="group-balance-col">${balanceHtml}</div>
              </button>
            `;
          })
          .join('');

  container.innerHTML = `
    <h1 class="sr-only">Groups</h1>

    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">Groups</h2>
        <button type="button" id="btn-new-group" class="btn btn-glass btn-xs">
          ${icon('plus', 14)} New Group
        </button>
      </div>
      ${cardsHtml}
    </section>
  `;

  const newGroupBtn = container.querySelector('#btn-new-group');
  if (newGroupBtn) newGroupBtn.addEventListener('click', () => openCreateGroupSheet());
  const emptyBtn = container.querySelector('#btn-empty-new-group');
  if (emptyBtn) emptyBtn.addEventListener('click', () => openCreateGroupSheet());

  container.querySelectorAll('[data-open-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openGroupDetailSheet(btn.getAttribute('data-open-group'));
    });
  });
}

function openCreateGroupSheet() {
  const state = getState();
  let chosenEmoji = GROUP_EMOJIS[0];
  const selectedMembers = new Set(state.friends.slice(0, 2).map((f) => f.id));

  openSheet({
    id: 'create-group-sheet',
    title: 'New Group',
    bodyHtml: `
      <form id="create-group-form" style="display:flex;flex-direction:column;gap:14px;">
        <div class="field">
          <span class="field-label">Icon</span>
          <div class="emoji-picker">
            ${GROUP_EMOJIS.map(
              (em) =>
                `<button type="button" class="emoji-opt ${em === chosenEmoji ? 'active' : ''}" data-pick-emoji="${em}">${em}</button>`
            ).join('')}
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="cg-name">Group Name</label>
          <input id="cg-name" class="input" type="text" required placeholder="e.g. Kyoto Trip, Beach House" />
        </div>

        <div class="field">
          <span class="field-label">Members</span>
          <div class="chip-wrap">
            ${
              state.friends.length
                ? state.friends
                    .map(
                      (f) => `
                        <button type="button" class="select-chip ${selectedMembers.has(f.id) ? 'active' : ''}" data-cg-member="${escHtml(f.id)}">
                          ${escHtml(f.name)}
                        </button>
                      `
                    )
                    .join('')
                : '<span style="font-size:12.5px;color:var(--text-muted);">Add friends on Balances first to include them.</span>'
            }
          </div>
        </div>

        <button type="submit" class="btn btn-primary btn-block">Create Group</button>
      </form>
    `,
    onMount: (entry) => {
      entry.bodyEl.querySelectorAll('[data-pick-emoji]').forEach((btn) => {
        btn.addEventListener('click', () => {
          chosenEmoji = btn.getAttribute('data-pick-emoji');
          entry.bodyEl.querySelectorAll('[data-pick-emoji]').forEach((b) => {
            b.classList.toggle('active', b === btn);
          });
        });
      });

      entry.bodyEl.querySelectorAll('[data-cg-member]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const fid = btn.getAttribute('data-cg-member');
          if (selectedMembers.has(fid)) selectedMembers.delete(fid);
          else selectedMembers.add(fid);
          btn.classList.toggle('active', selectedMembers.has(fid));
        });
      });

      entry.bodyEl.querySelector('#create-group-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = entry.bodyEl.querySelector('#cg-name').value.trim();
        if (!name) return;
        const created = addGroup({
          emoji: chosenEmoji,
          name,
          memberIds: Array.from(selectedMembers),
        });
        showToast(`Created ${created.emoji} ${created.name}`, 'success');
        entry.close();
      });
    },
  });
}

function openGroupDetailSheet(groupId) {
  const sheet = openSheet({
    id: 'group-detail-sheet',
    title: 'Group',
    bodyHtml: '',
    onMount: (entry) => {
      const render = () => {
        const state = getState();
        const group = state.groups.find((g) => g.id === groupId);
        if (!group) {
          entry.close();
          return;
        }

        const groupBalances = getFriendBalances(group.id);
        const groupReceipts = state.receipts.filter((r) => r.groupId === group.id);

        const membersHtml = group.memberIds
          .map((fid) => {
            const friend = getFriendById(fid);
            if (!friend) return '';
            const bal = groupBalances[fid] || 0;
            const statusText =
              bal > 0.005
                ? `<span style="color:var(--green);font-weight:700;" class="mono">+${fmtMoney(bal)}</span>`
                : bal < -0.005
                ? `<span style="color:var(--red);font-weight:700;" class="mono">-${fmtMoney(bal)}</span>`
                : `<span style="color:var(--text-muted);font-size:12px;">Settled</span>`;

            return `
              <div class="paid-row">
                <div class="paid-row-left">
                  <div class="avatar avatar-sm" style="background:${avatarColorFor(friend.id)};">
                    ${escHtml(getInitials(friend.name))}
                  </div>
                  <span style="font-weight:650;font-size:14px;">${escHtml(friend.name)}</span>
                </div>
                <div class="paid-row-right">
                  ${statusText}
                  ${
                    bal < -0.005
                      ? `<button type="button" class="btn btn-primary btn-xs" data-gd-pay="${escHtml(friend.id)}">Pay</button>`
                      : ''
                  }
                </div>
              </div>
            `;
          })
          .join('');

        const billsHtml =
          groupReceipts.length === 0
            ? `<div class="empty-state" style="padding:16px;">No bills in this group yet.</div>`
            : groupReceipts
                .map((r) => {
                  const bd = computeReceiptBreakdown(r);
                  return `
                    <button type="button" class="tx-row" style="width:100%;text-align:left;" data-gd-receipt="${escHtml(r.id)}">
                      <div>
                        <div style="font-size:14px;font-weight:700;">${escHtml(r.merchant)}</div>
                        <div style="font-size:11.5px;color:var(--text-secondary);">
                          ${escHtml(fmtShortDate(r.date))} • ${r.items.length} ${
                    r.items.length === 1 ? 'item' : 'items'
                  }${bd.allPaid ? ' • Settled ✓' : ''}
                        </div>
                      </div>
                      <div class="mono" style="font-weight:700;font-size:14px;">${fmtMoney(bd.total)}</div>
                    </button>
                  `;
                })
                .join('');

        entry.setTitle(`${group.emoji} ${group.name}`);
        entry.setBody(`
          <button type="button" id="gd-add-expense" class="btn btn-primary btn-block">
            ${icon('plus', 15)} Add Expense to ${escHtml(group.name)}
          </button>

          <div class="section-head">
            <h3 class="section-title">Member Balances</h3>
          </div>
          <div class="paid-list">
            ${membersHtml || '<div class="empty-state" style="padding:12px;">No friends assigned yet.</div>'}
          </div>

          <div class="section-head">
            <h3 class="section-title">Group Bills</h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:7px;">
            ${billsHtml}
          </div>

          <button type="button" class="btn btn-red btn-xs" id="gd-delete-group" style="align-self:flex-start;margin-top:4px;">
            ${icon('trash', 13)} Delete Group
          </button>
        `);

        entry.bodyEl.querySelector('#gd-add-expense').addEventListener('click', () => {
          entry.close();
          openNewSplitSheet({
            defaultGroupId: group.id,
            defaultMemberIds: group.memberIds,
          });
        });

        entry.bodyEl.querySelectorAll('[data-gd-receipt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            openReceiptModal(btn.getAttribute('data-gd-receipt'));
          });
        });

        entry.bodyEl.querySelectorAll('[data-gd-pay]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const fid = btn.getAttribute('data-gd-pay');
            const friend = getFriendById(fid);
            const bal = groupBalances[fid] || 0;
            if (!friend || bal >= 0) return;
            openPaymentHandoffSheet({
              recipientId: friend.id,
              recipientName: friend.name,
              handles: friend.handles,
              amount: Math.abs(bal),
              note: group.name,
            });
          });
        });

        entry.bodyEl.querySelector('#gd-delete-group').addEventListener('click', () => {
          deleteGroup(group.id);
          showToast(`Deleted ${group.name}`, 'info');
          entry.close();
        });
      };

      render();
    },
  });

  return sheet;
}
