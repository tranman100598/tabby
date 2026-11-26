/**
 * Compact UTF-8 safe base64url codec for stateless ?guest=<base64url> QR links.
 * Keeps payload small so QR codes stay crisp and fast to scan on iPhone cameras.
 */

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url) {
  let b64 = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeGuestPayload(receipt, hostProfile) {
  const compactHandles = {};
  const h = hostProfile?.handles || {};
  if (h.zelle) compactHandles.z = h.zelle;
  if (h.venmo) compactHandles.v = h.venmo;
  if (h.appleCash) compactHandles.a = h.appleCash;
  if (h.cashApp) compactHandles.c = h.cashApp;
  if (h.paypal) compactHandles.p = h.paypal;

  const payload = {
    v: 1,
    id: receipt.id,
    m: receipt.merchant,
    d: receipt.date,
    tx: Number(receipt.tax) || 0,
    tp: Number(receipt.tipPct) || 0,
    h: hostProfile?.name || 'Host',
    p: compactHandles,
    i: (receipt.items || []).map((item) => [
      item.id,
      item.name,
      Number(item.price) || 0,
      Array.isArray(item.claimers) ? item.claimers.length : 0,
    ]),
  };

  return toBase64Url(JSON.stringify(payload));
}

export function decodeGuestPayload(encoded) {
  try {
    const raw = JSON.parse(fromBase64Url(encoded));
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.i)) return null;

    const p = raw.p || {};
    return {
      id: raw.id || 'guest_receipt',
      merchant: raw.m || 'Shared Receipt',
      date: raw.d || new Date().toISOString(),
      tax: Number(raw.tx) || 0,
      tipPct: Number(raw.tp) || 0,
      hostName: raw.h || 'Host',
      hostHandles: {
        zelle: p.z || '',
        venmo: p.v || '',
        appleCash: p.a || '',
        cashApp: p.c || '',
        paypal: p.p || '',
      },
      items: raw.i.map((tuple, idx) => ({
        id: String(tuple[0] || `item_${idx}`),
        name: String(tuple[1] || 'Item'),
        price: Number(tuple[2]) || 0,
        existingClaimers: Array.from({ length: Number(tuple[3]) || 0 }, (_, n) => `p${n}`),
      })),
    };
  } catch {
    return null;
  }
}

export function buildGuestShareUrl(receipt, hostProfile) {
  const token = encodeGuestPayload(receipt, hostProfile);
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('guest', token);
  return url.toString();
}
