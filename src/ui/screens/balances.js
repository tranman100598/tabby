import {
  getFriendBalances,
  getHeroTotals,
  getState,
  resetSampleData,
  settleWithFriend,
} from '../../data/store.js';
import {
  avatarColorFor,
  escHtml,
  fmtMoney,
  getInitials,
} from '../../utils/format.js';
import { sendFriendlyNudge } from '../../utils/payment.js';
import { renderPaperReceiptHtml } from '../paperReceipt.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';
import { openFriendDetailSheet, openFriendEditorSheet } from './friendSheet.js';
import { openPaymentHandoffSheet } from './paymentSheet.js';
import { openReceiptModal } from './receiptModal.js';
import { openBalanceBreakdownSheet } from './balanceBreakdownSheet.js';

/**
 * Balances Home Screen:
 * - NO top navigation bar clutter (NO app title/logo header, NO Light/Dark toggle, NO QR button)
 * - Starts cleanly at the top with TWO side-by-side glass hero bubbles:
 *   "Owed to you" (green) and "You owe" (red) — NO Net Balance hero, NO Simplify Debts
 * - Incoming E-Receipts alert pill
 * - Recent Bill serrated paper receipt preview
 * - Friends list (+ Add Friend, tap for history, 1-tap Pay, Nudge, or ✓ Mark Received)
 */
