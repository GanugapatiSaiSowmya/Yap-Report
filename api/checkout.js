// Vercel serverless function: starts a Dodo Payments checkout for the unlock.
// Only the plan name reaches the server. The chat itself never does.
const BASE = process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode'
  ? 'https://live.dodopayments.com'
  : 'https://test.dodopayments.com';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const asked = req.body && req.body.plan;
  const plan = ['group', 'stickers', 'themes'].includes(asked) ? asked : 'duo';
  const key = process.env.DODO_PAYMENTS_API_KEY;
  const productId = { duo: process.env.DODO_PRODUCT_DUO, group: process.env.DODO_PRODUCT_GROUP, stickers: process.env.DODO_PRODUCT_STICKERS, themes: process.env.DODO_PRODUCT_THEMES }[plan];
  if (!key || !productId) return res.status(500).json({ error: 'payments_not_configured' });

  const origin = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const r = await fetch(`${BASE}/checkouts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      product_cart: [{ product_id: productId, quantity: 1 }],
      return_url: `${origin}/?paid=1`,
      metadata: { plan }
    })
  });
  if (!r.ok) return res.status(502).json({ error: 'checkout_failed' });
  const s = await r.json();
  if (!s.checkout_url) return res.status(502).json({ error: 'no_checkout_url' });
  return res.status(200).json({ sessionId: s.session_id, url: s.checkout_url });
};
