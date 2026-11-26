/**
 * Cloudflare Email Worker (Free Tier) for Tabby E-Receipt Inbox
 *
 * Routes:
 *   - *@r.tabby.app        -> personal checkout email (e.g. alex@r.tabby.app)
 *   - receipts@tabby.app   -> shared forward email
 *
 * Features:
 *   - Promo & newsletter auto-filtering (List-Unsubscribe, bulk headers, promo keywords)
 *   - Extracts merchant, line items, and totals (optionally calls Gemini Flash)
 *   - Inserts clean waiting e-receipts into Supabase `e_receipt_inbox` table
 *
 * Required Cloudflare Worker Secrets / Vars:
 *   - SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY
 *   - GEMINI_API_KEY (optional, for rich itemized extraction)
 */

const PROMO_SUBJECT_REGEX =
  /\b(unsubscribe|sale|promo|discount|% off|coupon|newsletter|deal of the day|flash sale|rewards update|survey|rate your visit|limited time)\b/i;

const RECEIPT_SIGNAL_REGEX =
  /\b(receipt|order #|order confirmation|total|subtotal|tax|paid with|square|toast|clover|thank you for your purchase|amount charged)\b/i;

export default {
  async email(message, env, ctx) {
    const to = (message.to || '').toLowerCase();
    const from = (message.from || '').toLowerCase();
    const subject = message.headers.get('subject') || '';
    const listUnsub = message.headers.get('list-unsubscribe') || '';
    const precedence = (message.headers.get('precedence') || '').toLowerCase();

    const rawText = await new Response(message.raw).text();
    const bodySnippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 12000);

    // 1. Filter out marketing / promotional emails
    const hasReceiptSignal = RECEIPT_SIGNAL_REGEX.test(`${subject} ${bodySnippet}`);
    const looksPromotional =
      Boolean(listUnsub) ||
      precedence === 'bulk' ||
      precedence === 'list' ||
      PROMO_SUBJECT_REGEX.test(subject);

    if (looksPromotional && !hasReceiptSignal) {
      // Quietly drop promotional spam while accepting genuine checkout receipts
      return;
    }

    // 2. Parse receipt payload (basic heuristic + optional Gemini Flash)
    const parsed = await parseEmailReceipt({ subject, from, bodySnippet }, env);

    // 3. Persist to Supabase e_receipt_inbox if configured
    if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
      ctx.waitUntil(
        fetch(`${env.SUPABASE_URL}/rest/v1/e_receipt_inbox`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: env.SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            recipient_email: to,
            sender_email: from,
            merchant: parsed.merchant,
            provider: detectProvider(from, bodySnippet),
            items: parsed.items,
            tax: parsed.tax,
            tip_pct: parsed.tipPct,
            status: 'waiting',
          }),
        })
      );
    }
  },
};

function detectProvider(from, text) {
  const hay = `${from} ${text}`.toLowerCase();
  if (hay.includes('squareup') || hay.includes('square')) return 'Square';
  if (hay.includes('toasttab') || hay.includes('toast')) return 'Toast';
  if (hay.includes('clover')) return 'Clover';
  if (hay.includes('stripe')) return 'Stripe';
  return 'E-Receipt';
}

async function parseEmailReceipt({ subject, from, bodySnippet }, env) {
  if (env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': String(env.GEMINI_API_KEY).trim(),
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Extract receipt JSON { "merchant": string, "items": [{"name": string, "price": number}], "tax": number, "tipPct": number } from:\nSubject: ${subject}\nFrom: ${from}\nBody: ${bodySnippet}`,
                  },
                ],
              },
            ],
            generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const json = JSON.parse(text.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim());
        if (json?.merchant) {
          return {
            merchant: json.merchant,
            items: Array.isArray(json.items) ? json.items : [],
            tax: Number(json.tax) || 0,
            tipPct: Number(json.tipPct ?? 18),
          };
        }
      }
    } catch {
      // Fallback to lightweight regex extraction below
    }
  }

  const totalMatch = bodySnippet.match(/total[^0-9$]{0,12}\$?([0-9]+\.[0-9]{2})/i);
  const amount = totalMatch ? parseFloat(totalMatch[1]) : 0;
  const merchant =
    subject.replace(/^(your\s+)?receipt\s+(from|at)\s+/i, '').trim() ||
    from.split('@')[0] ||
    'E-Receipt';

  return {
    merchant,
    items: amount > 0 ? [{ name: 'Receipt Total', price: amount }] : [],
    tax: 0,
    tipPct: 0,
  };
}
