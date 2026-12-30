-- Prime Crest Banking: sequential, administrator-controlled withdrawal verification.
-- Apply this migration in Supabase SQL Editor before using the new withdrawal flow.
-- Each withdrawal receives 12 ordered stages. A customer sees only the current stage.
-- Each stage requires an admin-issued single-use code, customer verification, then admin approval.
-- Codes have no time expiry; they are hashed, revocable, and limited to five attempts.

ALTER TABLE public.account_requests
  ADD COLUMN IF NOT EXISTS beneficiary_name text,
  ADD COLUMN IF NOT EXISTS beneficiary_bank text,
  ADD COLUMN IF NOT EXISTS beneficiary_account_number text,
  ADD COLUMN IF NOT EXISTS beneficiary_country text,
  ADD COLUMN IF NOT EXISTS withdrawal_method text,
  ADD COLUMN IF NOT EXISTS bank_swift_bic text,
  ADD COLUMN IF NOT EXISTS beneficiary_iban text;

CREATE TABLE IF NOT EXISTS public.withdrawal_verification_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.account_requests(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stage_number integer NOT NULL CHECK (stage_number BETWEEN 1 AND 12),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','code_issued','verified','approved','rejected')),
  code_hash text,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  issued_by uuid REFERENCES auth.users(id),
  issued_at timestamptz,
  verified_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, stage_number)
);

CREATE INDEX IF NOT EXISTS withdrawal_verification_stages_request_idx
  ON public.withdrawal_verification_stages(request_id, stage_number);

ALTER TABLE public.withdrawal_verification_stages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Customers and admins can read withdrawal stages" ON public.withdrawal_verification_stages;
CREATE POLICY "Customers and admins can read withdrawal stages"
ON public.withdrawal_verification_stages FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.role = 'admin'
      AND p.approval_status = 'approved'
  )
);
REVOKE INSERT, UPDATE, DELETE ON public.withdrawal_verification_stages FROM anon, authenticated;
REVOKE SELECT ON public.withdrawal_verification_stages FROM authenticated;
GRANT SELECT (id,request_id,user_id,stage_number,status,attempts,issued_by,issued_at,verified_at,reviewed_by,reviewed_at,admin_note,created_at)
ON public.withdrawal_verification_stages TO authenticated;

CREATE OR REPLACE FUNCTION public.prime_crest_create_withdrawal_stages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.request_type = 'withdrawal' THEN
    INSERT INTO public.withdrawal_verification_stages(request_id,user_id,stage_number)
    SELECT NEW.id, NEW.user_id, n FROM generate_series(1,12) AS n
    ON CONFLICT (request_id,stage_number) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS account_requests_create_withdrawal_stages ON public.account_requests;
CREATE TRIGGER account_requests_create_withdrawal_stages
AFTER INSERT ON public.account_requests
FOR EACH ROW EXECUTE FUNCTION public.prime_crest_create_withdrawal_stages();

-- Backfill stages for existing pending withdrawals without altering their request history.
INSERT INTO public.withdrawal_verification_stages(request_id,user_id,stage_number)
SELECT ar.id, ar.user_id, n
FROM public.account_requests ar
CROSS JOIN generate_series(1,12) AS n
WHERE ar.request_type = 'withdrawal'
  AND ar.status = 'pending'
ON CONFLICT (request_id,stage_number) DO NOTHING;

