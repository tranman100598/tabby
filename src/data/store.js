import { createSampleState } from './sampleData.js';
import { computeReceiptBreakdown } from '../utils/receiptMath.js';
import { round2, uid } from '../utils/format.js';

const BASE_STORAGE_KEY = 'tabby_state_v1';

const listeners = new Set();
let activeStorageKey = `${BASE_STORAGE_KEY}_demo`;
let state = createSampleState();

export function createBlankUserState(user = {}) {
  const displayName = String(user.name || 'You').trim() || 'You';
  const slug =
    displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 16) || 'me';
  const email = String(user.email || '').trim();
  const phone = String(user.phone || '').trim();

  return {
    version: 1,
    settings: {
      theme: 'light',
      accent: 'blue',
      zelleBank: 'amex',
      customBankUrl: '',
      profile: {
        name: displayName,
        checkoutEmail: `${slug}@r.tabby.app`,
        handles: {
          zelle: email || phone || '',
          venmo: '',
          appleCash: phone || email || '',
          cashApp: '',
          paypal: '',
        },
        zelleQrDataUrl: '',
      },
    },
    friends: [],
    groups: [],
    receipts: [],
    eReceipts: [],
    settlements: [],
  };
}

function mergeWithFallback(parsed, fallback) {
  if (!parsed || typeof parsed !== 'object') return fallback;
  return {
    ...fallback,
    ...parsed,
    settings: {
      ...fallback.settings,
      ...(parsed.settings || {}),
      profile: {
        ...fallback.settings.profile,
        ...(parsed.settings?.profile || {}),
        handles: {
          ...fallback.settings.profile.handles,
          ...(parsed.settings?.profile?.handles || {}),
        },
      },
    },
    friends: Array.isArray(parsed.friends) ? parsed.friends : fallback.friends,
    groups: Array.isArray(parsed.groups) ? parsed.groups : fallback.groups,
    receipts: Array.isArray(parsed.receipts) ? parsed.receipts : fallback.receipts,
    eReceipts: Array.isArray(parsed.eReceipts) ? parsed.eReceipts : fallback.eReceipts,
    settlements: Array.isArray(parsed.settlements) ? parsed.settlements : fallback.settlements,
  };
}

function loadStateForKey(storageKey, fallbackFactory) {
  const fallback = fallbackFactory();
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    return mergeWithFallback(JSON.parse(raw), fallback);
  } catch {
    return fallback;
  }
}

export function setActiveUserScope(user, { isDemo = false } = {}) {
  const uidSafe = user?.id ? String(user.id).replace(/[^a-zA-Z0-9_-]/g, '_') : 'demo';
  activeStorageKey = `${BASE_STORAGE_KEY}_${uidSafe}`;
  state = loadStateForKey(activeStorageKey, () =>
    isDemo ? createSampleState() : createBlankUserState(user)
  );
  applyThemeAttributes();
  listeners.forEach((fn) => fn(state));
}

export function hydrateStateFromCloud(cloudState) {
  if (!cloudState || typeof cloudState !== 'object') return;
  state = mergeWithFallback(cloudState, createBlankUserState());
  saveState();
  applyThemeAttributes();
  listeners.forEach((fn) => fn(state));
}

function saveState() {
  try {
    localStorage.setItem(activeStorageKey, JSON.stringify(state));
  } catch (err) {
    console.warn('Tabby localStorage save warning:', err);
  }
}

function notify() {
  saveState();
  applyThemeAttributes();
  listeners.forEach((fn) => fn(state));
}

export function applyThemeAttributes() {
  const html = document.documentElement;
  const theme = state.settings.theme === 'dark' ? 'dark' : 'light';
  const accent = ['blue', 'mint', 'coral'].includes(state.settings.accent)
    ? state.settings.accent
    : 'blue';
  html.setAttribute('data-theme', theme);
  html.setAttribute('data-accent', accent);
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? '#000000' : '#EEF1F6');
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return state;
}

export function getFriendById(friendId) {
  return state.friends.find((f) => f.id === friendId) || null;
}

export function getParticipantName(pid) {
  if (pid === 'me') return state.settings.profile.name || 'You';
  const friend = getFriendById(pid);
  if (friend) return friend.name;
  if (String(pid).startsWith('guest:')) return String(pid).slice(6);
  return 'Guest';
}

export function getParticipantFirstName(pid) {
  if (pid === 'me') return 'You';
  const full = getParticipantName(pid);
  return full.split(/\s+/)[0] || full;
}

/**
 * Compute per-friend balance relative to 'me':
 *   positive (+) => friend owes YOU
 *   negative (-) => YOU owe friend
 */
