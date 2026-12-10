// Builds the single-file page. Usage: node build.js
// Writes public/index.html (real payments) and demo/index.html (unlock without paying).
const fs = require('fs');
const path = require('path');

const core = fs.readFileSync(path.join(__dirname, 'src/core.js'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, 'src/page.html'), 'utf8');

// Edit these before deploying.
const base = {
  siteLabel: 'yap-report.vercel.app',   // the link shown on every card, e.g. your domain
  prices: { duo: 79, group: 149, stickers: 49, mode: 49, modesAll: 119, mstickers: 49, anim: 49, addons: 80 }   // display only; real prices are the Dodo products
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