CREATE OR REPLACE FUNCTION public.admin_issue_withdrawal_stage_code(
  p_request_id uuid,
  p_stage_number integer,
  p_code text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_stage_status text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.role = 'admin'
      AND p.approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can issue stage codes.';
  END IF;
  IF p_stage_number NOT BETWEEN 1 AND 12 OR p_code IS NULL
     OR upper(trim(p_code)) !~ '^[A-Z0-9]{6,12}$' THEN
    RAISE EXCEPTION 'Enter a stage number from 1 to 12 and a 6–12 character code.';
  END IF;

  SELECT ar.user_id INTO v_user_id
  FROM public.account_requests ar
  WHERE ar.id = p_request_id
    AND ar.request_type = 'withdrawal'
    AND ar.status = 'pending'
  FOR UPDATE;
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Pending withdrawal not found.'; END IF;

  IF p_stage_number > 1 AND EXISTS (
    SELECT 1 FROM public.withdrawal_verification_stages
    WHERE request_id = p_request_id
      AND stage_number < p_stage_number
      AND status <> 'approved'
  ) THEN
    RAISE EXCEPTION 'The previous stage must be approved before issuing this stage code.';
  END IF;

  SELECT status INTO v_stage_status
  FROM public.withdrawal_verification_stages
  WHERE request_id = p_request_id AND stage_number = p_stage_number
  FOR UPDATE;
  IF NOT FOUND OR v_stage_status = 'approved' THEN
    RAISE EXCEPTION 'This stage is unavailable or already approved.';
  END IF;

  UPDATE public.withdrawal_verification_stages
  SET status = 'code_issued',
      code_hash = crypt(upper(trim(p_code)), gen_salt('bf')),
      attempts = 0,
      issued_by = auth.uid(),
      issued_at = now(),
      verified_at = NULL,
      reviewed_by = NULL,
      reviewed_at = NULL,
      admin_note = NULL
  WHERE request_id = p_request_id AND stage_number = p_stage_number;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_my_withdrawal_stage_code(
  p_request_id uuid,
  p_stage_number integer,
  p_code text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_stage public.withdrawal_verification_stages%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR p_code IS NULL OR p_stage_number NOT BETWEEN 1 AND 12 THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.account_requests ar
    WHERE ar.id = p_request_id AND ar.user_id = auth.uid()
      AND ar.request_type = 'withdrawal' AND ar.status = 'pending'
  ) THEN RETURN false; END IF;

  IF p_stage_number > 1 AND EXISTS (
    SELECT 1 FROM public.withdrawal_verification_stages
    WHERE request_id = p_request_id AND stage_number < p_stage_number
      AND status <> 'approved'
  ) THEN RETURN false; END IF;

  SELECT * INTO v_stage
  FROM public.withdrawal_verification_stages
  WHERE request_id = p_request_id
    AND user_id = auth.uid()
    AND stage_number = p_stage_number
  FOR UPDATE;

  IF NOT FOUND OR v_stage.status <> 'code_issued'
     OR v_stage.attempts >= 5 OR v_stage.code_hash IS NULL THEN
    RETURN false;
  END IF;

  IF v_stage.code_hash <> crypt(upper(trim(p_code)), v_stage.code_hash) THEN
    UPDATE public.withdrawal_verification_stages
    SET attempts = least(attempts + 1, 5)
    WHERE id = v_stage.id;
    RETURN false;
  END IF;

  UPDATE public.withdrawal_verification_stages
  SET status = 'verified', verified_at = now(), code_hash = NULL
  WHERE id = v_stage.id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_review_withdrawal_stage(
  p_request_id uuid,
  p_stage_number integer,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.role = 'admin'
      AND p.approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can review stages.';
  END IF;
  IF p_decision NOT IN ('approved','rejected') OR p_stage_number NOT BETWEEN 1 AND 12 THEN
    RAISE EXCEPTION 'Invalid stage decision.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.account_requests
    WHERE id = p_request_id AND request_type = 'withdrawal' AND status = 'pending'
  ) THEN RAISE EXCEPTION 'Pending withdrawal not found.'; END IF;

  SELECT status INTO v_status
  FROM public.withdrawal_verification_stages
  WHERE request_id = p_request_id AND stage_number = p_stage_number
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal stage not found.'; END IF;

  IF p_decision = 'approved' AND v_status <> 'verified' THEN
    RAISE EXCEPTION 'The customer must verify this stage code before approval.';
  END IF;
  IF p_stage_number > 1 AND EXISTS (
    SELECT 1 FROM public.withdrawal_verification_stages
    WHERE request_id = p_request_id AND stage_number < p_stage_number
      AND status <> 'approved'
  ) THEN RAISE EXCEPTION 'Previous stages must be approved first.'; END IF;

  UPDATE public.withdrawal_verification_stages
  SET status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      admin_note = nullif(trim(coalesce(p_note,'')),'')
  WHERE request_id = p_request_id AND stage_number = p_stage_number;

  IF p_decision = 'approved' AND p_stage_number = 12 THEN
    PERFORM set_config('primecrest.allow_withdrawal_authorization_update', 'true', true);
    UPDATE public.account_requests
    SET authorization_status = 'verified',
        authorization_verified_at = now()
    WHERE id = p_request_id;
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_issue_withdrawal_stage_code(uuid,integer,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_my_withdrawal_stage_code(uuid,integer,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_review_withdrawal_stage(uuid,integer,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_issue_withdrawal_stage_code(uuid,integer,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_my_withdrawal_stage_code(uuid,integer,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_withdrawal_stage(uuid,integer,text,text) TO authenticated;
