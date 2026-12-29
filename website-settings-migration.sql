-- Prime Crest Banking: shared public website settings.
-- Run once in Supabase SQL Editor. Public visitors can read settings;
-- only an approved administrator can insert or update them.

CREATE TABLE IF NOT EXISTS public.site_settings (
  setting_key text PRIMARY KEY CHECK (char_length(setting_key) BETWEEN 1 AND 80),
  setting_value jsonb NOT NULL DEFAULT '""'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.site_settings TO authenticated;

DROP POLICY IF EXISTS "Public can read website settings" ON public.site_settings;
CREATE POLICY "Public can read website settings"
  ON public.site_settings FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Approved admins manage website settings" ON public.site_settings;
CREATE POLICY "Approved admins manage website settings"
  ON public.site_settings FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.role = 'admin'
      AND p.approval_status = 'approved'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.role = 'admin'
      AND p.approval_status = 'approved'
  ));

CREATE OR REPLACE FUNCTION public.set_site_setting_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  NEW.updated_by = auth.uid();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS site_settings_updated_at ON public.site_settings;
CREATE TRIGGER site_settings_updated_at
  BEFORE INSERT OR UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_site_setting_updated_at();

INSERT INTO public.site_settings (setting_key, setting_value) VALUES
  ('site_name', '"Prime Crest Banking"'::jsonb),
  ('tagline', '"Secure digital banking"'::jsonb),
  ('welcome_message', '"Welcome to Prime Crest Banking"'::jsonb),
  ('support_email', '""'::jsonb),
  ('support_phone', '""'::jsonb),
  ('logo_url', '""'::jsonb),
  ('brand_primary', '"#17283e"'::jsonb),
  ('brand_accent', '"#c5a65d"'::jsonb)
ON CONFLICT (setting_key) DO NOTHING;
