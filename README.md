# Tabby

A personal/friends-focused **Liquid Glass** receipt & expense splitting PWA with **tactile thermal paper receipts**, **zero-account Guest QR claiming**, **real user accounts & cloud sync** (Google Sign-In + Email/Phone & Password), and **1-tap 5-app payment handoffs** (Zelle, Venmo, Apple Cash, Cash App, PayPal — no custom money transmission, no Plaid).

## Highlights

- **Accounts & Cloud Sync (Supabase + Offline Fallback)**:
  - **Continue with Google** (Google Sign-In only for social OAuth).
  - **Email + Password** OR **Phone Number + Password** sign-in and account creation.
  - Per-user data scoping + automatic bidirectional cloud sync across iPhone & desktop when Supabase is configured, with local account fallback if you haven't connected Supabase yet.
- **Zero-Account Guest QR Mode**: Open any receipt → tap **Invite Guest QR** → generates a real scannable QR code (`?guest=<base64url>`). Friends scan with iPhone Camera, open straight in Safari with zero login and no bottom dock, claim items, see proportional tax + tip, download a PNG thermal receipt card (`<canvas>`), email a copy (`mailto:`), and pay the host in 1 tap.
- **Tappable Hero Balance Breakdowns**: Tap **Owed to you** or **You owe** on Balances to inspect every open bill by friend, trip/group badge, and date, with 1-tap **Nudge**, **Pay**, **✓ Received**, and **History**.
- **5-App Payment Handoff + Auto-Return Detection**:
  - **Zelle** (scannable Zelle QR with uploaded bank QR photo support, 1-tap copy, and 10 bank launchers defaulting to **Amex** — no Plaid), plus **Venmo**, **Apple Cash (`sms:`)**, **Cash App**, and **PayPal**.
  - Real `document.visibilitychange` / `window.focus` listener pops *"Welcome back — Did your payment go through?"* when returning from your payment app.
- **Apple iOS 26 Liquid Glass + Tactile Paper Receipt**: Light Glass & OLED Dark Glass, Blue / Mint / Coral accent bubbles, SVG serrated zigzag thermal receipt edges, monospace tabular prices, and rubber `PAID ✓` stamps.

---

## Connect Real Auth & Cloud Sync (Supabase — 3 Minutes)

1. Create a free project at [supabase.com](https://supabase.com/dashboard).
2. Open **SQL Editor** → paste and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Enable Auth Providers in Supabase (**Authentication → Providers**):
   - **Email**: enabled by default (optional: turn off *"Confirm email"* for instant signup testing).
   - **Phone**: toggle on if you want SMS/Phone + Password signups (configure Twilio/Vonage/MessageBird in Supabase).
   - **Google**: toggle on, paste your Google Cloud OAuth Client ID & Secret, and set **Site URL** + **Redirect URL** under **Authentication → URL Configuration** to your Vercel domain (e.g. `https://your-tabby.vercel.app`).
4. In **Vercel → Project Settings → Environment Variables**, add:
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase `anon` public key
   - `GEMINI_API_KEY` = *(optional)* your Google AI Studio `AQ.` key for receipt photo/link OCR
5. **Redeploy** on Vercel.

## Install on Your iPhone (PWA Home Screen)

1. Open your deployed Tabby URL in **Safari** on iPhone.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch Tabby from your Home Screen for standalone Liquid Glass mode.

## Local Development

```bash
cp .env.example .env.local
npm install
npm run dev
```
