import { escHtml, fmtMoney, fmtReceiptDate } from '../utils/format.js';
import { computeReceiptBreakdown } from '../utils/receiptMath.js';
import { getParticipantFirstName } from '../data/store.js';
import { icon } from './icons.js';

/**
 * Crisp SVG serrated zigzag bottom edge for thermal paper receipts.
 * Uses currentColor so it automatically adapts to Light (#FFFFFF) and OLED Dark (#1C1C1E).
 */
export function renderSerratedEdgeSvg() {
  const teeth = 24;
  const w = 360;
  const step = w / teeth;
  const h = 11;
  let d = `M 0 0 L ${w} 0 L ${w} 1 `;
  for (let i = teeth - 1; i >= 0; i -= 1) {
    const midX = (i + 0.5) * step;
    const leftX = i * step;
    d += `L ${midX.toFixed(2)} ${h} L ${leftX.toFixed(2)} 1 `;
  }
  d += 'Z';
  return `
    <svg class="paper-serrated-edge" viewBox="0 0 ${w} ${h + 1}" preserveAspectRatio="none" aria-hidden="true">
      <path d="${d}" fill="currentColor" />
    </svg>
  `;
}

/**
 * Render tactile thermal paper receipt card.
 * mode: 'preview' (for Balances Home) | 'host' (interactive edit/claim) | 'guest' (zero-account guest claim)
 */
