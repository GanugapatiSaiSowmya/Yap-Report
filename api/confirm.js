// After checkout: asks Dodo whether this user's session was paid, and records it.
const L = require('./_lib.js');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const id = String((req.query && req.query.session) || '');
  if (!/^[A-Za-z0-9_]{6,80}$/.test(id)) return res.status(400).json({ ok: false, status: 'bad_session' });
  const user = await L.userOf(req);
  if (!user) return res.status(401).json({ ok: false, status: 'sign_in' });
  const key = process.env.DODO_PAYMENTS_API_KEY;
  if (!key) return res.status(500).json({ ok: false, status: 'payments_not_configured' });
  try {
    const [row] = await L.db(`purchases?select=*&session_id=eq.${encodeURIComponent(id)}&user_id=eq.${user.id}`);
    if (!row) return res.status(404).json({ ok: false, status: 'not_found' });
    let status = row.status === 'paid' ? 'succeeded' : 'pending';
    if (row.status !== 'paid') {
      const r = await fetch(`${L.DODO}/checkouts/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${key}` } });
      if (!r.ok) return res.status(502).json({ ok: false, status: 'lookup_failed' });
      const s = await r.json();
      status = s.payment_status || 'pending';
      if (status === 'succeeded') await L.markPaid(row, s.payment_id);
      else if (status === 'failed') await L.db(`purchases?id=eq.${row.id}&status=eq.pending`, { method: 'PATCH', body: JSON.stringify({ status: 'failed' }) });
    }
    const me = L.entitlements(await L.load(user.id), user);
    return res.status(200).json({ ok: status === 'succeeded', status, plan: row.plan, me });
  } catch (e) { return res.status(500).json({ ok: false, status: 'server' }); }
};
