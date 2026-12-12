// Runs once a day (Vercel cron, see vercel.json): deletes saved recaps nobody has opened
// for a year, and unpaid checkouts older than a day.
const L = require('./_lib.js');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.authorization || '', ua = req.headers['user-agent'] || '';
  // With CRON_SECRET set, Vercel sends it; without it, only Vercel's cron runner may call.
  if (secret ? auth !== `Bearer ${secret}` : !/^vercel-cron\//.test(ua)) return res.status(401).json({ error: 'not_allowed' });
  if (!L.configured()) return res.status(503).json({ error: 'accounts_not_configured' });
  try { await L.sweep(); return res.status(200).json({ ok: true }); }
  catch (e) { return res.status(500).json({ error: 'server' }); }
};
