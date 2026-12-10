// Builds the single-file page. Usage: node build.js
// Writes public/index.html (real payments) and demo/index.html (unlock without paying).
const fs = require('fs');
const path = require('path');

const core = fs.readFileSync(path.join(__dirname, 'src/core.js'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, 'src/page.html'), 'utf8');

// Prices and plans live in api/_plans.js (shared with the server).
const { FREE_RECAPS, PLANS } = require('./api/_plans.js');
const price = k => PLANS[k].price;
const base = {
  siteLabel: 'yap-report.vercel.app',   // the link shown on every card, e.g. your domain
  // display only; the amount charged is the Dodo product's price
  prices: { free: FREE_RECAPS, recap: price('recap'), mode: price('mode_gaming'), modesAll: price('modes_all'), mstickers: price('mstickers'), anim: price('anim'), addons: price('addons'), gift: price('gift'), poster: price('poster'), pass: price('pass') },
  plans: Object.fromEntries(Object.entries(PLANS).map(([k, v]) => [k, v.price])),
  // Supabase project URL and its public (anon / publishable) key. Safe in the page by design;
  // the database itself only accepts the secret key, which stays on the server.
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseKey: process.env.SUPABASE_ANON_KEY || ''
};

function build(demo, outFile) {
  const config = `const CONFIG = ${JSON.stringify({ ...base, demo }, null, 2)};`;
  const html = page.replace('/*__CORE__*/', () => core).replace('/*__CONFIG__*/', () => config);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, html);
  console.log('wrote', outFile, (html.length / 1024).toFixed(1) + ' KB');
}

build(false, path.join(__dirname, 'public/index.html'));
build(true, path.join(__dirname, 'demo/index.html'));
