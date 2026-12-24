# Prime Crest Brokers

Vite + React starter project for Vercel, with Supabase Auth and customer/admin dashboard wiring.

## Included
- Responsive public homepage
- Customer registration and login using Supabase Auth
- Profile creation relies on the database trigger in the existing schema
- Customer approval status and approved customer account/transaction view
- Admin pending-application approval/rejection interface
- Vercel SPA rewrite configuration

## Required Vercel environment variables
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (use the Supabase publishable/anon key only)

Never put a Supabase service-role key in frontend environment variables.

## Build
`npm install`
`npm run build`

The existing Supabase schema must be installed. To activate an administrator, create that user through Supabase Auth, then promote that exact user's profile to `role='admin'` and `approval_status='approved'` using the project owner's SQL editor. Do not expose admin role selection in public registration.

This starter is not a licensed brokerage, payment processor, wallet, custody or trading engine. Deposit/payment workflows and live trading are not enabled.
