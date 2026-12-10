// What the signed-in user owns: plan, pass expiry, modes, add-ons, recaps left.
const L = require('./_lib.js');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!L.configured()) return res.status(503).json({ error: 'accounts_not_configured' });
  const user = await L.userOf(req);
  if (!user) return res.status(401).json({ error: 'sign_in' });
  try { return res.status(200).json(L.entitlements(await L.load(user.id), user)); }
  catch (e) { return res.status(500).json({ error: 'server' }); }
};
