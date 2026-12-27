import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return res.status(500).json({ error: 'Secure request review is not configured.' });
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const { requestId, status, adminNote = '' } = req.body || {};
  if (!token) return res.status(401).json({ error: 'Please sign in again.' });
  if (typeof requestId !== 'string' || !/^[0-9a-f-]{36}$/i.test(requestId) || !['approved','rejected'].includes(status) || typeof adminNote !== 'string' || adminNote.length > 500) {
    return res.status(400).json({ error: 'A valid request, decision and note are required.' });
  }
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth?.user) return res.status(401).json({ error: 'Your session is invalid.' });
    const { data: admin, error: adminError } = await db.from('profiles').select('role,approval_status').eq('user_id', auth.user.id).maybeSingle();
    if (adminError) throw adminError;
    if (admin?.role !== 'admin' || admin?.approval_status !== 'approved') return res.status(403).json({ error: 'Only an approved administrator can review requests.' });
    const { data: request, error: requestError } = await db.from('account_requests').select('id,status').eq('id', requestId).maybeSingle();
    if (requestError) throw requestError;
    if (!request) return res.status(404).json({ error: 'Request not found.' });
    if (request.status !== 'pending') return res.status(409).json({ error: 'This request has already been reviewed.' });
    const { error: updateError } = await db.from('account_requests').update({
      status, admin_note: adminNote.trim() || null, reviewed_by: auth.user.id, reviewed_at: new Date().toISOString()
    }).eq('id', requestId).eq('status','pending');
    if (updateError) throw updateError;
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