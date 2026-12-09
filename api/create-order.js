// Vercel serverless function: creates a Razorpay order for the unlock.
// Only the plan name reaches the server. The chat itself never does.
const PRICES = { duo: 4900, group: 9900 }; // in paise; keep in sync with build.js

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const plan = req.body && req.body.plan === 'group' ? 'group' : 'duo';
  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) return res.status(500).json({ error: 'payments_not_configured' });

  const auth = Buffer.from(`${keyId}:${secret}`).toString('base64');
  const r = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
    body: JSON.stringify({ amount: PRICES[plan], currency: 'INR', receipt: `yap_${Date.now()}`, notes: { plan } })
  });
  if (!r.ok) return res.status(502).json({ error: 'order_failed' });
  const order = await r.json();
  return res.status(200).json({ orderId: order.id, amount: order.amount, keyId });
};
