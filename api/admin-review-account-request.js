import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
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
    const userDb = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });

    const { data: auth, error: authError } = await userDb.auth.getUser(token);
    if (authError || !auth?.user) {
      return res.status(401).json({ error: 'Your session is invalid. Please sign in again.' });
    }

    const { data, error } = await userDb.rpc('admin_process_account_request', {
      p_request_id: requestId,
      p_status: status,
      p_admin_note: adminNote.trim() || null
    });

    if (error) throw error;
    if (data !== true) {
      return res.status(409).json({ error: 'The request was not changed. Refresh and check its current status.' });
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
