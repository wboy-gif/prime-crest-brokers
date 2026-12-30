-- Prime Crest Banking: harden withdrawal authorization for pending requests
-- Run once after withdrawal-authorization-migration.sql.
-- This closes the legacy-request gap: all pending withdrawals require verified authorization.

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
     AND OLD.authorization_status IS DISTINCT FROM 'verified' THEN
    RAISE EXCEPTION 'A valid withdrawal authorization code must be verified before approval.';
  END IF;

  RETURN NEW;
END;
$$;

-- Securely mark all withdrawals that were already pending before the first migration.
DO $$
BEGIN
  PERFORM set_config('primecrest.allow_withdrawal_authorization_update', 'true', true);
  UPDATE public.account_requests
  SET authorization_status = 'required',
      authorization_issued_at = NULL,
      authorization_expires_at = NULL,
      authorization_verified_at = NULL
  WHERE request_type = 'withdrawal'
    AND status = 'pending'
    AND authorization_status IS DISTINCT FROM 'verified';
END;
$$;
