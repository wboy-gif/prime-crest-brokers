import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anonKey || !serviceKey) {
    return res.status(500).json({ error: 'Secure request review is not configured.' });
  }

  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const { requestId, status, adminNote = '' } = req.body || {};
  if (!token) return res.status(401).json({ error: 'Please sign in again.' });
  if (
    typeof requestId !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(requestId) ||
    !['approved', 'rejected'].includes(status) ||
    typeof adminNote !== 'string' ||
    adminNote.length > 500
  ) {
    return res.status(400).json({ error: 'A valid request, decision and note are required.' });
  }

  try {
    // Validate the caller using their own session and the security-definer admin check.
    // This avoids querying the profiles table directly from the API.
    const userDb = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const { data: auth, error: authError } = await userDb.auth.getUser(token);
    if (authError || !auth?.user) {
      return res.status(401).json({ error: 'Your session is invalid. Please sign in again.' });
    }

    const { data: isAdmin, error: adminError } = await userDb.rpc('is_admin');
    if (adminError) throw adminError;
    if (isAdmin !== true) {
      return res.status(403).json({ error: 'Only an approved administrator can review requests.' });
    }

    // Use the server-only key for the protected request update.
    const adminDb = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: request, error: requestError } = await adminDb
      .from('account_requests')
      .select('id, status')
      .eq('id', requestId)
      .maybeSingle();
    if (requestError) throw requestError;
    if (!request) return res.status(404).json({ error: 'Request not found.' });
    if (request.status !== 'pending') {
      return res.status(409).json({ error: 'This request has already been reviewed.' });
    }

    const { data: updated, error: updateError } = await adminDb
      .from('account_requests')
      .update({
        status,
        admin_note: adminNote.trim() || null,
        reviewed_by: auth.user.id,
        reviewed_at: new Date().toISOString()
      })
      .eq('id', requestId)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated) {
      return res.status(409).json({ error: 'This request has already been reviewed.' });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Request review failed:', error);
    return res.status(500).json({
      error: 'Request review failed: ' + (error?.message || 'Unknown server error'),
      code: error?.code || null,
      hint: error?.hint || null
    });
  }
}
