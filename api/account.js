// Self-serve account deletion. Removes the sign-in account; saved recaps, chat fingerprints
// and purchase records go with it. Dodo Payments keeps its own payment receipts.
const L = require('./_lib.js');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  if (!L.configured()) return res.status(503).json({ error: 'accounts_not_configured' });
  const user = await L.userOf(req);
  if (!user) return res.status(401).json({ error: 'sign_in' });
  const b = req.body || {};
  if (b.action !== 'delete' || b.confirm !== 'DELETE') return res.status(400).json({ error: 'bad_request' });
  try {
    for (const t of ['recaps', 'uses', 'purchases']) await L.db(`${t}?user_id=eq.${user.id}`, { method: 'DELETE' });
    await L.deleteUser(user.id);
    return res.status(200).json({ ok: true });
  } catch (e) { return res.status(500).json({ error: 'server' }); }
};
