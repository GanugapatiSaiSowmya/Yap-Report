// Shared helpers for the API routes (files starting with _ are not routes on Vercel).
// The server only ever sees: the signed-in user's id and email, what they bought, and
// short fingerprints of chats they unlocked. Never the chat itself.
const { FREE_RECAPS, PASS_DAYS, PLANS } = require('./_plans.js');

const SB = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SK = process.env.SUPABASE_SERVICE_KEY || '';
const AK = process.env.SUPABASE_ANON_KEY || '';
const DODO = process.env.DODO_API_BASE || (process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode' ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com');

const configured = () => !!(SB && SK && AK);

function sbHeaders(extra) {
  const h = Object.assign({ apikey: SK, 'Content-Type': 'application/json' }, extra || {});
  if (!SK.startsWith('sb_')) h.Authorization = 'Bearer ' + SK; // legacy service_role JWT
  return h;
}
async function db(path, opts = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, Object.assign({}, opts, { headers: sbHeaders(opts.headers) }));
  const t = await r.text();
  if (!r.ok) throw new Error(`db ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

async function userOf(req) {
  const m = /^Bearer\s+(.+)$/.exec(req.headers.authorization || '');
  if (!m || !configured()) return null;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: AK, Authorization: 'Bearer ' + m[1] } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id ? { id: u.id, email: u.email || '' } : null;
}

async function load(uid) {
  const [purchases, uses] = await Promise.all([
    db(`purchases?select=plan,status,paid_at,expires_at&user_id=eq.${uid}&status=eq.paid`),
    db(`uses?select=kind,fp&user_id=eq.${uid}`)
  ]);
  return { purchases, uses };
}

// What a user owns right now.
function entitlements({ purchases, uses }, user) {
  const now = Date.now();
  const paid = purchases.filter(p => p.status === 'paid');
  const passUntil = Math.max(0, ...paid.filter(p => p.plan === 'pass').map(p => Date.parse(p.expires_at) || 0));
  const pass = passUntil > now;
  const has = pl => paid.some(p => p.plan === pl);
  const count = pl => paid.filter(p => p.plan === pl).length;
  const used = k => uses.filter(u => u.kind === k).length;
  const modes = new Set();
  if (pass || has('modes_all')) ['gaming', 'custom', 'scrap', 'riso', 'zine'].forEach(m => modes.add(m));
  paid.forEach(p => { if (p.plan.startsWith('mode_')) modes.add(p.plan.slice(5)); });
  return {
    signedIn: true,
    email: user ? user.email : '',
    plan: pass ? 'pass' : paid.length ? 'paid' : 'free',
    pass, passUntil: pass ? new Date(passUntil).toISOString() : null,
    modes: [...modes],
    mm: has('mstickers') || has('addons'),        // not part of the Yap Pass
    anim: has('anim') || has('addons'),           // not part of the Yap Pass
    recaps: pass ? null : Math.max(0, FREE_RECAPS + count('recap') - used('recap')),   // null = unlimited
    gifts: pass ? null : Math.max(0, count('gift') - used('gift')),
    posters: pass ? null : Math.max(0, count('poster') - used('poster')),
    unlocked: uses.filter(u => u.kind === 'recap' || u.kind === 'recap_pass').map(u => u.fp)
  };
}

// Mark a pending purchase paid. Safe to call twice (only a pending row changes).
async function markPaid(row, paymentId) {
  const now = Date.now();
  let expires = null;
  if (row.plan === 'pass') {
    const prev = await db(`purchases?select=expires_at&user_id=eq.${row.user_id}&plan=eq.pass&status=eq.paid&order=expires_at.desc&limit=1`);
    const base = prev[0] && Date.parse(prev[0].expires_at) > now ? Date.parse(prev[0].expires_at) : now;
    expires = new Date(base + PASS_DAYS * 864e5).toISOString();
  }
  const patch = { status: 'paid', paid_at: new Date(now).toISOString(), expires_at: expires };
  if (paymentId) patch.payment_id = paymentId;
  const out = await db(`purchases?id=eq.${row.id}&status=eq.pending`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(patch) });
  return out.length > 0;
}

const productFor = plan => {
  let map = {};
  try { map = JSON.parse(process.env.DODO_PRODUCTS || '{}'); } catch (e) {}
  return map[PLANS[plan].product];
};

// Raw request body for signature checks. Reads the stream first; falls back to what the
// platform may already have buffered.
async function readRaw(req) {
  const chunks = [];
  try { for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c); } catch (e) {}
  if (chunks.length) return Buffer.concat(chunks).toString('utf8');
  if (req.rawBody) return Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : String(req.rawBody);
  const b = req.body;
  if (Buffer.isBuffer(b)) return b.toString('utf8');
  if (typeof b === 'string') return b;
  return b ? JSON.stringify(b) : '';
}

// ---- limits: stop one account from flooding the database ----
const ago = ms => new Date(Date.now() - ms).toISOString();
// How many rows of `table` this user made after `since` (stops counting at `max`).
async function countSince(table, uid, col, sinceMs, max, extra = '') {
  const rows = await db(`${table}?select=${table === 'uses' ? 'id' : 'id'}&user_id=eq.${uid}&${col}=gt.${encodeURIComponent(ago(sinceMs))}${extra}&limit=${max}`);
  return rows.length;
}
const KEEP_DAYS = 365;         // saved recaps nobody opens for a year are deleted
const PENDING_HOURS = 24;      // unpaid checkouts are cleared after a day
// Deletes every account's expired rows. Cheap: two indexed deletes.
async function sweep() {
  await db(`recaps?updated_at=lt.${encodeURIComponent(ago(KEEP_DAYS * 864e5))}`, { method: 'DELETE' });
  await db(`purchases?status=eq.pending&created_at=lt.${encodeURIComponent(ago(PENDING_HOURS * 36e5))}`, { method: 'DELETE' });
}
// Removes the sign-in account; saved recaps, uses and purchases go with it (on delete cascade).
async function deleteUser(uid) {
  const r = await fetch(`${SB}/auth/v1/admin/users/${uid}`, { method: 'DELETE', headers: sbHeaders() });
  if (!r.ok) throw new Error('auth delete ' + r.status);
}

module.exports = { db, userOf, countSince, sweep, deleteUser, ago, KEEP_DAYS, PENDING_HOURS, load, entitlements, markPaid, productFor, readRaw, configured, DODO, PLANS, FREE_RECAPS };
