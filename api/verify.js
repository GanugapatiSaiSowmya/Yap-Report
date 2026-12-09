// Vercel serverless function: checks Razorpay's payment signature before unlocking.
const crypto = require('node:crypto');

module.exports = function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!orderId || !paymentId || !signature || !secret) return res.status(400).json({ ok: false });

  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  return res.status(ok ? 200 : 400).json({ ok });
};
