-- Prime Crest Banking: separate loan approval from actual disbursement.
-- Safe to run once after the matching website deployment. Existing approved loans are
-- marked for manual review because older releases may already have credited them.

ALTER TABLE public.customer_financial_requests
  ADD COLUMN IF NOT EXISTS disbursement_status text NOT NULL DEFAULT 'not_applicable',
  ADD COLUMN IF NOT EXISTS disbursed_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'customer_financial_requests_disbursement_status_check'
      AND conrelid = 'public.customer_financial_requests'::regclass
  ) THEN
    ALTER TABLE public.customer_financial_requests
      ADD CONSTRAINT customer_financial_requests_disbursement_status_check
      CHECK (disbursement_status IN ('not_applicable','pending','disbursed','legacy_review_required'));
  END IF;
END;
$$;

-- Prevent historical approved loans from being credited a second time.
UPDATE public.customer_financial_requests
SET disbursement_status = 'legacy_review_required'
WHERE request_type = 'loan'
  AND status = 'approved'
  AND disbursement_status = 'not_applicable';

CREATE OR REPLACE FUNCTION public.admin_review_customer_financial_request(
  p_request_id uuid,
  p_status text,
  p_admin_note text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request public.customer_financial_requests%ROWTYPE;
  v_account public.accounts%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid()
      AND role = 'admin'
      AND approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can review financial applications.';
  END IF;

  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'A valid approval decision is required.';
  END IF;

  SELECT * INTO v_request
  FROM public.customer_financial_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The financial application could not be found.';
  END IF;

  IF v_request.status <> 'pending' THEN
    RETURN false;
  END IF;

  SELECT * INTO v_account
  FROM public.accounts
  WHERE id = v_request.account_id
    AND user_id = v_request.user_id
  FOR UPDATE;

  IF NOT FOUND OR v_account.status <> 'active' THEN
    RAISE EXCEPTION 'The customer account is missing or inactive.';
  END IF;

  IF upper(v_account.currency::text) <> upper(v_request.currency) THEN
    RAISE EXCEPTION 'The application currency does not match the customer account currency.';
  END IF;

  -- Loan approval records the decision only. Funds are credited only by the
  -- separate admin_disburse_customer_loan function after approval.
  IF p_status = 'approved' AND v_request.request_type = 'investment' THEN
    IF v_request.amount IS NULL OR v_request.amount <= 0 THEN
      RAISE EXCEPTION 'The investment amount is invalid.';
    END IF;

    UPDATE public.accounts
    SET balance = balance - v_request.amount
    WHERE id = v_request.account_id
      AND user_id = v_request.user_id
      AND balance >= v_request.amount;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Insufficient available balance. No funds were deducted.';
    END IF;

    INSERT INTO public.account_ledger_entries
      (user_id, account_id, entry_type, amount, description)
    VALUES
      (v_request.user_id, v_request.account_id, 'debit', v_request.amount,
       COALESCE(NULLIF(BTRIM(p_admin_note), ''), 'Investment approved and funded by administrator'));
  END IF;

  UPDATE public.customer_financial_requests
  SET status = p_status,
      admin_note = left(COALESCE(p_admin_note, ''), 1000),
      reviewed_at = now(),
      disbursement_status = CASE
        WHEN request_type = 'loan' AND p_status = 'approved' THEN 'pending'
        ELSE 'not_applicable'
      END
  WHERE id = p_request_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The application status was not updated. No funds were moved.';
  END IF;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_disburse_customer_loan(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request public.customer_financial_requests%ROWTYPE;
  v_account public.accounts%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid()
      AND role = 'admin'
      AND approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can disburse a loan.';
  END IF;

  SELECT * INTO v_request
  FROM public.customer_financial_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND OR v_request.request_type <> 'loan' OR v_request.status <> 'approved' THEN
    RAISE EXCEPTION 'Only an approved loan application can be disbursed.';
  END IF;

  IF v_request.disbursement_status <> 'pending' THEN
    RAISE EXCEPTION 'This loan is not awaiting disbursement. Check its current status before retrying.';
  END IF;

  SELECT * INTO v_account
  FROM public.accounts
  WHERE id = v_request.account_id
    AND user_id = v_request.user_id
  FOR UPDATE;

  IF NOT FOUND OR v_account.status <> 'active' THEN
    RAISE EXCEPTION 'The customer account is missing or inactive. No loan was credited.';
  END IF;

  IF upper(v_account.currency::text) <> upper(v_request.currency) THEN
    RAISE EXCEPTION 'The loan currency does not match the customer account currency.';
  END IF;

  PERFORM public.admin_fund_customer_account(
    v_request.user_id,
    v_request.amount,
    'Approved loan disbursed by administrator · application ' || v_request.id::text
  );

  UPDATE public.customer_financial_requests
  SET disbursement_status = 'disbursed',
      disbursed_at = now()
  WHERE id = p_request_id
    AND disbursement_status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan disbursement status could not be saved. No partial operation was committed.';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_customer_financial_request(uuid,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_disburse_customer_loan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_customer_financial_request(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_disburse_customer_loan(uuid) TO authenticated;
