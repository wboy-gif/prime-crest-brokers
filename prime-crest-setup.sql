-- Prime Crest Brokers: investment approvals and built-in customer support chat.
-- Run this entire file once in Supabase SQL Editor.

CREATE OR REPLACE FUNCTION public.admin_process_account_request(
  p_request_id uuid, p_status text, p_admin_note text DEFAULT NULL
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_request public.account_requests%ROWTYPE;
  v_updated boolean;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'A valid approval decision is required.'; END IF;
  SELECT * INTO v_request FROM public.account_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'The customer request could not be found.'; END IF;
  IF v_request.status <> 'pending' THEN RETURN false; END IF;
  IF p_status = 'approved' AND v_request.request_type = 'deposit' THEN
    PERFORM public.admin_fund_customer_account(v_request.user_id, v_request.amount,
      COALESCE(NULLIF(BTRIM(p_admin_note), ''), 'Investment funding request approved by administrator'));
  END IF;
  v_updated := public.admin_review_account_request(p_request_id, p_status, p_admin_note);
  IF NOT COALESCE(v_updated, false) THEN RAISE EXCEPTION 'The request status was not updated. No funding was committed.'; END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_process_account_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_process_account_request(uuid, text, text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('customer','admin')),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_messages_user_created_idx ON public.support_messages(user_id, created_at);
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.support_messages TO authenticated;

DROP POLICY IF EXISTS "Customers and admins can read support messages" ON public.support_messages;
CREATE POLICY "Customers and admins can read support messages" ON public.support_messages
FOR SELECT TO authenticated USING (
  user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.role = 'admin' AND p.approval_status = 'approved'
  )
);
DROP POLICY IF EXISTS "Customers and admins can send support messages" ON public.support_messages;
CREATE POLICY "Customers and admins can send support messages" ON public.support_messages
FOR INSERT TO authenticated WITH CHECK (
  (user_id = auth.uid() AND sender_role = 'customer') OR
  (sender_role = 'admin' AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.role = 'admin' AND p.approval_status = 'approved'
  ))
);