export function renderPaperReceiptHtml(
  receipt,
  {
    mode = 'host',
    activeClaimerId = 'me',
    guestClaimedIds = null,
    isPaidStamp = false,
    showBadge = true,
  } = {}
) {
  const breakdown = computeReceiptBreakdown(receipt);
  const items = Array.isArray(receipt.items) ? receipt.items : [];
  const isPreview = mode === 'preview';
  const visibleItems = isPreview ? items.slice(0, 3) : items;
  const remainingCount = isPreview ? Math.max(0, items.length - visibleItems.length) : 0;

  const showPaid = isPaidStamp || (mode !== 'guest' && breakdown.allPaid);

  const badgeHtml = !showBadge
    ? ''
    : showPaid
    ? `<span class="paper-badge paid">SETTLED</span>`
    : `<span class="paper-badge">${items.length} ${items.length === 1 ? 'ITEM' : 'ITEMS'}</span>`;

  const itemsHtml = visibleItems
    .map((item) => {
      if (mode === 'guest') {
        const claimedByGuest = guestClaimedIds ? guestClaimedIds.has(item.id) : false;
        const othersCount = Array.isArray(item.existingClaimers)
          ? item.existingClaimers.length
          : 0;
        const totalOnItem = othersCount + (claimedByGuest ? 1 : 0);
        const splitHint =
          claimedByGuest && totalOnItem > 1
            ? `<span class="paper-split-hint">1/${totalOnItem}</span>`
            : '';

        const chips = [];
        if (claimedByGuest) chips.push(`<span class="claimer-chip is-me">You</span>`);
        if (othersCount > 0) {
          chips.push(
            `<span class="claimer-chip">+${othersCount} ${othersCount === 1 ? 'other' : 'others'}</span>`
          );
        }

        return `
          <button type="button" class="paper-item-row clickable ${claimedByGuest ? 'claimed' : ''}" data-guest-toggle-item="${escHtml(item.id)}">
            <div class="paper-item-left">
              <span class="paper-check">${claimedByGuest ? icon('check', 13) : ''}</span>
              <div class="paper-item-info">
                <span class="paper-item-name">${escHtml(item.name)}</span>
                ${chips.length ? `<div class="paper-claimers">${chips.join('')}</div>` : ''}
              </div>
            </div>
            <div class="paper-item-right">
              ${splitHint}
              <span class="paper-price">${fmtMoney(item.price)}</span>
            </div>
          </button>
        `;
      }

      const claimers = Array.isArray(item.claimers) ? item.claimers : [];
      const isClaimedByActive = claimers.includes(activeClaimerId);
      const chipsHtml = claimers
        .map(
          (pid) =>
            `<span class="claimer-chip ${pid === 'me' ? 'is-me' : ''}">${escHtml(
              getParticipantFirstName(pid)
            )}</span>`
        )
        .join('');

      if (isPreview) {
        return `
          <div class="paper-item-row">
            <div class="paper-item-left">
              <div class="paper-item-info">
                <span class="paper-item-name">${escHtml(item.name)}</span>
                ${chipsHtml ? `<div class="paper-claimers">${chipsHtml}</div>` : ''}
              </div>
            </div>
            <div class="paper-item-right">
              <span class="paper-price">${fmtMoney(item.price)}</span>
            </div>
          </div>
        `;
      }

      return `
        <div class="paper-item-row clickable ${isClaimedByActive ? 'claimed' : ''}" data-host-item-row="${escHtml(item.id)}">
          <button type="button" class="paper-item-left" style="text-align:left;" data-toggle-claim="${escHtml(item.id)}">
            <span class="paper-check">${isClaimedByActive ? icon('check', 13) : ''}</span>
            <div class="paper-item-info">
              <span class="paper-item-name">${escHtml(item.name)}</span>
              <div class="paper-claimers">
                ${chipsHtml || '<span class="claimer-chip">Tap to claim</span>'}
              </div>
            </div>
          </button>
          <div class="paper-item-right">
            ${
              claimers.length > 1
                ? `<span class="paper-split-hint">÷${claimers.length}</span>`
                : ''
            }
            <span class="paper-price">${fmtMoney(item.price)}</span>
            <button type="button" class="paper-item-edit-btn" data-edit-item="${escHtml(item.id)}" aria-label="Edit item ${escHtml(item.name)}">
              ${icon('edit', 14)}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  const moreHint =
    remainingCount > 0
      ? `<div class="paper-meta" style="padding:4px 0 2px;">+${remainingCount} more ${
          remainingCount === 1 ? 'item' : 'items'
        } — tap to open &amp; split</div>`
      : '';

  const paidByLabel =
    mode === 'guest'
      ? `HOST: ${escHtml(receipt.hostName || 'Host')}`
      : `PAID BY ${escHtml(getParticipantFirstName(receipt.paidBy || 'me')).toUpperCase()}`;

  return `
    <div class="paper-receipt-wrap">
      <div class="paper-receipt">
        ${showPaid ? `<div class="paid-stamp" aria-label="Paid">PAID ✓</div>` : ''}
        <div class="paper-header">
          <div>
            <h3 class="paper-merchant">${escHtml(receipt.merchant)}</h3>
            <div class="paper-meta">${escHtml(fmtReceiptDate(receipt.date))} • ${paidByLabel}</div>
          </div>
          ${badgeHtml}
        </div>
        <hr class="paper-dash" />
        <div class="paper-items">
          ${itemsHtml || '<div class="paper-meta">No items yet</div>'}
          ${moreHint}
        </div>
        <hr class="paper-dash" />
        <div class="paper-totals">
          <div class="paper-total-row">
            <span>Subtotal</span>
            <span class="paper-price">${fmtMoney(breakdown.subtotal)}</span>
          </div>
          <div class="paper-total-row">
            <span>Tax</span>
            <span class="paper-price">${fmtMoney(breakdown.tax)}</span>
          </div>
          <div class="paper-total-row">
            <span>Tip (${breakdown.tipPct}%)</span>
            <span class="paper-price">${fmtMoney(breakdown.tip)}</span>
          </div>
          <div class="paper-total-row grand">
            <span>TOTAL</span>
            <span class="paper-price">${fmtMoney(breakdown.total)}</span>
          </div>
        </div>
      </div>
      ${renderSerratedEdgeSvg()}
    </div>
  `;
}