export function getFriendBalances(filterGroupId = null) {
  const balances = {};
  state.friends.forEach((f) => {
    balances[f.id] = 0;
  });

  state.receipts.forEach((receipt) => {
    if (filterGroupId && receipt.groupId !== filterGroupId) return;
    const breakdown = computeReceiptBreakdown(receipt);
    const paidStatus = receipt.paidByStatus || {};

    if (receipt.paidBy === 'me') {
      Object.entries(breakdown.shares).forEach(([pid, share]) => {
        if (pid === 'me' || share.total <= 0.005) return;
        if (!paidStatus[pid]) {
          balances[pid] = round2((balances[pid] || 0) + share.total);
        }
      });
    } else if (receipt.paidBy && balances[receipt.paidBy] !== undefined) {
      const myShare = breakdown.shares.me?.total || 0;
      if (myShare > 0.005 && !paidStatus.me) {
        balances[receipt.paidBy] = round2(balances[receipt.paidBy] - myShare);
      }
    }
  });

  return balances;
}

/**
 * Two separate hero totals ONLY (Owed to you / You owe) — never Net Balance or Simplify Debts.
 */
export function getHeroTotals() {
  const balances = getFriendBalances();
  let owedToYou = 0;
  let youOwe = 0;
  let owedByCount = 0;
  let youOweCount = 0;

  Object.values(balances).forEach((val) => {
    if (val > 0.005) {
      owedToYou += val;
      owedByCount += 1;
    } else if (val < -0.005) {
      youOwe += Math.abs(val);
      youOweCount += 1;
    }
  });

  return {
    owedToYou: round2(owedToYou),
    youOwe: round2(youOwe),
    owedByCount,
    youOweCount,
  };
}

/**
 * Detailed breakdown for clicking "Owed to you" ('owed') or "You owe" ('owe') hero bubbles.
 * Returns each person with an open balance in that direction plus their open bills (with trip/group & date).
 */
export function getBalanceBreakdown(mode = 'owed') {
  const balances = getFriendBalances();
  const groupsById = Object.fromEntries(state.groups.map((g) => [g.id, g]));
  const items = [];

  Object.entries(balances).forEach(([pid, netBal]) => {
    const matches = mode === 'owed' ? netBal > 0.005 : netBal < -0.005;
    if (!matches) return;

    const friend = getFriendById(pid);
    const bills = [];

    state.receipts.forEach((r) => {
      const bd = computeReceiptBreakdown(r);
      const paidStatus = r.paidByStatus || {};
      const group = r.groupId ? groupsById[r.groupId] || null : null;

      if (r.paidBy === 'me') {
        const share = bd.shares[pid]?.total || 0;
        if (share > 0.005 && !paidStatus[pid]) {
          bills.push({
            receiptId: r.id,
            merchant: r.merchant,
            date: r.date,
            amount: share,
            direction: 'owed',
            groupName: group ? group.name : '',
            groupEmoji: group ? group.emoji : '',
            itemCount: (r.items || []).length,
          });
        }
      } else if (r.paidBy === pid) {
        const myShare = bd.shares.me?.total || 0;
        if (myShare > 0.005 && !paidStatus.me) {
          bills.push({
            receiptId: r.id,
            merchant: r.merchant,
            date: r.date,
            amount: myShare,
            direction: 'owe',
            groupName: group ? group.name : '',
            groupEmoji: group ? group.emoji : '',
            itemCount: (r.items || []).length,
          });
        }
      }
    });

    bills.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    items.push({
      participantId: pid,
      friend,
      name: friend ? friend.name : getParticipantName(pid),
      amount: round2(Math.abs(netBal)),
      bills,
    });
  });

  items.sort((a, b) => b.amount - a.amount);
  const total = round2(items.reduce((sum, entry) => sum + entry.amount, 0));

  return { mode, total, people: items };
}

export function getFriendHistory(friendId) {
  const entries = [];

  state.receipts.forEach((r) => {
    const bd = computeReceiptBreakdown(r);
    const isRelevant =
      r.paidBy === friendId ||
      (r.paidBy === 'me' && (bd.shares[friendId]?.total || 0) > 0.005) ||
      (r.participants || []).includes(friendId);

    if (!isRelevant) return;

    const paidStatus = r.paidByStatus || {};
    let delta = 0;
    let settled = false;
    if (r.paidBy === 'me') {
      delta = bd.shares[friendId]?.total || 0;
      settled = Boolean(paidStatus[friendId]);
    } else if (r.paidBy === friendId) {
      delta = -(bd.shares.me?.total || 0);
      settled = Boolean(paidStatus.me);
    }

    if (Math.abs(delta) > 0.005) {
      entries.push({
        type: 'receipt',
        id: r.id,
        title: r.merchant,
        date: r.date,
        delta,
        settled,
        receiptId: r.id,
      });
    }
  });

  state.settlements.forEach((s) => {
    if (s.friendId !== friendId) return;
    entries.push({
      type: 'settlement',
      id: s.id,
      title: s.direction === 'received' ? `Received via ${s.method}` : `Paid via ${s.method}`,
      note: s.note || '',
      date: s.date,
      delta: s.direction === 'received' ? s.amount : -s.amount,
      settled: true,
    });
  });

  entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return entries;
}

