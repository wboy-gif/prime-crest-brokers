import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({ error: 'The secure approval service is not configured.' });
  }

  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please sign in again.' });

  const { userId } = req.body || {};
  if (typeof userId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return res.status(400).json({ error: 'A valid customer ID is required.' });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  let approvalStage = 'validating administrator session';
  try {
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData?.user) {
      return res.status(401).json({ error: 'Your session is invalid. Please sign in again.' });
    }

    approvalStage = 'checking administrator permissions';
    const { data: adminProfile, error: adminProfileError } = await admin
      .from('profiles').select('role, approval_status')
      .eq('user_id', authData.user.id).maybeSingle();
    if (adminProfileError) throw adminProfileError;
    if (adminProfile?.role !== 'admin' || adminProfile?.approval_status !== 'approved') {
      return res.status(403).json({ error: 'Only an approved administrator can approve customers.' });
    }

    approvalStage = 'loading customer profile';
    const { data: customerProfile, error: customerProfileError } = await admin
      .from('profiles').select('role, country_code')
      .eq('user_id', userId).maybeSingle();
    if (customerProfileError) throw customerProfileError;
    if (!customerProfile || customerProfile.role !== 'customer') {
      return res.status(404).json({ error: 'The customer profile was not found.' });
    }

    approvalStage = 'checking customer login';
    const { data: customerAuth, error: customerAuthError } = await admin.auth.admin.getUserById(userId);
    if (customerAuthError || !customerAuth?.user) throw customerAuthError || new Error('Customer login record not found.');

    const countryCode = customerProfile.country_code || customerAuth.user.user_metadata?.country_code;
    if (!countryCode) {
      return res.status(400).json({ error: 'This application has no country selected. Ask the customer to register again and select their country before approval.' });
    }

    approvalStage = 'checking the customer country and default currency';
    const { data: mapping, error: mappingError } = await admin
      .from('country_currencies').select('currency_code')
      .eq('country_code', countryCode).eq('is_default', true).maybeSingle();
    if (mappingError) throw mappingError;
    if (!mapping) {
      return res.status(400).json({ error: 'No default account currency is configured for this country yet.' });
    }

    const { data: activeCurrency, error: currencyError } = await admin
      .from('currencies').select('currency_code')
      .eq('currency_code', mapping.currency_code).eq('is_active', true).maybeSingle();
    if (currencyError) throw currencyError;
    if (!activeCurrency) throw new Error('The mapped default currency is not active.');

    approvalStage = 'confirming the customer email';
    const { error: confirmError } = await admin.auth.admin.updateUserById(userId, { email_confirm: true });
    if (confirmError) throw confirmError;

    // Save the selected country and approve in one update so the account-creation trigger
    // can assign the country's default currency.
    approvalStage = 'approving the customer profile and creating the account';
    const { error: approveError } = await admin.from('profiles')
      .update({ country_code: countryCode, approval_status: 'approved' })
      .eq('user_id', userId);
    if (approveError) throw approveError;

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Admin customer approval failed:', error);
    const detail = typeof error?.message === 'string' ? error.message : 'Unknown server error.';
    return res.status(500).json({ error: `Approval stopped while ${approvalStage}: ${detail}` });
  }
}
