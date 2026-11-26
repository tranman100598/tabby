/**
 * Vercel Serverless Function: /api/parse-receipt
 * Parses a receipt photo/screenshot OR texted receipt URL using Gemini Flash Vision
 * when GEMINI_API_KEY is configured in your Vercel project environment variables.
 *
 * Uses native fetch() — zero extra server dependencies required.
 */

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const RECEIPT_PROMPT = `Extract itemized receipt details and return ONLY valid JSON with this exact schema:
{
  "merchant": "Store or Restaurant Name",
  "date": "YYYY-MM-DD",
  "items": [
    { "name": "Item name", "price": 12.50 }
  ],
  "tax": 0.00,
  "tipPct": 18
}
Rules:
- Exclude subtotal, tax, tip, and grand total lines from "items".
- Prices and tax must be plain numbers (no $ signs).
- If tip percentage is not visible, default tipPct to 18.
- Return ONLY raw JSON without markdown fences.`;

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Using client-side editable fallback.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { image, mimeType, url } = body;
    const parts = [{ text: RECEIPT_PROMPT }];

    if (image) {
      const cleanedBase64 = String(image).replace(/^data:[^;]+;base64,/, '');
      parts.push({
        inline_data: {
          mime_type: mimeType || 'image/jpeg',
          data: cleanedBase64,
        },
      });
    } else if (url) {
      const safeUrl = new URL(url);
      if (!['http:', 'https:'].includes(safeUrl.protocol)) {
        return res.status(400).json({ error: 'Invalid receipt URL protocol' });
      }
      const pageRes = await fetch(safeUrl.toString(), {
        headers: { 'User-Agent': 'TabbyReceiptBot/1.0' },
      });
      const htmlText = (await pageRes.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 14000);
      parts.push({
        text: `Receipt URL: ${safeUrl.toString()}\nExtracted page text:\n${htmlText}`,
      });
    } else {
      return res.status(400).json({ error: 'Provide either "image" (base64) or "url".' });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      GEMINI_MODEL
    )}:generateContent`;

    const geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return res.status(502).json({ error: 'Gemini API request failed', details: errText.slice(0, 400) });
    }

    const data = await geminiRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const parsed = JSON.parse(cleanedJson);

    return res.status(200).json({
      merchant: String(parsed.merchant || 'Scanned Receipt').trim(),
      date: parsed.date || new Date().toISOString().slice(0, 10),
      tax: Number(parsed.tax) || 0,
      tipPct: Number(parsed.tipPct ?? 18),
      items: Array.isArray(parsed.items)
        ? parsed.items
            .map((it) => ({
              name: String(it.name || '').trim(),
              price: Math.round((Number(it.price) || 0) * 100) / 100,
            }))
            .filter((it) => it.name && it.price > 0)
        : [],
    });
  } catch (err) {
    return res.status(500).json({
      error: 'Failed to parse receipt',
      message: err?.message || 'Unknown error',
    });
  }
}
