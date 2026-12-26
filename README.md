# Prime Crest Brokers

Vite + React website for Vercel, with Supabase Auth and customer/admin dashboards.

## What this update adds

- Customer registration fields for country and preferred account currency.
- Customer accounts use a 12-digit numeric account number after the migration is run.
- A premium navy-and-gold market presentation, professional people imagery and illustrative trading-line visuals.
- Forgot-password and password-reset screens.

The chart visuals are illustrative only. They are not live prices, investment performance, trade recommendations or an execution service. This starter is not a licensed brokerage, payment processor, wallet, custody or trading engine. Deposit/payment workflows and live trading are not enabled.

## Important: database migration first

Before deploying this website update, open the Supabase SQL Editor and run `international-customer-migration.sql` once. It adds country/currency profile fields, expands supported account currencies and changes existing account numbers to unique 12-digit numbers. It preserves existing account balances and transaction history. Do not rerun the original initial schema file.

The migration defaults existing profiles to Nigeria / NGN because that is the legacy setup. New customers can choose a country and preferred currency during registration. Account balances remain in the account's selected currency; this update does not convert balances or invent exchange rates.

## Vercel environment variables

Set these for the Production environment:
- `VITE_SUPABASE_URL` — the Supabase project URL.
- `VITE_SUPABASE_ANON_KEY` — the Supabase publishable/anon key. This is used by the browser.
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` — the server-side Supabase secret/service-role key used only by the approval function. The code accepts either name. Do not add a `VITE_` prefix and never expose this value in frontend code or public repositories.

Redeploy after adding or changing environment variables. The approval API accepts `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`; if you already configured `SUPABASE_SECRET_KEY` in Vercel, you do not need to rename it. Never paste a secret key into chat.

## Customer approval

An approved administrator uses the private server-side `/api/admin-approve-customer` endpoint to confirm the customer's Supabase Auth email and set the profile approval status to `approved`. The endpoint validates the administrator's signed-in session and approved admin profile before using the service-role key. Rejection remains a normal profile status update.

Keep Supabase email confirmation enabled. The administrator approval action confirms the customer's email only after the administrator has reviewed the application.

## Build

Run `npm install` then `npm run build`.

## Forgot password

The customer login screen includes a **Forgot your password?** link. Customers enter their registered email address and receive a Supabase password-recovery email. The recovery link returns to the website, where the customer can choose a new password. In Supabase Authentication → URL Configuration, keep the production site URL set to the live website and allow that website URL as a redirect URL. The reset flow uses the current website origin as its redirect target.
