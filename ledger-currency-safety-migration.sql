-- Prime Crest Brokers: fill required ledger ownership and currency from the linked account.
-- This is a compatibility safeguard for existing ledger-writing functions.
-- It does not change balances or create ledger entries.

CREATE OR REPLACE FUNCTION public.set_account_ledger_user_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_account_user_id uuid;
  v_account_currency text;
BEGIN
  IF NEW.account_id IS NULL THEN
    RAISE EXCEPTION 'A ledger entry must reference a customer account.';
  END IF;

  SELECT a.user_id, a.currency::text
    INTO v_account_user_id, v_account_currency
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

  IF NEW.currency IS NULL OR btrim(NEW.currency::text) = '' THEN
    NEW.currency := v_account_currency;
  END IF;

  IF NEW.currency IS NULL OR btrim(NEW.currency::text) = '' THEN
    RAISE EXCEPTION 'The customer account has no currency configured.';
  END IF;

  IF upper(NEW.currency::text) <> upper(v_account_currency) THEN
    RAISE EXCEPTION 'The ledger currency does not match the customer account currency.';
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
