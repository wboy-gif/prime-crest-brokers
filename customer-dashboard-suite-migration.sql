-- Prime Crest Banking: customer dashboard feature suite.
-- Run this migration once in Supabase SQL Editor before using Savings Goals
-- and Loan / Investment applications. It does not alter balances or ledger entries.

CREATE TABLE IF NOT EXISTS public.customer_savings_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  target_amount numeric(20,2) NOT NULL CHECK (target_amount > 0),
  saved_amount numeric(20,2) NOT NULL DEFAULT 0 CHECK (saved_amount >= 0 AND saved_amount <= target_amount),
  target_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_savings_goals_user_created_idx
  ON public.customer_savings_goals(user_id, created_at DESC);
ALTER TABLE public.customer_savings_goals ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_savings_goals TO authenticated;
DROP POLICY IF EXISTS "Customers manage their own savings goals" ON public.customer_savings_goals;
CREATE POLICY "Customers manage their own savings goals" ON public.customer_savings_goals
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.customer_financial_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  request_type text NOT NULL CHECK (request_type IN ('loan','investment')),
  amount numeric(20,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (char_length(currency) BETWEEN 3 AND 8),
  purpose text CHECK (purpose IS NULL OR char_length(purpose) <= 1000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS customer_financial_requests_user_created_idx
  ON public.customer_financial_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_financial_requests_status_created_idx
  ON public.customer_financial_requests(status, created_at DESC);
ALTER TABLE public.customer_financial_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.customer_financial_requests TO authenticated;

DROP POLICY IF EXISTS "Customers and admins read financial applications" ON public.customer_financial_requests;
CREATE POLICY "Customers and admins read financial applications" ON public.customer_financial_requests
  FOR SELECT TO authenticated USING (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid() AND p.role = 'admin' AND p.approval_status = 'approved'
    )
  );
DROP POLICY IF EXISTS "Customers submit their own financial applications" ON public.customer_financial_requests;
CREATE POLICY "Customers submit their own financial applications" ON public.customer_financial_requests
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.accounts a
      WHERE a.id = account_id AND a.user_id = auth.uid() AND a.status = 'active'
    )
  );
DROP POLICY IF EXISTS "Approved admins review financial applications" ON public.customer_financial_requests;
CREATE POLICY "Approved admins review financial applications" ON public.customer_financial_requests
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.role = 'admin' AND p.approval_status = 'approved'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.role = 'admin' AND p.approval_status = 'approved'
  ));

-- Important: approving an application records only the admin's review decision.
-- It does not disburse loans, create investments, deduct deposits, or guarantee returns.
