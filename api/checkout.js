// Starts a Dodo Payments checkout for a signed-in user. Only the plan name and the
// user's account id reach the server. The chat itself never does.
const L = require('./_lib.js');
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  if (!L.configured()) return res.status(503).json({ error: 'accounts_not_configured' });
  const user = await L.userOf(req);
  if (!user) return res.status(401).json({ error: 'sign_in' });
  const plan = req.body && req.body.plan;
  if (!Object.prototype.hasOwnProperty.call(L.PLANS, plan)) return res.status(400).json({ error: 'bad_plan' });
  const key = process.env.DODO_PAYMENTS_API_KEY, productId = L.productFor(plan);
  if (!key || !productId) return res.status(500).json({ error: 'payments_not_configured' });
  try {
    await L.db(`purchases?user_id=eq.${user.id}&status=eq.pending&created_at=lt.${encodeURIComponent(L.ago(L.PENDING_HOURS * 36e5))}`, { method: 'DELETE' });
    if (await L.countSince('purchases', user.id, 'created_at', L.PENDING_HOURS * 36e5, 10, '&status=eq.pending') >= 10) return res.status(429).json({ error: 'too_many_checkouts' });
    const [row] = await L.db('purchases', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ user_id: user.id, plan, status: 'pending' }) });
    const origin = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
    const r = await fetch(`${L.DODO}/checkouts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        return_url: `${origin}/?paid=1`,
        metadata: { plan, ref: row.id, user_id: user.id }
      })
    });
    if (!r.ok) return res.status(502).json({ error: 'checkout_failed' });
    const s = await r.json();
    if (!s.checkout_url) return res.status(502).json({ error: 'no_checkout_url' });
    await L.db(`purchases?id=eq.${row.id}`, { method: 'PATCH', body: JSON.stringify({ session_id: s.session_id }) });
    return res.status(200).json({ sessionId: s.session_id, url: s.checkout_url });
  } catch (e) { return res.status(500).json({ error: 'server' }); }
};
