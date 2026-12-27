import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !serviceKey) return res.status(500).json({ error: 'The secure customer update service is not configured.' });
  const token = (req.headers.authorization || '').startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please sign in again.' });
  const { userId, countryCode } = req.body || {};
  if (typeof userId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) || typeof countryCode !== 'string' || !/^[A-Z]{2}$/.test(countryCode)) {
    return res.status(400).json({ error: 'A valid customer and country are required.' });
  }
  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData?.user) return res.status(401).json({ error: 'Your session is invalid. Please sign in again.' });
    const { data: adminProfile, error: adminError } = await admin.from('profiles').select('role,approval_status').eq('user_id', authData.user.id).maybeSingle();
    if (adminError) throw adminError;
    if (adminProfile?.role !== 'admin' || adminProfile?.approval_status !== 'approved') return res.status(403).json({ error: 'Only an approved administrator can update customer details.' });
    const { data: customer, error: customerError } = await admin.from('profiles').select('role').eq('user_id', userId).maybeSingle();
    if (customerError) throw customerError;
    if (!customer || customer.role !== 'customer') return res.status(404).json({ error: 'Customer profile not found.' });
    const { data: country, error: countryError } = await admin.from('countries').select('country_code,country_name').eq('country_code', countryCode).eq('is_active', true).maybeSingle();
    if (countryError) throw countryError;
    if (!country) return res.status(400).json({ error: 'That country is not available.' });
    const { data: mapping, error: mappingError } = await admin.from('country_currencies').select('currency_code').eq('country_code', countryCode).eq('is_default', true).maybeSingle();
    if (mappingError) throw mappingError;
    if (!mapping) return res.status(400).json({ error: 'No default account currency is configured for that country.' });
    const { data: currency, error: currencyError } = await admin.from('currencies').select('currency_code').eq('currency_code', mapping.currency_code).eq('is_active', true).maybeSingle();
    if (currencyError) throw currencyError;
    if (!currency) return res.status(400).json({ error: 'The country currency is not active.' });
    const { error: metadataError } = await admin.auth.admin.updateUserById(userId, { user_metadata: { country_code: countryCode, country: country.country_name } });
    if (metadataError) throw metadataError;
    const { error: updateError } = await admin.from('profiles').update({ country_code: countryCode }).eq('user_id', userId);
    if (updateError) throw updateError;
    return res.status(200).json({ success: true, country: country.country_name, currency: currency.currency_code });
  } catch (error) {
    console.error('Admin customer country update failed:', error);
    return res.status(500).json({ error: 'The customer country could not be saved. Please try again.' });
  }
}
