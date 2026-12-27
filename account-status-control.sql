-- Prime Crest Brokers: administrator-controlled customer account activation.
-- Run once in the Supabase SQL Editor.

CREATE OR REPLACE FUNCTION public.admin_set_customer_account_status(
  p_user_id uuid,
  p_status text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_status NOT IN ('active', 'inactive') THEN
    RAISE EXCEPTION 'Account status must be active or inactive.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = auth.uid()
      AND role = 'admin'
      AND approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved administrator can change account status.';
  END IF;

  UPDATE public.accounts
  SET status = p_status
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No account was found for this customer.';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_customer_account_status(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_customer_account_status(uuid, text) TO authenticated;
