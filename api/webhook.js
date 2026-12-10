// Dodo Payments webhook: marks a purchase paid even if the buyer closed the tab before
// coming back. Signed with Standard Webhooks; set DODO_WEBHOOK_SECRET in Vercel.
const crypto = require('crypto');
const L = require('./_lib.js');

function verify(raw, h, secret) {
  const id = h['webhook-id'], ts = h['webhook-timestamp'], sig = h['webhook-signature'] || '';
  if (!id || !ts || !secret) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const want = crypto.createHmac('sha256', key).update(`${id}.${ts}.${raw}`).digest();
  return sig.split(' ').some(part => {
    const b = Buffer.from(part.split(',')[1] || '', 'base64');
    return b.length === want.length && crypto.timingSafeEqual(b, want);
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const raw = await L.readRaw(req);
  if (!verify(raw, req.headers, process.env.DODO_WEBHOOK_SECRET)) return res.status(401).json({ error: 'bad_signature' });
  let ev; try { ev = JSON.parse(raw); } catch (e) { return res.status(400).end(); }
  const d = ev.data || {}, ref = d.metadata && d.metadata.ref;
  if (!ref || !/^[0-9a-f-]{36}$/.test(ref)) return res.status(200).json({ ignored: true });
  try {
    const [row] = await L.db(`purchases?select=*&id=eq.${ref}`);
    if (!row) return res.status(200).json({ ignored: true });
    if (ev.type === 'payment.succeeded') await L.markPaid(row, d.payment_id);
    else if (ev.type === 'payment.failed') await L.db(`purchases?id=eq.${row.id}&status=eq.pending`, { method: 'PATCH', body: JSON.stringify({ status: 'failed' }) });
    return res.status(200).json({ ok: true });
  } catch (e) { return res.status(500).json({ error: 'server' }); }
};
module.exports.config = { api: { bodyParser: false } };