/* ---------- Mutations ---------- */

export function updateSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  notify();
}

export function updateProfile(patch) {
  state.settings.profile = {
    ...state.settings.profile,
    ...patch,
    handles: {
      ...state.settings.profile.handles,
      ...(patch.handles || {}),
    },
  };
  notify();
}

export function addFriend({ name, handles }) {
  const friend = {
    id: uid('f'),
    name: String(name || '').trim(),
    handles: {
      zelle: handles?.zelle?.trim() || '',
      venmo: handles?.venmo?.trim() || '',
      appleCash: handles?.appleCash?.trim() || '',
      cashApp: handles?.cashApp?.trim() || '',
      paypal: handles?.paypal?.trim() || '',
    },
  };
  state.friends.push(friend);
  notify();
  return friend;
}

export function updateFriend(friendId, { name, handles }) {
  const idx = state.friends.findIndex((f) => f.id === friendId);
  if (idx === -1) return;
  state.friends[idx] = {
    ...state.friends[idx],
    name: String(name || state.friends[idx].name).trim(),
    handles: {
      ...state.friends[idx].handles,
      ...(handles || {}),
    },
  };
  notify();
}

export function removeFriend(friendId) {
  state.friends = state.friends.filter((f) => f.id !== friendId);
  state.groups = state.groups.map((g) => ({
    ...g,
    memberIds: g.memberIds.filter((id) => id !== friendId),
  }));
  notify();
}

export function addGroup({ emoji, name, memberIds }) {
  const group = {
    id: uid('g'),
    emoji: emoji || '✨',
    name: String(name || 'New Group').trim(),
    memberIds: Array.from(new Set(memberIds || [])),
  };
  state.groups.unshift(group);
  notify();
  return group;
}

export function deleteGroup(groupId) {
  state.groups = state.groups.filter((g) => g.id !== groupId);
  state.receipts = state.receipts.map((r) =>
    r.groupId === groupId ? { ...r, groupId: '' } : r
  );
  notify();
}

export function addReceipt(receiptInput) {
  const receipt = {
    id: uid('r'),
    merchant: String(receiptInput.merchant || 'Untitled Split').trim(),
    date: receiptInput.date || new Date().toISOString(),
    groupId: receiptInput.groupId || '',
    paidBy: receiptInput.paidBy || 'me',
    participants: Array.from(new Set(receiptInput.participants || ['me'])),
    tax: round2(Number(receiptInput.tax) || 0),
    tipPct: Number(receiptInput.tipPct) || 0,
    sourceUrl: receiptInput.sourceUrl || '',
    items: (receiptInput.items || []).map((item) => ({
      id: item.id || uid('it'),
      name: String(item.name || 'Item').trim(),
      price: round2(Number(item.price) || 0),
      claimers: Array.isArray(item.claimers) ? Array.from(new Set(item.claimers)) : [],
    })),
    paidByStatus: receiptInput.paidByStatus || {},
  };
  state.receipts.unshift(receipt);
  notify();
  return receipt;
}

export function updateReceipt(receiptId, updater) {
  const idx = state.receipts.findIndex((r) => r.id === receiptId);
  if (idx === -1) return null;
  const current = state.receipts[idx];
  const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
  state.receipts[idx] = next;
  notify();
  return next;
}

export function deleteReceipt(receiptId) {
  state.receipts = state.receipts.filter((r) => r.id !== receiptId);
  notify();
}

export function toggleItemClaim(receiptId, itemId, participantId = 'me') {
  return updateReceipt(receiptId, (r) => {
    const items = r.items.map((item) => {
      if (item.id !== itemId) return item;
      const set = new Set(item.claimers || []);
      if (set.has(participantId)) set.delete(participantId);
      else set.add(participantId);
      return { ...item, claimers: Array.from(set) };
    });
    const participants = Array.from(new Set([...(r.participants || []), participantId]));
    return { ...r, items, participants };
  });
}

export function toggleReceiptPaidStatus(receiptId, participantId) {
  return updateReceipt(receiptId, (r) => {
    const nextStatus = { ...(r.paidByStatus || {}) };
    nextStatus[participantId] = !nextStatus[participantId];
    return { ...r, paidByStatus: nextStatus };
  });
}

/**
 * Settle all open bills with a specific friend (either 'received' or 'paid')
 * and log a settlement record for friend transaction history.
 */
