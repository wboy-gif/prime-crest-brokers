-- Prime Crest Brokers: guarantee every ledger entry carries its account owner.
-- Safe compatibility fix for existing functions that omit account_ledger_entries.user_id.
-- This does not change balances or create ledger entries.

CREATE OR REPLACE FUNCTION public.set_account_ledger_user_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_account_user_id uuid;
BEGIN
  IF NEW.account_id IS NULL THEN
    RAISE EXCEPTION 'A ledger entry must reference a customer account.';
  END IF;

  SELECT a.user_id
    INTO v_account_user_id
    FROM public.accounts AS a
   WHERE a.id = NEW.account_id;

  IF NOT FOUND OR v_account_user_id IS NULL THEN
    RAISE EXCEPTION 'The customer account for this ledger entry could not be found.';
  END IF;

  IF NEW.user_id IS NULL THEN
    NEW.user_id := v_account_user_id;
  ELSIF NEW.user_id IS DISTINCT FROM v_account_user_id THEN
    RAISE EXCEPTION 'The ledger customer does not match the account owner.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS account_ledger_set_user_id
  ON public.account_ledger_entries;

CREATE TRIGGER account_ledger_set_user_id
BEFORE INSERT OR UPDATE ON public.account_ledger_entries
FOR EACH ROW
EXECUTE FUNCTION public.set_account_ledger_user_id();
