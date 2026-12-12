// Saved recaps for signed-in users: names, numbers and emojis only. Never message text.
// GET               -> list of the user's saved recaps (no card data)
// GET ?id=<uuid>    -> one recap with its card data
// POST {action:'save', fp, year, title, source, data} -> save or update (one per chat and year)
// POST {action:'delete', id} | {action:'deleteAll'}
const L = require('./_lib.js');

const MAX_RECAPS = 300;
const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const numOrNull = v => (typeof v === 'number' && isFinite(v) ? v : null);
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const emo = v => (typeof v === 'string' && v.length <= 16 ? v : '');
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

// Rebuilds the stats from an allowed list of fields, so message text can never be stored,
// even if a browser sends it.
function clean(d) {
  if (!d || typeof d !== 'object') return null;
  const person = p => ({
    name: str(p && p.name, 60), count: num(p.count), starts: num(p.starts), late: num(p.late), voice: num(p.voice),
    media: num(p.media), emojis: num(p.emojis), laughs: num(p.laughs), sorry: num(p.sorry), love: num(p.love),
    doubles: num(p.doubles), words: num(p.words), stickers: num(p.stickers), gifs: num(p.gifs), medianReply: numOrNull(p.medianReply), share: num(p.share)
  });
  const period = x => x && typeof x === 'object' ? { y: num(x.y), mo: num(x.mo), n: num(x.n), perDay: num(x.perDay), emoji: num(x.emoji), laughs: num(x.laughs), reply: numOrNull(x.reply) } : null;
  const award = a => ({ title: str(a && a.title, 80), name: str(a && a.name, 60), detail: str(a && a.detail, 80) });
  const b = d.busiest && typeof d.busiest === 'object' ? { key: num(d.busiest.key), count: num(d.busiest.count), date: str(d.busiest.date, 40) } : null;
  const g = d.ghost && typeof d.ghost === 'object' ? { days: num(d.ghost.days), before: str(d.ghost.before, 60), breaker: str(d.ghost.breaker, 60), at: num(d.ghost.at) } : null;
  const tn = d.thenNow && typeof d.thenNow === 'object' ? { then: period(d.thenNow.then), now: period(d.thenNow.now) } : null;
  return {
    year: d.year === 'all' ? 'all' : num(d.year), total: num(d.total), isGroup: !!d.isGroup, activeDays: num(d.activeDays),
    streak: num(d.streak), peakHour: num(d.peakHour), lateShare: num(d.lateShare), late: num(d.late), voice: num(d.voice),
    laughs: num(d.laughs), medianReply: numOrNull(d.medianReply), stickers: num(d.stickers), gifs: num(d.gifs),
    people: list(d.people, 80).filter(p => p && typeof p === 'object').map(person),
    busiest: b, ghost: g, thenNow: tn && tn.then && tn.now ? tn : null,
    topEmojis: list(d.topEmojis, 12).map(e => [emo(e && e[0]), num(e && e[1])]).filter(e => e[0]),
    emojiMonths: list(d.emojiMonths, 12).map(e => (Array.isArray(e) && emo(e[0]) ? [emo(e[0]), num(e[1])] : null)),
    vibe: d.vibe && typeof d.vibe === 'object' ? { title: str(d.vibe.title, 80), line: str(d.vibe.line, 160) } : { title: '', line: '' },
    traits: list(d.traits, 8).map(t => str(t, 40)),
    awards: list(d.awards, 12).map(award), finale: list(d.finale, 12).map(award),
    hadWords: !!d.hadWords, hadFunny: !!d.hadFunny, hadJokes: !!d.hadJokes, hadMedia: !!d.hadMedia
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!L.configured()) return res.status(503).json({ error: 'accounts_not_configured' });
  const user = await L.userOf(req);
  if (!user) return res.status(401).json({ error: 'sign_in' });
  const uid = user.id;
  try {
    if (req.method === 'GET') {
      const id = String((req.query && req.query.id) || '');
      if (id) {
        if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ error: 'bad_id' });
        const rows = await L.db(`recaps?select=id,year,kind,title,source,created_at,updated_at,data&user_id=eq.${uid}&id=eq.${id}`);
        if (rows && rows[0]) await L.db(`recaps?user_id=eq.${uid}&id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ updated_at: new Date().toISOString() }) });   // opened: keeps it another year
        return rows && rows[0] ? res.status(200).json(rows[0]) : res.status(404).json({ error: 'not_found' });
      }
      await L.db(`recaps?user_id=eq.${uid}&updated_at=lt.${encodeURIComponent(L.ago(L.KEEP_DAYS * 864e5))}`, { method: 'DELETE' });
      const rows = await L.db(`recaps?select=id,year,kind,title,source,total,created_at,updated_at&user_id=eq.${uid}&order=updated_at.desc&limit=${MAX_RECAPS}`);
      return res.status(200).json({ recaps: rows || [] });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
    const b = req.body || {};
    if (b.action === 'delete') {
      if (!/^[0-9a-f-]{36}$/.test(String(b.id || ''))) return res.status(400).json({ error: 'bad_id' });
      await L.db(`recaps?user_id=eq.${uid}&id=eq.${b.id}`, { method: 'DELETE' });
      return res.status(200).json({ ok: true });
    }
    if (b.action === 'deleteAll') {
      await L.db(`recaps?user_id=eq.${uid}`, { method: 'DELETE' });
      return res.status(200).json({ ok: true });
    }
    if (b.action === 'save') {
      if (await L.countSince('recaps', uid, 'updated_at', 60e3, 30) >= 30) return res.status(429).json({ error: 'slow_down' });
      const fp = String(b.fp || ''), data = clean(b.data);
      if (!/^[0-9a-f]{32}$/.test(fp) || !data || !data.people.length) return res.status(400).json({ error: 'bad_recap' });
      const year = data.year === 'all' ? 0 : data.year;
      const have = await L.db(`recaps?select=id&user_id=eq.${uid}&fp=eq.${fp}&year=eq.${year}`);
      if (!have.length) {
        const n = await L.db(`recaps?select=id&user_id=eq.${uid}&limit=${MAX_RECAPS}`);
        if (n.length >= MAX_RECAPS) return res.status(409).json({ error: 'full' });
      }
      const row = { user_id: uid, fp, year, kind: data.isGroup ? 'group' : 'duo', title: str(b.title, 80) || 'Your chat', source: b.source === 'instagram' ? 'instagram' : 'whatsapp', total: data.total, data, updated_at: new Date().toISOString() };
      const [saved] = await L.db('recaps?on_conflict=user_id,fp,year', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(row) });
      return res.status(200).json({ id: saved.id });
    }
    return res.status(400).json({ error: 'bad_action' });
  } catch (e) { return res.status(500).json({ error: 'server' }); }
};