export function settleWithFriend(friendId, direction, method = 'Zelle', explicitReceiptId = null) {
  const balances = getFriendBalances();
  const currentBal = balances[friendId] || 0;
  let settledAmount = 0;
  let note = '';

  state.receipts = state.receipts.map((r) => {
    if (explicitReceiptId && r.id !== explicitReceiptId) return r;
    const bd = computeReceiptBreakdown(r);
    const nextPaid = { ...(r.paidByStatus || {}) };

    if (direction === 'received' && r.paidBy === 'me') {
      const share = bd.shares[friendId]?.total || 0;
      if (share > 0.005 && !nextPaid[friendId]) {
        nextPaid[friendId] = true;
        settledAmount += share;
        if (!note) note = r.merchant;
        return { ...r, paidByStatus: nextPaid };
      }
    }

    if (direction === 'paid' && r.paidBy === friendId) {
      const myShare = bd.shares.me?.total || 0;
      if (myShare > 0.005 && !nextPaid.me) {
        nextPaid.me = true;
        settledAmount += myShare;
        if (!note) note = r.merchant;
        return { ...r, paidByStatus: nextPaid };
      }
    }

    return r;
  });

  const finalAmt = round2(settledAmount || Math.abs(currentBal));
  if (finalAmt > 0.005) {
    state.settlements.unshift({
      id: uid('s'),
      friendId,
      direction,
      amount: finalAmt,
      method,
      note: note || 'Balance settled',
      date: new Date().toISOString(),
    });
  }

  notify();
  return finalAmt;
}

/* ---------- E-Receipt Inbox ---------- */

export function dismissEReceipt(eReceiptId) {
  state.eReceipts = state.eReceipts.filter((er) => er.id !== eReceiptId);
  notify();
}

export function convertEReceiptToBill(eReceiptId) {
  const er = state.eReceipts.find((item) => item.id === eReceiptId);
  if (!er) return null;
  state.eReceipts = state.eReceipts.filter((item) => item.id !== eReceiptId);
  const receipt = addReceipt({
    merchant: er.merchant,
    date: er.receivedAt || new Date().toISOString(),
    paidBy: 'me',
    participants: ['me', ...state.friends.slice(0, 2).map((f) => f.id)],
    tax: er.tax || 0,
    tipPct: er.tipPct ?? 18,
    items: (er.items || []).map((it) => ({
      id: uid('it'),
      name: it.name,
      price: it.price,
      claimers: ['me'],
    })),
  });
  return receipt;
}

const SIMULATED_ERECEIPTS = [
  {
    merchant: 'Sweetgreen',
    provider: 'Square',
    tax: 3.92,
    tipPct: 15,
    items: [
      { name: 'Harvest Bowl', price: 16.95 },
      { name: 'Crispy Rice Bowl', price: 16.45 },
      { name: 'Hibiscus Clover Tea ×2', price: 9.5 },
    ],
  },
  {
    merchant: 'Foreign Cinema',
    provider: 'Toast',
    tax: 10.85,
    tipPct: 20,
    items: [
      { name: 'Pacific Oysters (Half Doz)', price: 24.0 },
      { name: 'Roast Organic Chicken', price: 38.0 },
      { name: 'Warm Curry Dates & Pistachios', price: 15.0 },
      { name: 'House Champagne Split', price: 46.0 },
    ],
  },
  {
    merchant: 'Philz Coffee',
    provider: 'Clover',
    tax: 2.15,
    tipPct: 15,
    items: [
      { name: 'Mint Mojito Iced Coffee', price: 6.75 },
      { name: 'Tesora Large', price: 5.95 },
      { name: 'Avocado Toast', price: 10.5 },
    ],
  },
];

let simCursor = 0;
export function simulateIncomingEReceipt() {
  const tpl = SIMULATED_ERECEIPTS[simCursor % SIMULATED_ERECEIPTS.length];
  simCursor += 1;
  const er = {
    id: uid('er'),
    merchant: tpl.merchant,
    provider: tpl.provider,
    receivedAt: new Date().toISOString(),
    sourceEmail:
      simCursor % 2 === 1
        ? state.settings.profile.checkoutEmail || 'alex@r.tabby.app'
        : 'receipts@tabby.app',
    tax: tpl.tax,
    tipPct: tpl.tipPct,
    items: tpl.items.map((it) => ({ id: uid('eri'), name: it.name, price: it.price })),
  };
  state.eReceipts.unshift(er);
  notify();
  return er;
}

export function resetSampleData() {
  const theme = state.settings.theme;
  const accent = state.settings.accent;
  state = createSampleState();
  state.settings.theme = theme;
  state.settings.accent = accent;
  notify();
}
