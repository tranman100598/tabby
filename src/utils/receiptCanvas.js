import { fmtMoney, fmtReceiptDate } from './format.js';

/**
 * Render a crisp high-DPI thermal paper receipt PNG with serrated zigzag bottom edge
 * via HTML5 <canvas> and trigger download for zero-account guests.
 */
export function downloadReceiptPng({
  merchant,
  date,
  guestName,
  hostName,
  claimedItems,
  subtotal,
  tax,
  tip,
  tipPct,
  total,
  isPaid,
}) {
  const dpr = 2;
  const width = 420;
  const padX = 28;
  const lineH = 26;
  const itemRows = claimedItems.length || 1;
  const paperTop = 24;
  const headerH = 98;
  const itemsH = itemRows * lineH + 26;
  const totalsH = 128;
  const footerH = 56;
  const zigzagH = 12;
  const paperBodyH = headerH + itemsH + totalsH + footerH;
  const height = paperTop + paperBodyH + zigzagH + 28;

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  // Soft Liquid Glass backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#EEF2F8');
  bgGrad.addColorStop(1, '#E2E9F4');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Paper shadow + shape with serrated bottom edge
  const rx = 22;
  const rw = width - rx * 2;
  const ry = paperTop;
  const rBottom = ry + paperBodyH;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  ctx.beginPath();
  ctx.moveTo(rx + 18, ry);
  ctx.lineTo(rx + rw - 18, ry);
  ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + 18);
  ctx.lineTo(rx + rw, rBottom);

  const toothW = 14;
  const teeth = Math.floor(rw / toothW);
  const actualTooth = rw / teeth;
  for (let i = teeth - 1; i >= 0; i -= 1) {
    const xRight = rx + (i + 1) * actualTooth;
    const xMid = rx + (i + 0.5) * actualTooth;
    const xLeft = rx + i * actualTooth;
    ctx.lineTo(xMid, rBottom + zigzagH);
    ctx.lineTo(xLeft, rBottom);
  }

  ctx.lineTo(rx, ry + 18);
  ctx.quadraticCurveTo(rx, ry, rx + 18, ry);
  ctx.closePath();

  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Header
  let y = ry + 34;
  const left = rx + padX;
  const right = rx + rw - padX;

  ctx.fillStyle = '#111827';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillText(merchant || 'Receipt', left, y);

  y += 22;
  ctx.fillStyle = '#6B7280';
  ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${fmtReceiptDate(date)}  •  Host: ${hostName || 'Host'}`, left, y);

  y += 20;
  ctx.fillStyle = '#0A84FF';
  ctx.font = '600 12.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillText(`Guest Copy for ${guestName || 'Guest'}`, left, y);

  if (isPaid) {
    ctx.save();
    ctx.translate(right - 46, ry + 42);
    ctx.rotate(-0.18);
    ctx.strokeStyle = '#16A34A';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-38, -14, 76, 26);
    ctx.fillStyle = '#16A34A';
    ctx.font = '800 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAID ✓', 0, 4);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  // Dashed divider
  const drawDash = (dy) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(left, dy);
    ctx.lineTo(right, dy);
    ctx.stroke();
    ctx.restore();
  };

  y += 18;
  drawDash(y);
  y += 24;

  // Claimed items
  if (claimedItems.length === 0) {
    ctx.fillStyle = '#6B7280';
    ctx.font = '500 13px -apple-system, Inter, sans-serif';
    ctx.fillText('No items selected', left, y);
    y += lineH;
  } else {
    claimedItems.forEach((item) => {
      const label =
        item.splitCount > 1
          ? `${item.name} (1/${item.splitCount})`
          : item.name;
      const truncated = label.length > 26 ? `${label.slice(0, 25)}…` : label;
      ctx.fillStyle = '#18181B';
      ctx.font = '500 13.5px -apple-system, Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(truncated, left, y);

      ctx.font = '600 13.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(fmtMoney(item.myShare), right, y);
      y += lineH;
    });
  }

  ctx.textAlign = 'left';
  y += 6;
  drawDash(y);
  y += 24;

  const drawRow = (label, value, bold = false) => {
    ctx.fillStyle = bold ? '#111827' : '#6B7280';
    ctx.font = bold
      ? '700 16px -apple-system, Inter, sans-serif'
      : '500 13px -apple-system, Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, left, y);

    ctx.fillStyle = bold ? '#0A84FF' : '#374151';
    ctx.font = bold
      ? '700 17px "JetBrains Mono", monospace'
      : '500 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(value, right, y);
    y += bold ? 28 : 22;
  };

  drawRow('Subtotal', fmtMoney(subtotal));
  drawRow('Proportional Tax', fmtMoney(tax));
  drawRow(`Proportional Tip (${tipPct}%)`, fmtMoney(tip));
  y += 4;
  drawDash(y - 14);
  drawRow('Your Total', fmtMoney(total), true);

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('SPLIT WITH TABBY • PAPER RECEIPT COPY', width / 2, rBottom - 16);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const slug = String(merchant || 'receipt')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  link.download = `tabby-${slug || 'receipt'}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}
