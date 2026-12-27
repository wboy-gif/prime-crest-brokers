-- Prime Crest Brokers: atomically fund approved investment requests.
-- Run once in the Supabase SQL Editor after deploying the matching API update.
-- Withdrawal approvals intentionally do not claim that an external payout has been sent.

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
BEGIN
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

  -- A locked request and pending-only rule prevent repeat approvals and duplicate credits.
  IF v_request.status <> 'pending' THEN
    RETURN false;
  END IF;

  -- Deposit requests are investment-funding requests. Credit the account through
  -- the existing admin-only atomic ledger function before marking the request approved.
  -- Both operations run in this same database transaction.
  IF p_status = 'approved' AND v_request.request_type = 'deposit' THEN
    PERFORM public.admin_fund_customer_account(
      v_request.user_id,
      v_request.amount,
      COALESCE(
        NULLIF(BTRIM(p_admin_note), ''),
        'Investment funding request approved by administrator'
      )
    );
  END IF;

  -- Existing secure review function validates the administrator and records review metadata.
  v_updated := public.admin_review_account_request(
    p_request_id,
    p_status,
    p_admin_note
  );

  IF NOT COALESCE(v_updated, false) THEN
    RAISE EXCEPTION 'The request status was not updated. No funding was committed.';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_process_account_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_process_account_request(uuid, text, text) TO authenticated;
