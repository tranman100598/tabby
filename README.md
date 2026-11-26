# Tabby

A personal/friends-focused **Liquid Glass** receipt & expense splitting PWA with **tactile thermal paper receipts**, **zero-account Guest QR claiming**, and **1-tap 5-app payment handoffs** (Zelle, Venmo, Apple Cash, Cash App, PayPal — no custom money transmission, no Plaid).

## Highlights

- **Apple iOS 26 Liquid Glass + Tactile Paper Receipt**: Light Glass (`#EEF1F6`) & OLED Dark Glass (`#000000` / `#1C1C1E`), Blue / Mint / Coral accent bubbles, SVG serrated zigzag thermal receipt edges, monospace tabular prices, and rubber `PAID ✓` stamps.
- **Zero-Account Guest QR Mode**: Open any receipt → tap **Invite Guest QR** → generates a real scannable QR code (`?guest=<base64url>`). Friends scan with iPhone Camera, open straight in Safari with zero login, claim their items, see proportional tax + tip, download a PNG thermal receipt card (`<canvas>`), email a copy (`mailto:`), and pay the host in 1 tap.
- **5-App Payment Handoff + Auto-Return Detection**:
  - **Zelle**: Scannable Zelle QR (supports uploading your bank's Zelle QR photo in Settings), 1-tap copy handle, and bank launcher (Amex default, Chase, Bank of America, Wells Fargo, Capital One, Citi, US Bank, PNC, Ally, Other Bank).
  - **Venmo, Cash App, PayPal, Apple Cash (`sms:`)**: Pre-filled 1-tap deep links.
  - **Auto-Return Sheet**: Uses `document.visibilitychange` / `window.focus` to pop *"Welcome back — Did your payment go through?"* when returning from your payment app.
- **E-Receipt Inbox**: Personal checkout email (`alex@r.tabby.app`, editable in Settings) + shared forward email (`receipts@tabby.app`), waiting e-receipts with **Split This →** / **Solo**, plus a Test E-Receipt button.
- **Offline-Ready PWA**: `manifest.webmanifest`, `icon.svg`, offline `sw.js`, iOS safe-area insets, and full `localStorage` persistence.

---

## Deploy to Vercel (Recommended — 2 Minutes on Phone or Desktop)

1. Go to [vercel.com/new](https://vercel.com/new) and import `tranman100598/tabby`.
2. Vercel auto-detects Vite (`npm run build` → `dist/`) and automatically deploys `api/parse-receipt.js` as a serverless function.
3. *(Optional)* To enable AI photo & receipt-link OCR in **Scan / Manual** and **Receipt Link**, add one Environment Variable in Vercel:
   - `GEMINI_API_KEY` = your Google AI Studio Gemini API key.
   - Without it, Tabby gracefully falls back to the instant editable itemized receipt builder.
4. Click **Deploy** and open your `.vercel.app` URL on your iPhone in Safari.

## Deploy to Render (Static Site)

1. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Static Site**.
2. Connect `tranman100598/tabby` on branch `main`.
3. Set:
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
4. Click **Create Static Site**.

## Install on Your iPhone (PWA Home Screen)

1. Open your deployed Tabby URL in **Safari** on iPhone.
2. Tap the **Share** icon → **Add to Home Screen** → **Add**.
3. Launch Tabby from your Home Screen for full-screen standalone Liquid Glass mode with Dynamic Island & Home Indicator safe-area support.

---

## Optional Backend Templates Included

- `api/parse-receipt.js` — Vercel serverless function using Gemini Flash Vision (`GEMINI_API_KEY`).
- `backend/cloudflare-email-worker.js` — Free Cloudflare Email Worker for `*@r.tabby.app` and `receipts@tabby.app` with promo/newsletter filtering.
- `supabase/schema.sql` — Optional PostgreSQL schema with RLS policies for future multi-device sync.

## Local Development

```bash
npm install
npm run dev
```
