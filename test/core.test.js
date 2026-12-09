const assert = require('assert');
const Y = require('../src/core.js');

const cases = {
  androidIndia12h: `12/03/26, 11:58 pm - Riya: hello 😂😂
12/03/26, 11:59 pm - Kabir: hahaha hi
second line of kabir
13/03/26, 12:01 am - Riya: <Media omitted>
13/03/26, 12:05 am - Messages and calls are end-to-end encrypted. Only people in this chat can read them.
13/03/26, 12:06 am - Kabir: This message was deleted`,
  android24h: `31/12/2025, 23:59 - Riya: last one of the year
01/01/2026, 00:00 - Kabir: happy new year ❤️❤️
01/01/2026, 09:15 - Riya: sorry slept 😴`,
  androidUS: `3/14/26, 9:05 AM - Sam: pi day
3/14/26, 9:07 AM - Alex: lol`,
  iosBracket: `[14/03/26, 9:05:12 PM] Riya: hi
‎[14/03/26, 9:06:00 PM] ~ Kabir Rao: ‎image omitted
[14/03/26, 9:06:30 PM] Riya: ‎audio omitted
[14/03/26, 9:07:30 PM] Kabir Rao: ok <This message was edited>`,
  dotted: `14.03.26, 21:05 - Riya: hi
14.03.26, 21:06 - Kabir: yo`,
};

let m = Y.parse(cases.androidIndia12h);
assert.strictEqual(m.length, 4, 'android 12h count');
assert.strictEqual(m[0].h, 23); assert.strictEqual(m[0].d, 12); assert.strictEqual(m[0].mo, 3);
assert.strictEqual(m[1].text, 'hahaha hi\nsecond line of kabir');
assert.strictEqual(m[2].h, 0); assert.ok(m[2].media); assert.ok(m[3].deleted);

m = Y.parse(cases.android24h);
assert.strictEqual(m.length, 3); assert.strictEqual(m[0].y, 2025); assert.strictEqual(m[1].h, 0);
assert.deepStrictEqual(Y.years(m), [2026, 2025]);

m = Y.parse(cases.androidUS);
assert.strictEqual(m[0].mo, 3); assert.strictEqual(m[0].d, 14); assert.strictEqual(m[0].h, 9);

m = Y.parse(cases.iosBracket);
assert.strictEqual(m.length, 4, 'ios count');
assert.strictEqual(m[1].sender, 'Kabir Rao'); assert.ok(m[1].media); assert.ok(m[2].voice); assert.strictEqual(m[3].text, 'ok');
assert.strictEqual(m[0].h, 21);

m = Y.parse(cases.dotted);
assert.strictEqual(m.length, 2); assert.strictEqual(m[1].mi, 6);

// stats on sample
const sample = Y.parse(Y.sampleChat());
assert.ok(sample.length > 2000, 'sample size ' + sample.length);
const s = Y.stats(sample, 2026);
assert.strictEqual(s.people.length, 2);
assert.ok(s.topEmojis.length >= 3);
assert.ok(s.topWords.length >= 5);
assert.ok(s.streak > 0 && s.activeDays > 0 && s.busiest);
console.log('total', s.total, 'days', s.activeDays, 'streak', s.streak, 'late', s.lateShare.toFixed(2), 'reply', s.medianReply, 'laughs', s.laughs, 'voice', s.voice);
console.log('people', s.people.map(p => [p.name, p.count, p.starts, p.medianReply, p.sorry, p.love]));
console.log('emoji', s.topEmojis, 'words', s.topWords, 'vibe', s.vibe);

// group
const g = Y.parse(`01/02/26, 10:00 - A: hi
01/02/26, 10:01 - B: hey 😂
01/02/26, 10:02 - C: sorry late
01/02/26, 10:03 - D: lol
01/02/26, 23:50 - A: ok`);
const gs = Y.stats(g, 2026);
assert.ok(gs.isGroup); assert.ok(gs.awards.length >= 3);
console.log('group', gs.vibe, gs.awards);
console.log('ALL TESTS PASSED');

// ---- Instagram export ----
const enc = s => Array.from(new TextEncoder().encode(s), b => String.fromCharCode(b)).join('');
const ig = {
  participants: [{ name: 'Riya' }, { name: 'Kabir' }],
  title: enc('Kabir ✨'),
  messages: [
    { sender_name: 'Kabir', timestamp_ms: Date.UTC(2026, 2, 1, 10, 4), content: enc('hahaha 😂😂') },
    { sender_name: 'Riya', timestamp_ms: Date.UTC(2026, 2, 1, 10, 3), content: enc('i fell asleep in the library and the guard locked me in'), reactions: [{ reaction: enc('😂'), actor: 'Kabir' }] },
    { sender_name: 'Riya', timestamp_ms: Date.UTC(2026, 2, 1, 10, 5), content: 'Liked a message' },
    { sender_name: 'Kabir', timestamp_ms: Date.UTC(2026, 2, 1, 10, 6), photos: [{ uri: 'x.jpg' }] },
    { sender_name: 'Kabir', timestamp_ms: Date.UTC(2026, 2, 1, 10, 7), audio_files: [{ uri: 'a.mp4' }] }
  ]
};
assert.strictEqual(Y.igTitle(ig), 'Kabir ✨');
const im = Y.parseInstagram([ig]);
assert.strictEqual(im.length, 4, 'ig count (system msg dropped) ' + im.length);
assert.strictEqual(im[0].sender, 'Riya'); assert.ok(im[1].text.includes('😂'));
assert.ok(im[2].media); assert.ok(im[3].voice);
const fun = Y.funniest(im);
assert.ok(fun.length === 1 && fun[0].text.startsWith('i fell asleep'), 'funniest ig');
const sf = Y.stats(Y.parse(Y.sampleChat()), 2026);
assert.ok(sf.funniest.length >= 3, 'sample funniest ' + sf.funniest.length);
console.log('funniest', sf.funniest.slice(0, 3).map(f => [f.sender, f.text, f.score]));
console.log('signatures', sf.people.map(p => [p.name, p.signature, p.signatureCount]));
console.log('IG TESTS PASSED');
