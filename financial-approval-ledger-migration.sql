-- Prime Crest Banking: atomically credit approved loans and debit funded investments.
-- Run once in Supabase SQL Editor after the matching website deployment.
-- A rejected request never changes a balance. A pending-only row lock prevents duplicate processing.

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

  SELECT *
    INTO v_request
    FROM public.customer_financial_requests
   WHERE id = p_request_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The financial application could not be found.';
  END IF;

  IF v_request.status <> 'pending' THEN
    RETURN false;
  END IF;

  SELECT *
    INTO v_account
    FROM public.accounts
   WHERE id = v_request.account_id
     AND user_id = v_request.user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The customer account linked to this application could not be found.';
  END IF;

  IF v_account.status <> 'active' THEN
    RAISE EXCEPTION 'The customer account is not active. No funds were moved.';
  END IF;

  IF upper(v_account.currency::text) <> upper(v_request.currency) THEN
    RAISE EXCEPTION 'The application currency does not match the customer account currency.';
  END IF;

  IF p_status = 'approved' AND v_request.request_type = 'loan' THEN
    -- Existing secure funding routine credits balance and writes the matching ledger entry.
    PERFORM public.admin_fund_customer_account(
      v_request.user_id,
      v_request.amount,
      COALESCE(NULLIF(BTRIM(p_admin_note), ''), 'Loan approved and credited by administrator')
    );

  ELSIF p_status = 'approved' AND v_request.request_type = 'investment' THEN
    -- Investment funding is collected from the customer's available account balance.
    IF v_request.amount IS NULL OR v_request.amount <= 0 THEN
      RAISE EXCEPTION 'The investment amount is invalid.';
    END IF;

    UPDATE public.accounts
       SET balance = balance - v_request.amount
     WHERE id = v_request.account_id
       AND user_id = v_request.user_id
       AND balance >= v_request.amount;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Insufficient available balance. The investment was not approved and no funds were deducted.';
    END IF;

    INSERT INTO public.account_ledger_entries
      (user_id, account_id, entry_type, amount, description)
    VALUES
      (v_request.user_id, v_request.account_id, 'debit', v_request.amount,
       COALESCE(NULLIF(BTRIM(p_admin_note), ''), 'Investment approved and funded by administrator'));
  END IF;

  -- Balance, ledger and application status commit or roll back together.
  UPDATE public.customer_financial_requests
     SET status = p_status,
         admin_note = left(COALESCE(p_admin_note, ''), 1000),
         reviewed_at = now()
   WHERE id = p_request_id
     AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The application status was not updated. No funds were moved.';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_customer_financial_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_review_customer_financial_request(uuid, text, text) TO authenticated;
