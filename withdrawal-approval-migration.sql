-- Prime Crest Brokers: secure withdrawal approval and ledger debit.
-- Run this once in Supabase SQL Editor after the matching website deployment.
-- This updates the internal account balance only; it does not send an external bank payout.

CREATE OR REPLACE FUNCTION public.admin_process_account_request(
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
  v_request public.account_requests%ROWTYPE;
  v_updated boolean;
  v_balance numeric;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.profiles
     WHERE user_id = auth.uid()
       AND role = 'admin'
       AND approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can review customer requests.';
  END IF;

  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'A valid approval decision is required.';
  END IF;

  SELECT *
    INTO v_request
    FROM public.account_requests
   WHERE id = p_request_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The customer request could not be found.';
  END IF;

  -- Prevent duplicate processing if two administrators click at the same time.
  IF v_request.status <> 'pending' THEN
    RETURN false;
  END IF;

  IF p_status = 'approved' AND v_request.request_type = 'deposit' THEN
    PERFORM public.admin_fund_customer_account(
      v_request.user_id,
      v_request.amount,
      COALESCE(NULLIF(BTRIM(p_admin_note), ''),
        'Investment funding request approved by administrator')
    );
  ELSIF p_status = 'approved' AND v_request.request_type = 'withdrawal' THEN
    IF v_request.amount IS NULL OR v_request.amount <= 0 THEN
      RAISE EXCEPTION 'The withdrawal amount is invalid.';
    END IF;

    -- Lock and debit only the account belonging to this request's customer.
    SELECT balance
      INTO v_balance
      FROM public.accounts
     WHERE id = v_request.account_id
       AND user_id = v_request.user_id
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'The customer account could not be found.';
    END IF;

    IF COALESCE(v_balance, 0) < v_request.amount THEN
      RAISE EXCEPTION 'The customer no longer has enough available balance for this withdrawal.';
    END IF;

    UPDATE public.accounts
       SET balance = balance - v_request.amount
     WHERE id = v_request.account_id
       AND user_id = v_request.user_id
       AND balance >= v_request.amount;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'The withdrawal could not be debited. No account balance was changed.';
    END IF;

    INSERT INTO public.account_ledger_entries
      (user_id, account_id, entry_type, amount, description)
    VALUES
      (v_request.user_id, v_request.account_id, 'debit', v_request.amount,
       COALESCE(NULLIF(BTRIM(p_admin_note), ''),
         'Withdrawal request approved by administrator'));
  END IF;

  -- The balance update, ledger entry and request status change commit together.
  v_updated := public.admin_review_account_request(
    p_request_id,
    p_status,
    p_admin_note
  );

  IF NOT COALESCE(v_updated, false) THEN
    RAISE EXCEPTION 'The request status was not updated. No balance change was committed.';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_process_account_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_process_account_request(uuid, text, text) TO authenticated;
