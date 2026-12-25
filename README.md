# Prime Crest Brokers

Vite + React starter project for Vercel, with Supabase Auth and a separate administrator login entry.

## Required Vercel environment variables
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (Supabase publishable/anon key only; never use a service-role/secret key in frontend code)

## Build
`npm install` then `npm run build`.

The existing Supabase schema must be installed. Admin access requires a profile whose `role` is `admin` and `approval_status` is `approved`.

This starter provides customer registration/login, a separate administrator login screen, admin profile checks, pending application approval/rejection, and a customer profile list. It does not enable deposits, payment processing, custody, or live trading. Review all database Row Level Security policies before production use.
