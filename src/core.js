// Yap Report core: WhatsApp export parsing + stats. Pure functions, no DOM.
// Everything runs on the user's device; nothing here touches the network.

const YapCore = (() => {
  const HEAD_RE = /^\[?(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),?\s+(?:(?:à|at|um|om|alle|kl\.?|a las|às)\s+)?(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s+)?(.*)$/i;

  const MEDIA_RE = /^(?:<media omitted>|(?:image|video|audio|sticker|gif|document|contact card) omitted|<attached: .*>|.*\(file attached\))$/i;
  const VOICE_RE = /(?:^audio omitted$|<attached: .*(?:\.opus|\.m4a|ptt-).*>|ptt-.*\.opus)/i;
  const DELETED_RE = /^(?:this message was deleted|you deleted this message)\.?$/i;
  const FILE_RE = /(?:<attached:\s*)?([^\s<>:\/]+\.(?:webp|gif|mp4))\s*(?:>|\(file attached\))/i;
  const EDITED_RE = /\s*<this message was edited>\s*$/i;

  // Arabic-Indic, Persian and Devanagari digits -> 0-9 (some phones export dates in local digits)
  const LOCAL_DIGITS = /[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F]/g;
  const toAscii = c => { const n = c.charCodeAt(0); return String(n - (n >= 0x0966 ? 0x0966 : n >= 0x06F0 ? 0x06F0 : 0x0660)); };
  function clean(line) {
    return line
      .replace(LOCAL_DIGITS, toAscii)
      .replace(/[‎‏‪-‮﻿]/g, '')
      .replace(/[  ]/g, ' ')
      .replace(/\r$/, '');
  }

  // Decide day/month order from all header lines.
  function inferOrder(heads) {
    let ymd = false, firstOver12 = false, secondOver12 = false;
    for (const h of heads) {
      if (h[1].length === 4) { ymd = true; break; }
      if (+h[1] > 12) firstOver12 = true;
      if (+h[2] > 12) secondOver12 = true;
    }
    if (ymd) return 'YMD';
    if (firstOver12) return 'DMY';
    if (secondOver12) return 'MDY';
    return 'DMY'; // India default when ambiguous
  }

  function parse(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/).map(clean);
    const matches = lines.map(l => HEAD_RE.exec(l));
    const order = inferOrder(matches.filter(Boolean));
    const msgs = [];
    let cur = null;
    for (let i = 0; i < lines.length; i++) {
      const m = matches[i];
      if (!m) {
        if (cur && lines[i] !== '') cur.text += '\n' + lines[i];
        else if (cur && lines[i] === '') cur.text += '\n';
        continue;
      }
      let a = +m[1], b = +m[2], c = +m[3];
      let y, mo, d;
      if (order === 'YMD') { y = a; mo = b; d = c; }
      else if (order === 'MDY') { mo = a; d = b; y = c; }
      else { d = a; mo = b; y = c; }
      if (y < 100) y += 2000;
      let h = +m[4];
      const mi = +m[5];
      const ap = m[7] ? m[7].replace(/[.\s]/g, '').toLowerCase() : '';
      if (ap === 'pm' && h < 12) h += 12;
      if (ap === 'am' && h === 12) h = 0;
      if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) { if (cur) cur.text += '\n' + lines[i]; continue; }
      const body = m[8];
      const sep = body.indexOf(': ');
      if (sep <= 0) { cur = null; continue; } // system message
      let sender = body.slice(0, sep).replace(/^~\s*/, '').trim();
      if (!sender || sender.length > 60) { cur = null; continue; }
      cur = { y, mo, d, h, mi, t: new Date(y, mo - 1, d, h, mi).getTime(), sender, text: body.slice(sep + 2) };
      msgs.push(cur);
    }
    for (const msg of msgs) {
      msg.text = msg.text.replace(EDITED_RE, '').trim();
      const t = msg.text;
      msg.media = MEDIA_RE.test(t);
      msg.voice = VOICE_RE.test(t);
      msg.deleted = DELETED_RE.test(t);
      if (msg.media) {
        const f = FILE_RE.exec(t); if (f) msg.file = f[1];
        // stickers and GIFs: named in iPhone exports ("sticker omitted") and in media file names
        if (/^sticker omitted$/i.test(t) || (f && /(?:^STK-|-STICKER-)/i.test(f[1]))) msg.kind = 'sticker';
        else if (/^gif omitted$/i.test(t) || (f && /-GIF-|\.gif$/i.test(f[1]))) msg.kind = 'gif';
      }
    }
    msgs.sort((p, q) => p.t - q.t);
    return msgs;
  }

  const STOP = new Set((
    'the and you that this for are was with have not but what all were when your can said there use each which she how their will other about out many then them these some her would make like him into time has look two more write see number way could people than first water been call who oil its now find long down day did get come made may part ' +
    'just its it\'s i\'m im dont don\'t yes yeah yea yup okay ok okk hmm hmmm haan han hai hain ha hu hoon ki ka ke ko to toh na nahi nhi kya kyu kyun ye yeh wo woh vo mai main mein me mera meri tera teri tu tum aap bhi kar karo kr ho hi se par pe bas abhi aur ek koi kuch sab ab tha thi the gaya gayi raha rahi rahe hua hui hogi hoga wala wali vala ' +
    'will just also really very too got going gonna wanna its yours mine our from what\'s that\'s can\'t didn\'t doesn\'t isn\'t wasn\'t i\'ll i\'ve you\'re u ur r ya yaa da di re bro sis omitted media message deleted edited null http https www com off send sent wait where come know think one see then here there did let also gonna gotta lol okay even still much more need want said good like'
  ).split(/\s+/));

  const LAUGH_RE = /\b(?:(?:ha){2,}h*|a(?:ha)+|(?:he){2,}|lo+l+|lmf?ao+|rofl)\b/gi;
  const LAUGH_EMOJI_RE = /[\u{1F602}\u{1F923}\u{1F480}]/gu;
  const SORRY_RE = /\b(?:sorry|sry|soz|my bad)\b/gi;
  const LOVE_RE = /\b(?:love (?:you|u)|ily|luv (?:you|u))\b/gi;
  const PICTO = /\p{Extended_Pictographic}/u;
  const seg = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

  function emojisOf(text) {
    const out = [];
    const parts = seg ? Array.from(seg.segment(text), s => s.segment) : Array.from(text);
    for (const g of parts) if (PICTO.test(g)) out.push(g);
    return out;
  }
  const plural = (n, one, many) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : (many || one + 's')}`;

  const dayKey = m => m.y * 10000 + m.mo * 100 + m.d;
  const dayNum = m => Math.round(Date.UTC(m.y, m.mo - 1, m.d) / 86400000);
  const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
  const median = arr => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

  function years(msgs) {
    return [...new Set(msgs.map(m => m.y))].sort((a, b) => b - a);
  }

  function stats(all, year) {
    const msgs = year === 'all' ? all : all.filter(m => m.y === year);
    const people = new Map();
    const P = name => {
      if (!people.has(name)) people.set(name, { name, count: 0, starts: 0, late: 0, voice: 0, media: 0, stickers: 0, gifs: 0, emojis: 0, laughs: 0, sorry: 0, love: 0, doubles: 0, replies: [], words: 0, wordMap: new Map() });
      return people.get(name);
    };
    const monthEmoji = Array.from({ length: 12 }, () => new Map());
    const emojiShow = new Map(), emojiCount = new Map(), wordCount = new Map(), dayCount = new Map(), hourCount = new Array(24).fill(0);
    const nameParts = new Set();
    for (const m of msgs) for (const part of m.sender.toLowerCase().split(/\s+/)) nameParts.add(part);
    const GAP_START = 6 * 3600e3, GAP_REPLY = 12 * 3600e3;
    let prev = null, totalLaughs = 0, ghost = null;
    const phraseCount = new Map(), monthAgg = new Map();
    for (const m of msgs) {
      const p = P(m.sender);
      const mk = m.y * 12 + m.mo - 1;
      if (!monthAgg.has(mk)) monthAgg.set(mk, { mk, n: 0, em: 0, laughs: 0, days: new Set(), replies: [] });
      const ma = monthAgg.get(mk); ma.n++; ma.days.add(m.d);
      if (prev && prev.sender !== m.sender && m.t - prev.t <= GAP_REPLY && m.t - prev.t < GAP_START) ma.replies.push((m.t - prev.t) / 1000);
      if (prev && (!ghost || m.t - prev.t > ghost.gap)) ghost = { gap: m.t - prev.t, before: prev.sender, breaker: m.sender, at: m.t, text: m.media || m.deleted ? '' : m.text.slice(0, 80) };
      p.count++;
      hourCount[m.h]++;
      dayCount.set(dayKey(m), (dayCount.get(dayKey(m)) || 0) + 1);
      if (m.h < 5) p.late++;
      if (!prev || m.t - prev.t >= GAP_START) p.starts++;
      else if (prev.sender !== m.sender && m.t - prev.t <= GAP_REPLY) p.replies.push((m.t - prev.t) / 1000);
      if (prev && prev.sender === m.sender && m.t - prev.t >= 60e3 && m.t - prev.t <= 3600e3) p.doubles++;
      prev = m;
      if (m.voice) p.voice++;
      if (m.kind === 'sticker') p.stickers++; else if (m.kind === 'gif') p.gifs++;
      if (m.media) { p.media++; continue; }
      if (m.deleted) continue;
      const t = m.text;
      const em = emojisOf(t);
      p.emojis += em.length; ma.em += em.length;
      for (const e of em) {
        const k = e.replace(/\uFE0F/g, '');
        if (!emojiShow.has(k) || e.includes('\uFE0F')) emojiShow.set(k, e);
        emojiCount.set(k, (emojiCount.get(k) || 0) + 1);
        const mm = monthEmoji[m.mo - 1]; mm.set(k, (mm.get(k) || 0) + 1);
      }
      const laughs = (t.match(LAUGH_RE) || []).length + (t.match(LAUGH_EMOJI_RE) || []).length;
      p.laughs += laughs; totalLaughs += laughs; ma.laughs += laughs;
      p.sorry += (t.match(SORRY_RE) || []).length;
      p.love += (t.match(LOVE_RE) || []).length;
      const words = t.toLowerCase().replace(/https?:\/\/\S+/g, ' ').match(/[\p{L}][\p{L}']*/gu) || [];
      p.words += words.length;
      for (let i = 0; i + 1 < words.length; i++) {
        const a = words[i], b = words[i + 1];
        if (a.length < 2 || b.length < 2 || a === b || nameParts.has(a) || nameParts.has(b)) continue;
        if ((STOP.has(a) || a.length < 3) && (STOP.has(b) || b.length < 3)) continue;
        if (/^(?:ha)+h*$|^(?:he)+$|^lo+l+$|^lmf?ao+$/.test(a + b)) continue;
        const k = a + ' ' + b; phraseCount.set(k, (phraseCount.get(k) || 0) + 1);
      }
      for (const w of words) {
        if (w.length < 3 || STOP.has(w) || nameParts.has(w) || /^(.)\1+$/.test(w)) continue;
        if (/^(?:ha)+h*$|^(?:he)+$|^lo+l+$|^lmf?ao+$/.test(w)) continue;
        wordCount.set(w, (wordCount.get(w) || 0) + 1);
        p.wordMap.set(w, (p.wordMap.get(w) || 0) + 1);
      }
    }
    const list = [...people.values()].sort((a, b) => b.count - a.count);
    for (const p of list) {
      p.medianReply = median(p.replies); p.share = msgs.length ? p.count / msgs.length : 0; delete p.replies;
      // signature word: used a lot by this person, and more by them than by everyone else
      let sig = null, best = 0;
      for (const [w, c] of p.wordMap) {
        if (c < 5) continue;
        const score = c * (c / (wordCount.get(w) || c));
        if (score > best) { best = score; sig = w; }
      }
      p.signature = sig; p.signatureCount = sig ? p.wordMap.get(sig) : 0;
      delete p.wordMap;
    }

    // streaks
    const days = [...new Set(msgs.map(dayNum))].sort((a, b) => a - b);
    let best = days.length ? 1 : 0, run = best;
    for (let i = 1; i < days.length; i++) { run = days[i] === days[i - 1] + 1 ? run + 1 : 1; if (run > best) best = run; }
    let busiest = null;
    for (const [k, v] of dayCount) if (!busiest || v > busiest.count) busiest = { key: k, count: v };
    if (busiest) busiest.date = new Date(Math.floor(busiest.key / 10000), Math.floor(busiest.key / 100) % 100 - 1, busiest.key % 100);
    const peakHour = hourCount.indexOf(Math.max(...hourCount));
    const late = list.reduce((s, p) => s + p.late, 0);
    const voice = list.reduce((s, p) => s + p.voice, 0);
    const stickers = list.reduce((s, p) => s + p.stickers, 0), gifs = list.reduce((s, p) => s + p.gifs, 0);
    const allReplies = list.map(p => p.medianReply).filter(v => v != null);

    const s = {
      year, total: msgs.length, people: list, isGroup: list.length > 2,
      activeDays: days.length, streak: best, busiest, peakHour,
      lateShare: msgs.length ? late / msgs.length : 0, late, voice, stickers, gifs, laughs: totalLaughs,
      medianReply: median(allReplies),
      topEmojis: top(emojiCount, 5).map(([k, v]) => [emojiShow.get(k) || k, v]), topWords: top(wordCount, 8),
      first: msgs[0] || null, last: msgs[msgs.length - 1] || null,
      funniest: funniest(msgs),
      emojiMonths: monthEmoji.map(mp => {
        // the emoji this month used unusually often, so the months don't all show the same one
        let mt = 0; for (const v of mp.values()) mt += v;
        let all = 0; for (const v of emojiCount.values()) all += v;
        let pick = null, score = 0;
        const topAll = top(emojiCount, 1)[0];
        const others = [...mp].some(([k, c]) => c >= 2 && (!topAll || k !== topAll[0]));
        for (const [k, c] of mp) { if (c < 2 || (others && topAll && k === topAll[0])) continue; const sc = c * (c / mt) / (emojiCount.get(k) / all); if (sc > score) { score = sc; pick = [k, c]; } }
        return pick ? [emojiShow.get(pick[0]) || pick[0], pick[1]] : null;
      })
    };
    // inside jokes: two-word phrases this chat keeps repeating
    const usedW = new Set();
    s.phrases = [...phraseCount].filter(([k, c]) => c >= 3).sort((a, b) => b[1] * b[0].length - a[1] * a[0].length)
      .filter(([k]) => { const ws = k.split(' '); if (ws.some(w => usedW.has(w))) return false; ws.forEach(w => usedW.add(w)); return true; }).slice(0, 3);
    // ghosting report: the longest silence and who broke it
    s.ghost = ghost && ghost.gap >= 6 * 3600e3 ? { days: ghost.gap / 864e5, before: ghost.before, breaker: ghost.breaker, at: ghost.at, text: ghost.text } : null;
    // then vs now: the first and the latest busy month
    const busyMonths = [...monthAgg.values()].filter(x => x.n >= 15).sort((a, b) => a.mk - b.mk);
    const mstat = x => ({ y: Math.floor(x.mk / 12), mo: x.mk % 12, n: x.n, perDay: x.n / x.days.size, emoji: x.em / x.n, laughs: x.laughs / x.n, reply: median(x.replies) });
    s.thenNow = busyMonths.length >= 2 ? { then: mstat(busyMonths[0]), now: mstat(busyMonths[busyMonths.length - 1]) } : null;
    s.vibe = s.isGroup ? groupVibe(s) : duoVibe(s);
    s.awards = s.isGroup ? awards(s) : [];
    s.finale = finale(s);
    s.traits = traits(s);
    return s;
  }


  // Messages that made someone else laugh: laughs in the next few replies from other people, plus laugh reactions.
  const LAUGH_REACT = /[\u{1F602}\u{1F923}\u{1F480}\u{1F62D}]/u;
  function laughScore(t) {
    return Math.min(3, (t.match(LAUGH_RE) || []).length + (t.match(LAUGH_EMOJI_RE) || []).length);
  }
  function funniest(msgs, n = 6) {
    const out = [];
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (m.media || m.deleted) continue;
      const t = m.text.trim();
      if (t.length < 6 || t.length > 140 || /https?:\/\//.test(t) || t.includes('\n')) continue;
      const core = t.replace(LAUGH_RE, '').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/[^\p{L}\p{N}]+/gu, '');
      if (core.length < 4) continue;
      let score = 0;
      for (let j = i + 1; j < msgs.length && j <= i + 4; j++) {
        const r = msgs[j];
        if (r.t - m.t > 10 * 60e3) break;
        if (r.sender === m.sender || r.media) continue;
        score += laughScore(r.text);
      }
      if (m.reactions) for (const re of m.reactions) if (LAUGH_REACT.test(re)) score += 2;
      if (score >= 2) out.push({ text: t, sender: m.sender, y: m.y, mo: m.mo, d: m.d, score, t: m.t });
    }
    out.sort((a, b) => b.score - a.score || b.t - a.t);
    const seen = new Set(), picked = [];
    for (const f of out) { const k = f.text.toLowerCase(); if (seen.has(k)) continue; seen.add(k); picked.push(f); if (picked.length >= n) break; }
    return picked;
  }

  // Instagram "Download your information" JSON. Text arrives as UTF-8 bytes stored in a latin-1 string.
  function fixIg(s) {
    if (typeof s !== 'string') return '';
    try { return new TextDecoder('utf-8').decode(Uint8Array.from(s, c => c.charCodeAt(0) & 255)); } catch (e) { return s; }
  }
  const IG_SYSTEM = /^(?:liked a message|reacted .{1,8} to your message|.{0,60} sent an attachment\.|you sent an attachment\.|.{0,60} shared a story\.?|.{0,60} started a video chat|.{0,60} started an audio call|.{0,60} missed (?:a|an) (?:video|audio) (?:chat|call)|the (?:video|audio) chat ended|you changed .*|.{0,60} changed the group .*|.{0,60} named the group .*)$/i;
  function igTitle(json) { return fixIg(json && json.title) || ''; }
  function parseInstagram(jsons) {
    const list = Array.isArray(jsons) ? jsons : [jsons];
    const msgs = [];
    for (const j of list) {
      for (const r of (j && j.messages) || []) {
        if (!r || !r.sender_name || !r.timestamp_ms) continue;
        const dt = new Date(r.timestamp_ms);
        const text = fixIg(r.content || '');
        const hasMedia = !!(r.photos || r.videos || r.gifs || r.sticker || r.share || r.audio_files || r.files);
        const m = {
          y: dt.getFullYear(), mo: dt.getMonth() + 1, d: dt.getDate(), h: dt.getHours(), mi: dt.getMinutes(),
          t: r.timestamp_ms, sender: fixIg(r.sender_name), text,
          media: hasMedia && !text ? true : (r.share ? true : false), voice: !!r.audio_files, deleted: !!r.is_unsent,
          reactions: (r.reactions || []).map(x => fixIg(x.reaction))
        };
        if (r.sticker) { m.kind = 'sticker'; m.kref = String(r.sticker.uri || ''); }
        else if (r.gifs && r.gifs.length) { m.kind = 'gif'; m.kref = String(r.gifs[0].uri || ''); }
        if (!m.media && IG_SYSTEM.test(text)) continue;
        if (!text && !hasMedia) continue;
        if (hasMedia && !text) m.media = true;
        msgs.push(m);
      }
    }
    msgs.sort((a, b) => a.t - b.t);
    return msgs;
  }

  function duoVibe(s) {
    const [a, b] = s.people;
    const per100 = s.total ? s.laughs / s.total * 100 : 0;
    const rules = [
      [s.lateShare >= 0.2, 'The 2am Philosophers', 'Your best conversations happen while everyone else is asleep.'],
      [s.streak >= 60, 'Never Left on Read', `You talked ${s.streak} days in a row. Unbreakable.`],
      [s.medianReply != null && s.medianReply <= 60, 'Speed-Texting Soulmates', 'Replies so fast you might be sharing one phone.'],
      [a && b && a.share >= 0.65, 'The Storyteller & The Listener', `${a ? a.name.split(' ')[0] : ''} narrates, ${b ? b.name.split(' ')[0] : ''} reacts. It works.`],
      [per100 >= 8, 'Professional Gigglers', `${s.laughs.toLocaleString('en-IN')} laughs. Someone get you two a stage.`],
      [s.voice >= 200, 'Podcast Co-Hosts', `${s.voice} voice notes. Typing is for other people.`],
      [true, 'The Comfort Chat', 'Steady, easy, always there. The chat that feels like home.']
    ];
    const r = rules.find(x => x[0]);
    return { title: r[1], line: r[2] };
  }

  function groupVibe(s) {
    const per100 = s.total ? s.laughs / s.total * 100 : 0;
    const perDay = s.activeDays ? s.total / s.activeDays : 0;
    const rules = [
      [s.lateShare >= 0.18, 'The Chaos Council', 'Meetings held nightly, after midnight, no agenda.'],
      [per100 >= 8, 'The Meme Exchange', `${plural(s.laughs, 'laugh')} traded on the open market.`],
      [perDay >= 80, 'The Group That Never Sleeps', `About ${Math.round(perDay)} messages on every active day.`],
      [perDay < 10, 'The Silent Readers', 'Everyone reads. Almost nobody types. Respect.'],
      [true, 'The Group That Actually Talks', 'Not dead, not chaos. A rare, healthy group chat.']
    ];
    const r = rules.find(x => x[0]);
    return { title: r[1], line: r[2] };
  }

  function awards(s) {
    const ppl = s.people;
    const pick = (fn, min = 0) => { let best = null; for (const p of ppl) { const v = fn(p); if (v > min && (!best || v > best.v)) best = { p, v }; } return best; };
    const out = [];
    const add = (title, b, fmt) => { if (b) out.push({ title, name: b.p.name, detail: fmt(b.v) }); };
    add('Main Character', pick(p => p.count), v => plural(v, 'message'));
    add('Conversation Starter', pick(p => p.starts), v => `started ${plural(v, 'chat')}`);
    add('Night Owl', pick(p => p.late), v => `${plural(v, 'message')} after midnight`);
    add('Emoji Overlord', pick(p => p.count >= 20 ? p.emojis / p.count : 0), v => `${v.toFixed(1)} emojis per message`);
    add('Podcast Host', pick(p => p.voice), v => plural(v, 'voice note'));
    add('Sorry Machine', pick(p => p.sorry), v => `said sorry ${plural(v, 'time')}`);
    const lurker = [...ppl].filter(p => p.count > 0).sort((a, b) => a.count - b.count)[0];
    if (lurker && ppl.length > 3) out.push({ title: 'Certified Lurker', name: lurker.name, detail: `only ${plural(lurker.count, 'message')}` });
    return out.slice(0, 6);
  }

  // Award-show finale: works for duos and groups. Each category goes to whoever leads it.
  function finale(s) {
    const ppl = s.people.filter(p => p.count >= 5);
    if (!ppl.length) return [];
    const best = (fn, min = 0) => { let b = null; for (const p of ppl) { const v = fn(p); if (v != null && v > min && (!b || v > b.v)) b = { p, v }; } return b; };
    const out = [];
    const add = (title, b, fmt) => { if (b) out.push({ title, name: b.p.name, detail: fmt(b.v) }); };
    add('Most likely to leave you on read', best(p => p.medianReply), v => `takes ~${v < 3600 ? Math.round(v / 60) + ' min' : (v / 3600).toFixed(1) + ' hr'} to reply`);
    add('Double-text champion', best(p => p.doubles), v => `${plural(v, 'double text')}`);
    add('Voice note criminal', best(p => p.voice), v => plural(v, 'voice note'));
    add('The novelist', best(p => p.count >= 20 ? p.words / p.count : 0, 4), v => `${v.toFixed(1)} words a message`);
    add('Emoji overlord', best(p => p.count >= 20 ? p.emojis / p.count : 0, .05), v => `${v.toFixed(1)} emojis a message`);
    add('Night shift worker', best(p => p.late), v => `${plural(v, 'message')} after midnight`);
    add('Sorry machine', best(p => p.sorry, 2), v => `said sorry ${plural(v, 'time')}`);
    add('Love bomber', best(p => p.love, 2), v => `${plural(v, 'love you')}`);
    add('Conversation starter', best(p => p.starts), v => `started ${plural(v, 'chat')}`);
    return out.slice(0, 6);
  }

  // Short personality tags for the chat type card.
  function traits(s) {
    const t = [];
    const emo = s.people.reduce((a, p) => a + p.emojis, 0) / (s.total || 1);
    if (s.lateShare >= 0.12) t.push('🦉 night owls');
    if (emo >= 0.4) t.push('😂 emoji addicts');
    if (s.laughs / (s.total || 1) >= 0.08) t.push('🤭 giggle machines');
    if (s.medianReply != null && s.medianReply <= 120) t.push('⚡ speed texters');
    if (s.voice >= 50) t.push('🎙️ voice note people');
    if (s.streak >= 21) t.push('🔥 never miss a day');
    if (s.people.some(p => p.love >= 10)) t.push('❤️ soft hearts');
    if (t.length < 3) t.push('💬 professional yappers');
    if (t.length < 3) t.push('🫶 ride or die');
    return t.slice(0, 3);
  }

  // Deterministic sample chat (fictional people) for the demo button.
  function sampleChat() {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const A = 'Riya', B = 'Kabir';
    const linesA = ['did you eat?', 'omg the canteen samosa was elite today 😭', 'hahaha stop', 'call me when free', 'sorry i slept off', 'i miss bangalore rain 🌧️', 'send the notes pls 🙏', 'LMAO', 'wait what', 'okay but hear me out', 'love you yaar ❤️', 'exam tomorrow and i know nothing 💀', 'haha you are so dumb', 'where are you', 'coffee?? ☕', 'i tried to make maggi and set off the fire alarm', 'i waved back at someone who was not waving at me', 'the auto uncle asked if i am lost again'];
    const linesB = ['yes, maggi again 😂', 'hahaha', 'on my way', 'sorry sorry my bad', 'notes sent 📚', 'bro this assignment is cursed', 'lol', 'we should go to nandi hills', 'sleeping now gn 😴', 'tell me everything', 'dosa or biryani', '😂😂', 'u up?', 'ily too ❤️', 'that professor hates me', 'i walked into the wrong classroom and just stayed', 'prof called me by your name in class', 'my mom just liked my 2019 post'];
    let seed2 = 11;
    const SEASON = [['new year new me 🎆', 'resolution: sleep early 🎆'], ['kite day!! 🪁', 'my kite got stuck again 🪁'], ['exam szn 📚', 'pray for me 📚'], ['holi colours still on my face 🌈', 'happy holi 🌈'], ['mango season 🥭', 'aamras at home 🥭'], ['so hot today 🥵', 'ac or death 🥵'], ['rain rain rain ☔', 'monsoon vibes ☔'], ['happy friendship day 🫶', 'u r my person 🫶'], ['ganpati bappa 🐘', 'modak overload 🐘'], ['garba night 💃', 'navratri outfit check 💃'], ['happy diwali 🪔', 'crackers at 2am 🪔'], ['secret santa?? 🎄', 'christmas plans 🎄']];
    const out = [];
    const start = new Date(2026, 0, 1).getTime();
    let t = start;
    while (t < new Date(2026, 11, 8).getTime()) {
      const burst = 4 + Math.floor(rnd() * 18);
      let who = rnd() < 0.55 ? A : B;
      for (let i = 0; i < burst; i++) {
        t += (rnd() < 0.7 ? 20 + rnd() * 120 : 120 + rnd() * 900) * 1000;
        const d = new Date(t);
        const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0'), yy = String(d.getFullYear()).slice(2);
        let h = d.getHours(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
        const mi = String(d.getMinutes()).padStart(2, '0');
        const r = rnd();
        let text = r < 0.04 ? '<Media omitted>' : r < 0.06 ? 'audio omitted' : pick(who === A ? linesA : linesB);
        if (r >= 0.06 && (seed2 = (seed2 * 48271) % 2147483647) / 2147483647 < 0.07) text = SEASON[d.getMonth()][seed2 % SEASON[d.getMonth()].length];
        const textOut = text === 'audio omitted' ? '<Media omitted>' : text;
        out.push(`${dd}/${mm}/${yy}, ${h}:${mi} ${ap} - ${who}: ${textOut}`);
        if (rnd() < 0.55) who = who === A ? B : A;
      }
      const hour = new Date(t).getHours();
      t += (hour >= 1 && hour < 9 ? 6 : 2 + rnd() * 9) * 3600e3;
    }
    return out.join('\n');
  }

  return { parse, parseInstagram, igTitle, fixIg, stats, years, sampleChat, emojisOf, plural, funniest };
})();

if (typeof module !== 'undefined') module.exports = YapCore;