export function renderBalancesScreen(container, { onNavigate }) {
  const state = getState();
  const totals = getHeroTotals();
  const balances = getFriendBalances();
  const latestReceipt = state.receipts[0] || null;
  const unreadEReceipts = state.eReceipts || [];

  const eReceiptPillHtml =
    unreadEReceipts.length > 0
      ? `
        <button type="button" id="home-ereceipt-pill" class="glass-pill ereceipt-alert-pill">
          <div class="ereceipt-alert-left">
            <div class="ereceipt-icon-bubble">${icon('mail', 17)}</div>
            <div class="ereceipt-alert-text">
              <span class="ereceipt-alert-title">${unreadEReceipts.length} Incoming ${
          unreadEReceipts.length === 1 ? 'E-Receipt' : 'E-Receipts'
        }</span>
              <span class="ereceipt-alert-sub">${escHtml(
                unreadEReceipts.map((r) => r.merchant).join(' • ')
              )}</span>
            </div>
          </div>
          <span style="color:var(--accent);display:flex;align-items:center;">${icon('chevronRight', 18)}</span>
        </button>
      `
      : '';

  const recentBillHtml = latestReceipt
    ? `
      <section class="section-stack">
        <div class="section-head">
          <h2 class="section-title">Recent Bill</h2>
          <button type="button" class="btn btn-soft btn-xs" id="btn-view-all-receipts">All Bills</button>
        </div>
        <div id="home-recent-receipt" role="button" tabindex="0" style="cursor:pointer;" aria-label="Open ${escHtml(latestReceipt.merchant)} receipt">
          ${renderPaperReceiptHtml(latestReceipt, { mode: 'preview' })}
        </div>
      </section>
    `
    : '';

  const friendsRowsHtml =
    state.friends.length === 0
      ? `
        <div class="glass-bubble empty-state">
          <div style="font-weight:650;color:var(--text);">No friends added yet</div>
          <div style="font-size:12.5px;color:var(--text-secondary);">Add a friend or tap + below to split your first bill.</div>
          <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;justify-content:center;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-empty-add-friend">${icon('userPlus', 15)} Add Friend</button>
            <button type="button" class="btn btn-glass btn-sm" id="btn-empty-load-demo">Load Demo Data</button>
          </div>
        </div>
      `
      : `
        <div class="glass-bubble friends-card">
          ${state.friends
            .map((friend) => {
              const bal = balances[friend.id] || 0;
              let statusHtml = `<span class="friend-status">Settled up</span>`;
              let actionsHtml = '';

              if (bal > 0.005) {
                statusHtml = `<span class="friend-status green">Owes you <span class="mono">${fmtMoney(bal)}</span></span>`;
                actionsHtml = `
                  <button type="button" class="btn btn-soft btn-xs" data-nudge-friend="${escHtml(friend.id)}">Nudge</button>
                  <button type="button" class="btn btn-green btn-xs" data-received-friend="${escHtml(friend.id)}">✓ Received</button>
                `;
              } else if (bal < -0.005) {
                statusHtml = `<span class="friend-status red">You owe <span class="mono">${fmtMoney(bal)}</span></span>`;
                actionsHtml = `
                  <button type="button" class="btn btn-primary btn-xs" data-pay-friend="${escHtml(friend.id)}">Pay ${fmtMoney(bal)}</button>
                `;
              }

              return `
                <div class="friend-row">
                  <button type="button" class="friend-main" data-open-friend="${escHtml(friend.id)}">
                    <div class="avatar" style="background:${avatarColorFor(friend.id)};">
                      ${escHtml(getInitials(friend.name))}
                    </div>
                    <div class="friend-info">
                      <span class="friend-name">${escHtml(friend.name)}</span>
                      ${statusHtml}
                    </div>
                  </button>
                  <div class="friend-actions">${actionsHtml}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;

  container.innerHTML = `
    <h1 class="sr-only">Tabby Balances</h1>

    <!-- Clean Top: Two Side-by-Side Tappable Hero Glass Bubbles ONLY -->
    <section class="hero-grid" aria-label="Balance summary">
      <button type="button" class="glass-bubble interactive hero-bubble owed-to-you" id="hero-owed-to-you" aria-label="View breakdown of who owes you">
        <div class="hero-kicker">
          <span class="hero-kicker-left">
            <span class="hero-dot green"></span>
            <span>Owed to you</span>
          </span>
          <span class="hero-chevron">${icon('chevronRight', 14)}</span>
        </div>
        <div class="hero-amount green">${fmtMoney(totals.owedToYou)}</div>
        <div class="hero-sub">
          ${
            totals.owedByCount > 0
              ? `From ${totals.owedByCount} ${totals.owedByCount === 1 ? 'friend' : 'friends'}`
              : 'All clear'
          }
        </div>
      </button>

      <button type="button" class="glass-bubble interactive hero-bubble you-owe" id="hero-you-owe" aria-label="View breakdown of who you owe">
        <div class="hero-kicker">
          <span class="hero-kicker-left">
            <span class="hero-dot red"></span>
            <span>You owe</span>
          </span>
          <span class="hero-chevron">${icon('chevronRight', 14)}</span>
        </div>
        <div class="hero-amount red">${fmtMoney(totals.youOwe)}</div>
        <div class="hero-sub">
          ${
            totals.youOweCount > 0
              ? `To ${totals.youOweCount} ${totals.youOweCount === 1 ? 'friend' : 'friends'}`
              : 'All clear'
          }
        </div>
      </button>
    </section>

    ${eReceiptPillHtml}
    ${recentBillHtml}

    <section class="section-stack">
      <div class="section-head">
        <h2 class="section-title">Friends</h2>
        <button type="button" id="btn-add-friend" class="btn btn-glass btn-xs">
          ${icon('userPlus', 14)} Add Friend
        </button>
      </div>
      ${friendsRowsHtml}
    </section>
  `;

  // Bind Hero Glass Bubbles -> Detailed Balance Breakdown Sheet
  container.querySelector('#hero-owed-to-you').addEventListener('click', () => {
    openBalanceBreakdownSheet('owed');
  });
  container.querySelector('#hero-you-owe').addEventListener('click', () => {
    openBalanceBreakdownSheet('owe');
  });

  // Bind E-Receipt alert pill -> jump to Receipts tab
  const pill = container.querySelector('#home-ereceipt-pill');
  if (pill) {
    pill.addEventListener('click', () => onNavigate('receipts'));
  }

  // Bind Recent Bill serrated paper receipt preview -> open full interactive paper receipt
  const recentCard = container.querySelector('#home-recent-receipt');
  if (recentCard && latestReceipt) {
    const openLatest = () => openReceiptModal(latestReceipt.id);
    recentCard.addEventListener('click', openLatest);
    recentCard.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openLatest();
      }
    });
  }

  const allBillsBtn = container.querySelector('#btn-view-all-receipts');
  if (allBillsBtn) {
    allBillsBtn.addEventListener('click', () => onNavigate('receipts'));
  }

  // Add Friend buttons
  const addFriendBtn = container.querySelector('#btn-add-friend');
  if (addFriendBtn) {
    addFriendBtn.addEventListener('click', () => openFriendEditorSheet());
  }
  const emptyAddBtn = container.querySelector('#btn-empty-add-friend');
  if (emptyAddBtn) {
    emptyAddBtn.addEventListener('click', () => openFriendEditorSheet());
  }
  const emptyDemoBtn = container.querySelector('#btn-empty-load-demo');
  if (emptyDemoBtn) {
    emptyDemoBtn.addEventListener('click', () => {
      resetSampleData();
      showToast('Loaded sample friends & receipts ✓', 'success');
    });
  }

  // Tap Friend -> History & Detail sheet
  container.querySelectorAll('[data-open-friend]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openFriendDetailSheet(btn.getAttribute('data-open-friend'));
    });
  });

  // 1-Tap Pay
  container.querySelectorAll('[data-pay-friend]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.getAttribute('data-pay-friend');
      const friend = state.friends.find((f) => f.id === fid);
      const bal = balances[fid] || 0;
      if (!friend || bal >= 0) return;
      openPaymentHandoffSheet({
        recipientId: friend.id,
        recipientName: friend.name,
        handles: friend.handles,
        amount: Math.abs(bal),
        note: 'Tabby balance',
      });
    });
  });

  // Friendly Nudge ($0 via Web Share / sms:)
  container.querySelectorAll('[data-nudge-friend]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const fid = btn.getAttribute('data-nudge-friend');
      const friend = state.friends.find((f) => f.id === fid);
      const bal = balances[fid] || 0;
      if (!friend) return;
      const res = await sendFriendlyNudge({
        friendName: friend.name.split(/\s+/)[0],
        phone: friend.handles?.appleCash || friend.handles?.zelle,
        amount: bal,
        myHandles: state.settings.profile.handles,
      });
      if (res.method === 'clipboard') {
        showToast(`Copied nudge for ${friend.name}`, 'success');
      } else if (res.method !== 'cancelled') {
        showToast(`Nudge ready for ${friend.name}`, 'success');
      }
    });
  });

  // ✓ Mark Received
  container.querySelectorAll('[data-received-friend]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.getAttribute('data-received-friend');
      const friend = state.friends.find((f) => f.id === fid);
      if (!friend) return;
      const amt = settleWithFriend(fid, 'received', 'Direct');
      showToast(`Marked ${fmtMoney(amt)} received from ${friend.name} ✓`, 'success');
    });
  });
}
