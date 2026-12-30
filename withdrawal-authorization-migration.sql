-- Prime Crest Banking: secure one-time withdrawal authorization codes.
-- Apply once in Supabase SQL Editor before enabling the matching application release.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.account_requests
  ADD COLUMN IF NOT EXISTS authorization_status text NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS authorization_issued_at timestamptz,
  ADD COLUMN IF NOT EXISTS authorization_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS authorization_verified_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'account_requests_authorization_status_check'
      AND conrelid = 'public.account_requests'::regclass
  ) THEN
    ALTER TABLE public.account_requests
      ADD CONSTRAINT account_requests_authorization_status_check
      CHECK (authorization_status IN ('not_required','required','verified'));
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.withdrawal_authorization_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE REFERENCES public.account_requests(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  revoked_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  issued_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.withdrawal_authorization_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.withdrawal_authorization_codes FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.prime_crest_guard_withdrawal_authorization()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.request_type = 'withdrawal' THEN
      NEW.authorization_status := 'required';
      NEW.authorization_issued_at := NULL;
      NEW.authorization_expires_at := NULL;
      NEW.authorization_verified_at := NULL;
    ELSE
      NEW.authorization_status := 'not_required';
      NEW.authorization_issued_at := NULL;
      NEW.authorization_expires_at := NULL;
      NEW.authorization_verified_at := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.authorization_status IS DISTINCT FROM OLD.authorization_status
     AND current_setting('primecrest.allow_withdrawal_authorization_update', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Withdrawal authorization status can only be changed by its secure verification function.';
  END IF;

  IF OLD.request_type = 'withdrawal'
     AND NEW.status = 'approved'
     AND OLD.authorization_status = 'required' THEN
    RAISE EXCEPTION 'A valid withdrawal authorization code must be verified before approval.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS account_requests_withdrawal_authorization_guard ON public.account_requests;
CREATE TRIGGER account_requests_withdrawal_authorization_guard
BEFORE INSERT OR UPDATE ON public.account_requests
FOR EACH ROW EXECUTE FUNCTION public.prime_crest_guard_withdrawal_authorization();

CREATE OR REPLACE FUNCTION public.admin_issue_withdrawal_authorization_code(
  p_request_id uuid,
  p_code text,
  p_expires_in_minutes integer DEFAULT 30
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

  v_expires_at := now() + make_interval(mins => greatest(1, least(coalesce(p_expires_in_minutes, 30), 1440)));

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

  UPDATE public.account_requests
  SET authorization_issued_at = now(),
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
     OR v_code.expires_at <= now()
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

CREATE OR REPLACE FUNCTION public.admin_revoke_withdrawal_authorization_code(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.role = 'admin'
      AND p.approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can revoke withdrawal authorization codes.';
  END IF;

  UPDATE public.withdrawal_authorization_codes
  SET revoked_at = now()
  WHERE request_id = p_request_id
    AND verified_at IS NULL
    AND revoked_at IS NULL;

  PERFORM set_config('primecrest.allow_withdrawal_authorization_update', 'true', true);
  UPDATE public.account_requests
  SET authorization_status = 'required',
      authorization_issued_at = NULL,
      authorization_expires_at = NULL,
      authorization_verified_at = NULL
  WHERE id = p_request_id
    AND request_type = 'withdrawal'
    AND status = 'pending';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_issue_withdrawal_authorization_code(uuid,text,integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_withdrawal_authorization_code(uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_revoke_withdrawal_authorization_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_issue_withdrawal_authorization_code(uuid,text,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_withdrawal_authorization_code(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_withdrawal_authorization_code(uuid) TO authenticated;
