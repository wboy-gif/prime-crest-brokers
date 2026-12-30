-- Prime Crest Banking: simplify withdrawals to one authorization code per request.
-- Safe migration: disables the 12-stage trigger but preserves the old stage table and its records.
-- Run this in Supabase SQL Editor before testing the updated website.

-- Stop creating twelve stage rows for every new withdrawal.
DROP TRIGGER IF EXISTS account_requests_create_withdrawal_stages ON public.account_requests;

-- Existing pending withdrawals that predate the single-code trigger must also require one code.
SELECT set_config('primecrest.allow_withdrawal_authorization_update', 'true', true);
UPDATE public.account_requests
SET authorization_status = 'required'
WHERE request_type = 'withdrawal'
  AND status = 'pending'
  AND authorization_status = 'not_required';

-- The single-code workflow uses NULL expiry for codes that do not expire.
ALTER TABLE public.withdrawal_authorization_codes
  ALTER COLUMN expires_at DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.admin_issue_withdrawal_authorization_code(
  p_request_id uuid,
  p_code text,
  p_expires_in_minutes integer DEFAULT NULL
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_expires_at timestamptz;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.role = 'admin'
      AND p.approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can issue withdrawal authorization codes.';
  END IF;

  IF p_code IS NULL OR upper(trim(p_code)) !~ '^[A-Z0-9]{6,12}$' THEN
    RAISE EXCEPTION 'Use a code containing 6 to 12 letters or numbers.';
  END IF;

  SELECT ar.user_id INTO v_user_id
  FROM public.account_requests ar
  WHERE ar.id = p_request_id
    AND ar.request_type = 'withdrawal'
    AND ar.status = 'pending'
  FOR UPDATE;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Pending withdrawal request not found.';
  END IF;

  v_expires_at := CASE
    WHEN p_expires_in_minutes IS NULL THEN NULL
    ELSE now() + make_interval(mins => greatest(1, least(p_expires_in_minutes, 1440)))
  END;

  INSERT INTO public.withdrawal_authorization_codes
    (request_id, user_id, code_hash, expires_at, verified_at, revoked_at, attempts, issued_by, created_at)
  VALUES
    (p_request_id, v_user_id, crypt(upper(trim(p_code)), gen_salt('bf')), v_expires_at, NULL, NULL, 0, auth.uid(), now())
  ON CONFLICT (request_id) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    code_hash = EXCLUDED.code_hash,
    expires_at = EXCLUDED.expires_at,
    verified_at = NULL,
    revoked_at = NULL,
    attempts = 0,
    issued_by = EXCLUDED.issued_by,
    created_at = now();

  PERFORM set_config('primecrest.allow_withdrawal_authorization_update', 'true', true);
  UPDATE public.account_requests
  SET authorization_status = 'required',
      authorization_issued_at = now(),
      authorization_expires_at = v_expires_at,
      authorization_verified_at = NULL
  WHERE id = p_request_id;

  RETURN v_expires_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_withdrawal_authorization_code(
  p_request_id uuid,
  p_code text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_request public.account_requests%ROWTYPE;
  v_code public.withdrawal_authorization_codes%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR p_code IS NULL THEN
    RETURN false;
  END IF;

  SELECT * INTO v_request
  FROM public.account_requests
  WHERE id = p_request_id
    AND user_id = auth.uid()
    AND request_type = 'withdrawal'
    AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND OR v_request.authorization_status <> 'required' THEN
    RETURN false;
  END IF;

  SELECT * INTO v_code
  FROM public.withdrawal_authorization_codes
  WHERE request_id = p_request_id
    AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND
     OR v_code.revoked_at IS NOT NULL
     OR v_code.verified_at IS NOT NULL
     OR (v_code.expires_at IS NOT NULL AND v_code.expires_at <= now())
     OR v_code.attempts >= 5 THEN
    RETURN false;
  END IF;

  IF v_code.code_hash <> crypt(upper(trim(p_code)), v_code.code_hash) THEN
    UPDATE public.withdrawal_authorization_codes
    SET attempts = least(attempts + 1, 5)
    WHERE request_id = p_request_id;
    RETURN false;
  END IF;

  UPDATE public.withdrawal_authorization_codes
  SET verified_at = now()
  WHERE request_id = p_request_id;

  PERFORM set_config('primecrest.allow_withdrawal_authorization_update', 'true', true);
  UPDATE public.account_requests
  SET authorization_status = 'verified',
      authorization_verified_at = now()
  WHERE id = p_request_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_issue_withdrawal_authorization_code(uuid,text,integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_withdrawal_authorization_code(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_issue_withdrawal_authorization_code(uuid,text,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_withdrawal_authorization_code(uuid,text) TO authenticated;
