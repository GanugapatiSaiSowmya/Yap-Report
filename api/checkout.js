// Vercel serverless function: starts a Dodo Payments checkout for the unlock.
// Only the plan name reaches the server. The chat itself never does.
const BASE = process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode'
  ? 'https://live.dodopayments.com'
  : 'https://test.dodopayments.com';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const asked = req.body && req.body.plan;
  const PRODUCTS = {
    duo: process.env.DODO_PRODUCT_DUO,
    group: process.env.DODO_PRODUCT_GROUP,
    stickers: process.env.DODO_PRODUCT_STICKERS,
    mode_gaming: process.env.DODO_PRODUCT_THEMES,   // one premium mode, ₹49
    mode_custom: process.env.DODO_PRODUCT_THEMES,
    mode_scrap: process.env.DODO_PRODUCT_THEMES,
    modes_all: process.env.DODO_PRODUCT_THEMES_ALL, // all three premium modes, ₹119
    mstickers: process.env.DODO_PRODUCT_MODE_STICKERS, // ₹49
    anim: process.env.DODO_PRODUCT_ANIMATED,        // ₹49
    addons: process.env.DODO_PRODUCT_ADDONS         // mode stickers + animated cards, ₹80
  };
  const plan = Object.prototype.hasOwnProperty.call(PRODUCTS, asked) ? asked : 'duo';
  const key = process.env.DODO_PAYMENTS_API_KEY;
  const productId = PRODUCTS[plan];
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
