// Vercel serverless function: asks Dodo Payments whether a checkout session was paid.
const BASE = process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode'
  ? 'https://live.dodopayments.com'
  : 'https://test.dodopayments.com';

module.exports = async function handler(req, res) {
  const id = String((req.query && req.query.session) || '');
  const key = process.env.DODO_PAYMENTS_API_KEY;
  if (!/^[A-Za-z0-9_]{6,80}$/.test(id)) return res.status(400).json({ ok: false, status: 'bad_session' });
  if (!key) return res.status(500).json({ ok: false, status: 'payments_not_configured' });

  const r = await fetch(`${BASE}/checkouts/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${key}` }
  });
  if (!r.ok) return res.status(502).json({ ok: false, status: 'lookup_failed' });
  const s = await r.json();
  const status = s.payment_status || 'pending';
  return res.status(200).json({ ok: status === 'succeeded', status });
};
