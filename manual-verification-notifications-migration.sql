-- Prime Crest Banking: admin/customer notifications and secure application review.
-- Run once in Supabase SQL Editor after the matching website deployment.

CREATE TABLE IF NOT EXISTS public.app_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  related_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX IF NOT EXISTS app_notifications_recipient_created_idx
  ON public.app_notifications(recipient_user_id, created_at DESC);
ALTER TABLE public.app_notifications ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.app_notifications TO authenticated;
REVOKE UPDATE ON public.app_notifications FROM authenticated;
GRANT UPDATE (read_at) ON public.app_notifications TO authenticated;
DROP POLICY IF EXISTS "Users read their own notifications" ON public.app_notifications;
CREATE POLICY "Users read their own notifications" ON public.app_notifications
  FOR SELECT TO authenticated USING (recipient_user_id = auth.uid());
DROP POLICY IF EXISTS "Users mark their own notifications read" ON public.app_notifications;
CREATE POLICY "Users mark their own notifications read" ON public.app_notifications
  FOR UPDATE TO authenticated USING (recipient_user_id = auth.uid())
  WITH CHECK (recipient_user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.notify_admins_of_customer_event(
  p_event_type text, p_title text, p_body text, p_related_id uuid
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.app_notifications(recipient_user_id,event_type,title,body,related_id)
  SELECT user_id,p_event_type,p_title,p_body,p_related_id
  FROM public.profiles
  WHERE role='admin' AND approval_status='approved';
END; $$;

CREATE OR REPLACE FUNCTION public.notify_account_request_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM public.notify_admins_of_customer_event(
    'account_request',
    'New ' || NEW.request_type || ' request',
    'A customer submitted a ' || NEW.request_type || ' request for ' || NEW.amount || ' ' || NEW.currency || '. Verify payment or payout details before processing.',
    NEW.id
  );
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_account_request_created ON public.account_requests;
CREATE TRIGGER trg_notify_account_request_created AFTER INSERT ON public.account_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_account_request_created();

CREATE OR REPLACE FUNCTION public.notify_financial_request_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM public.notify_admins_of_customer_event(
    'financial_application',
    'New ' || NEW.request_type || ' application',
    'A customer submitted a ' || NEW.request_type || ' application for ' || NEW.amount || ' ' || NEW.currency || '.',
    NEW.id
  );
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_financial_request_created ON public.customer_financial_requests;
CREATE TRIGGER trg_notify_financial_request_created AFTER INSERT ON public.customer_financial_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_financial_request_created();

CREATE OR REPLACE FUNCTION public.notify_customer_of_account_request_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.app_notifications(recipient_user_id,event_type,title,body,related_id)
    VALUES (NEW.user_id,'account_request_update',
      initcap(NEW.request_type) || ' request ' || NEW.status,
      CASE WHEN NEW.status='approved' AND NEW.request_type='deposit'
        THEN 'Your deposit was verified and credited to your account.'
        WHEN NEW.status='approved' AND NEW.request_type='withdrawal'
        THEN 'Your withdrawal request was approved. The payout must still be completed manually.'
        ELSE 'Your request was ' || NEW.status || CASE WHEN NEW.admin_note IS NOT NULL THEN ': ' || NEW.admin_note ELSE '.' END
      END, NEW.id);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_customer_account_request_review ON public.account_requests;
CREATE TRIGGER trg_notify_customer_account_request_review AFTER UPDATE OF status ON public.account_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_customer_of_account_request_review();

CREATE OR REPLACE FUNCTION public.notify_customer_of_financial_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.app_notifications(recipient_user_id,event_type,title,body,related_id)
    VALUES (NEW.user_id,'financial_application_update',
      initcap(NEW.request_type) || ' application ' || NEW.status,
      COALESCE(NEW.admin_note,'Your application status was updated by the administrator.'), NEW.id);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_customer_financial_review ON public.customer_financial_requests;
CREATE TRIGGER trg_notify_customer_financial_review AFTER UPDATE OF status ON public.customer_financial_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_customer_of_financial_review();

CREATE OR REPLACE FUNCTION public.notify_support_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.sender_role='customer' THEN
    PERFORM public.notify_admins_of_customer_event(
      'support_message','New customer support message',
      left(NEW.message,500),NEW.id
    );
  ELSE
    INSERT INTO public.app_notifications(recipient_user_id,event_type,title,body,related_id)
    VALUES (NEW.user_id,'support_reply','New reply from Prime Crest Support',
      left(NEW.message,500),NEW.id);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_support_message ON public.support_messages;
CREATE TRIGGER trg_notify_support_message AFTER INSERT ON public.support_messages
FOR EACH ROW EXECUTE FUNCTION public.notify_support_message();

CREATE OR REPLACE FUNCTION public.admin_review_customer_financial_request(
  p_request_id uuid, p_status text, p_admin_note text DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_request public.customer_financial_requests%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id=auth.uid() AND role='admin' AND approval_status='approved'
  ) THEN RAISE EXCEPTION 'Administrator access is required.'; END IF;
  IF p_status NOT IN ('approved','rejected') THEN RAISE EXCEPTION 'Invalid review status.'; END IF;
  SELECT * INTO v_request FROM public.customer_financial_requests
  WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found.'; END IF;
  IF v_request.status <> 'pending' THEN RETURN false; END IF;
  UPDATE public.customer_financial_requests
  SET status=p_status,
      admin_note=left(COALESCE(p_admin_note,''),1000),
      reviewed_at=now()
  WHERE id=p_request_id AND status='pending';
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.admin_review_customer_financial_request(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_review_customer_financial_request(uuid,text,text) TO authenticated;

REVOKE ALL ON FUNCTION public.notify_admins_of_customer_event(text,text,text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_account_request_created() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_financial_request_created() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_customer_of_account_request_review() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_customer_of_financial_review() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_support_message() FROM PUBLIC;
