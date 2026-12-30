-- Prime Crest Banking: real customer savings accounts with an auditable savings ledger.
-- Existing customer_savings_goals remain unchanged as progress trackers.

CREATE TABLE IF NOT EXISTS public.customer_savings_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  linked_account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  account_name text NOT NULL CHECK (length(btrim(account_name)) BETWEEN 2 AND 80),
  currency text NOT NULL,
  balance numeric(18,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_savings_accounts_user_idx
  ON public.customer_savings_accounts(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_savings_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  savings_account_id uuid NOT NULL REFERENCES public.customer_savings_accounts(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  entry_type text NOT NULL CHECK (entry_type IN ('deposit','withdrawal','interest')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  balance_after numeric(18,2) NOT NULL CHECK (balance_after >= 0),
  description text NOT NULL,
  reference text NOT NULL UNIQUE DEFAULT ('SAV-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16))),
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_savings_ledger_account_idx
  ON public.customer_savings_ledger(savings_account_id, created_at DESC);

ALTER TABLE public.customer_savings_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_savings_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers and admins read savings accounts" ON public.customer_savings_accounts;
CREATE POLICY "Customers and admins read savings accounts"
  ON public.customer_savings_accounts FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin' AND p.approval_status = 'approved')
  );

DROP POLICY IF EXISTS "Customers and admins read savings ledger" ON public.customer_savings_ledger;
CREATE POLICY "Customers and admins read savings ledger"
  ON public.customer_savings_ledger FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin' AND p.approval_status = 'approved')
  );

REVOKE ALL ON public.customer_savings_accounts FROM anon, authenticated;
REVOKE ALL ON public.customer_savings_ledger FROM anon, authenticated;
GRANT SELECT ON public.customer_savings_accounts TO authenticated;
GRANT SELECT ON public.customer_savings_ledger TO authenticated;

CREATE OR REPLACE FUNCTION public.customer_open_savings_account(p_account_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_account public.accounts%ROWTYPE;
  v_savings_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first.'; END IF;
  IF length(btrim(COALESCE(p_account_name,''))) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Enter a savings account name between 2 and 80 characters.';
  END IF;

  SELECT * INTO v_account
  FROM public.accounts
  WHERE user_id = auth.uid() AND status = 'active'
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'An active primary account is required.'; END IF;

  INSERT INTO public.customer_savings_accounts(user_id, linked_account_id, account_name, currency)
  VALUES (auth.uid(), v_account.id, btrim(p_account_name), upper(v_account.currency::text))
  RETURNING id INTO v_savings_id;

  RETURN v_savings_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.customer_move_savings_funds(
  p_savings_account_id uuid,
  p_direction text,
  p_amount numeric
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_savings public.customer_savings_accounts%ROWTYPE;
  v_primary public.accounts%ROWTYPE;
  v_new_balance numeric(18,2);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first.'; END IF;
  IF p_direction NOT IN ('deposit','withdrawal') OR p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000000 THEN
    RAISE EXCEPTION 'Enter a valid savings transfer amount and direction.';
  END IF;

  SELECT * INTO v_savings
  FROM public.customer_savings_accounts
  WHERE id = p_savings_account_id AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND OR v_savings.status <> 'active' THEN
    RAISE EXCEPTION 'The savings account is unavailable or closed.';
  END IF;

  SELECT * INTO v_primary
  FROM public.accounts
  WHERE id = v_savings.linked_account_id AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND OR v_primary.status <> 'active' THEN
    RAISE EXCEPTION 'The linked primary account is unavailable.';
  END IF;

  IF p_direction = 'deposit' THEN
    UPDATE public.accounts
    SET balance = balance - p_amount
    WHERE id = v_primary.id AND balance >= p_amount;
    IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient primary account balance.'; END IF;
    v_new_balance := v_savings.balance + p_amount;
  ELSE
    IF v_savings.balance < p_amount THEN RAISE EXCEPTION 'Insufficient savings balance.'; END IF;
    UPDATE public.accounts SET balance = balance + p_amount WHERE id = v_primary.id;
    v_new_balance := v_savings.balance - p_amount;
  END IF;

  UPDATE public.customer_savings_accounts
  SET balance = v_new_balance, updated_at = now()
  WHERE id = v_savings.id;

  INSERT INTO public.customer_savings_ledger
    (savings_account_id,user_id,entry_type,amount,balance_after,description,created_by)
  VALUES
    (v_savings.id,auth.uid(),p_direction,p_amount,v_new_balance,
     CASE WHEN p_direction = 'deposit' THEN 'Transfer from primary account to savings'
          ELSE 'Transfer from savings to primary account' END,auth.uid());

  INSERT INTO public.account_ledger_entries(user_id,account_id,entry_type,amount,description)
  VALUES
    (auth.uid(),v_primary.id,
     CASE WHEN p_direction = 'deposit' THEN 'debit' ELSE 'credit' END,
     p_amount,
     CASE WHEN p_direction = 'deposit' THEN 'Transfer to savings account'
          ELSE 'Transfer from savings account' END);

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_credit_savings_interest(
  p_savings_account_id uuid,
  p_amount numeric,
  p_description text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_savings public.customer_savings_accounts%ROWTYPE;
  v_new_balance numeric(18,2);
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid() AND role = 'admin' AND approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can credit savings interest.';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000000 THEN
    RAISE EXCEPTION 'Enter a valid interest amount greater than zero.';
  END IF;

  SELECT * INTO v_savings
  FROM public.customer_savings_accounts
  WHERE id = p_savings_account_id
  FOR UPDATE;

  IF NOT FOUND OR v_savings.status <> 'active' THEN
    RAISE EXCEPTION 'The savings account is unavailable or closed.';
  END IF;

  v_new_balance := v_savings.balance + p_amount;

  UPDATE public.customer_savings_accounts
  SET balance = v_new_balance, updated_at = now()
  WHERE id = v_savings.id;

  INSERT INTO public.customer_savings_ledger
    (savings_account_id,user_id,entry_type,amount,balance_after,description,created_by)
  VALUES
    (v_savings.id,v_savings.user_id,'interest',p_amount,v_new_balance,
     COALESCE(NULLIF(left(btrim(p_description),300),''),'Savings interest credited by administrator'),auth.uid());

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.customer_open_savings_account(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_move_savings_funds(uuid,text,numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_credit_savings_interest(uuid,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_open_savings_account(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_move_savings_funds(uuid,text,numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_credit_savings_interest(uuid,numeric,text) TO authenticated;
