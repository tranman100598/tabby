import { round2 } from './format.js';

/**
 * Compute receipt totals and per-person itemized shares with proportional tax & tip.
 * Supports multi-claimer items (item price splits evenly among all claimers on that item).
 */
export function computeReceiptBreakdown(receipt) {
  const items = Array.isArray(receipt.items) ? receipt.items : [];
  const subtotal = round2(items.reduce((sum, item) => sum + (Number(item.price) || 0), 0));
  const tax = round2(Number(receipt.tax) || 0);
  const tipPct = Number(receipt.tipPct) || 0;
  const tip = receipt.tipAmount != null && receipt.tipMode === 'fixed'
    ? round2(Number(receipt.tipAmount) || 0)
    : round2(subtotal * (tipPct / 100));
  const total = round2(subtotal + tax + tip);

  // Collect all unique participant IDs referenced in participants list or item claimers
  const participantSet = new Set();
  if (receipt.paidBy) participantSet.add(receipt.paidBy);
  if (Array.isArray(receipt.participants)) {
    receipt.participants.forEach((p) => participantSet.add(p));
  }
  items.forEach((item) => {
    if (Array.isArray(item.claimers)) {
      item.claimers.forEach((c) => participantSet.add(c));
    }
  });

  const perPersonSubtotal = {};
  participantSet.forEach((pid) => {
    perPersonSubtotal[pid] = 0;
  });

  let unclaimedSubtotal = 0;
  items.forEach((item) => {
    const price = Number(item.price) || 0;
    const claimers = Array.isArray(item.claimers) ? item.claimers.filter(Boolean) : [];
    if (claimers.length === 0) {
      unclaimedSubtotal += price;
    } else {
      const share = price / claimers.length;
      claimers.forEach((pid) => {
        perPersonSubtotal[pid] = (perPersonSubtotal[pid] || 0) + share;
      });
    }
  });

  const shares = {};
  const denom = subtotal > 0 ? subtotal : 1;

  participantSet.forEach((pid) => {
    const sub = round2(perPersonSubtotal[pid] || 0);
    const ratio = subtotal > 0 ? sub / denom : 0;
    const pTax = round2(tax * ratio);
    const pTip = round2(tip * ratio);
    const pTotal = round2(sub + pTax + pTip);
    shares[pid] = {
      subtotal: sub,
      tax: pTax,
      tip: pTip,
      total: pTotal,
    };
  });

  const paidMap = receipt.paidByStatus || {};
  const nonPayers = Array.from(participantSet).filter(
    (pid) => pid !== receipt.paidBy && (shares[pid]?.total || 0) > 0.005
  );
  const allPaid = nonPayers.length > 0 && nonPayers.every((pid) => Boolean(paidMap[pid]));

  return {
    subtotal,
    tax,
    tip,
    tipPct,
    total,
    unclaimedSubtotal: round2(unclaimedSubtotal),
    participants: Array.from(participantSet),
    shares,
    allPaid,
  };
}

/**
 * Compute proportional share for a standalone guest selecting item indices.
 */
export function computeGuestShare(receipt, claimedItemIds) {
  const items = Array.isArray(receipt.items) ? receipt.items : [];
  const claimedSet = new Set(claimedItemIds || []);
  const fullSubtotal = round2(items.reduce((s, it) => s + (Number(it.price) || 0), 0));
  const tax = round2(Number(receipt.tax) || 0);
  const tipPct = Number(receipt.tipPct) || 0;
  const tip = round2(fullSubtotal * (tipPct / 100));
  const fullTotal = round2(fullSubtotal + tax + tip);

  let guestSubtotal = 0;
  const claimedItems = [];

  items.forEach((item) => {
    if (claimedSet.has(item.id)) {
      const otherCount = Array.isArray(item.existingClaimers)
        ? item.existingClaimers.length
        : 0;
      const splitCount = otherCount + 1;
      const myShare = round2((Number(item.price) || 0) / splitCount);
      guestSubtotal += myShare;
      claimedItems.push({
        ...item,
        splitCount,
        myShare,
      });
    }
  });

  guestSubtotal = round2(guestSubtotal);
  const ratio = fullSubtotal > 0 ? guestSubtotal / fullSubtotal : 0;
  const guestTax = round2(tax * ratio);
  const guestTip = round2(tip * ratio);
  const guestTotal = round2(guestSubtotal + guestTax + guestTip);

  return {
    fullSubtotal,
    tax,
    tip,
    tipPct,
    fullTotal,
    claimedItems,
    guestSubtotal,
    guestTax,
    guestTip,
    guestTotal,
  };
}
