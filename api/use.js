// Spends one recap, gift or poster credit. For recaps, fp is a short hash of the chat
// (made in the browser) so opening the same chat again never costs a second recap.
const L = require('./_lib.js');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  if (!L.configured()) return res.status(503).json({ error: 'accounts_not_configured' });
  const user = await L.userOf(req);
  if (!user) return res.status(401).json({ error: 'sign_in' });
  const kind = req.body && req.body.kind, fp = String((req.body && req.body.fp) || '');
  if (!['recap', 'gift', 'poster'].includes(kind) || !/^[a-f0-9]{16,64}$/.test(fp)) return res.status(400).json({ error: 'bad_request' });
  try {
    if (await L.countSince('uses', user.id, 'created_at', 60e3, 30) >= 30) return res.status(429).json({ error: 'slow_down' });
    let me = L.entitlements(await L.load(user.id), user);
    if (kind === 'recap' && me.unlocked.includes(fp)) return res.status(200).json({ ok: true, me });
    const left = kind === 'recap' ? me.recaps : kind === 'gift' ? me.gifts : me.posters;
    if (left !== null && left <= 0) return res.status(402).json({ ok: false, need: kind, me });
    if (kind === 'recap' || left !== null) {
      await L.db('uses?on_conflict=user_id,kind,fp', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ user_id: user.id, kind: kind === 'recap' && me.pass ? 'recap_pass' : kind, fp }) });
    }
    me = L.entitlements(await L.load(user.id), user);
    return res.status(200).json({ ok: true, me });
  } catch (e) { return res.status(500).json({ error: 'server' }); }
};
