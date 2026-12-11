// Yap Report prices and plans. This is the one file to edit when prices change.
// Display prices come from here; the amount actually charged is the Dodo product's price,
// so when you change a price here, change the matching Dodo product too.
const FREE_RECAPS = 3;      // free recaps (one chat each) for every new account
const PASS_DAYS = 365;      // how long the Yap Pass lasts

const PLANS = {
  recap:       { price: 29,  product: 'recap',     label: 'One more recap (all cards + sticker pack)' },
  mode_gaming: { price: 29,  product: 'mode',      label: 'Arcade mode' },
  mode_custom: { price: 29,  product: 'mode',      label: 'Custom mode' },
  mode_scrap:  { price: 29,  product: 'mode',      label: 'Scrapbook mode' },
  mode_riso:   { price: 29,  product: 'mode',      label: 'Riso mode' },
  mode_zine:   { price: 29,  product: 'mode',      label: 'Studio Zine mode' },
  modes_all:   { price: 69,  product: 'modes_all', label: 'All 5 premium modes' },
  mstickers:   { price: 39,  product: 'mstickers', label: 'Mode-matched stickers' },
  anim:        { price: 39,  product: 'anim',      label: 'Animated card videos' },
  addons:      { price: 69,  product: 'addons',    label: 'Mode stickers + animated cards' },
  gift:        { price: 49,  product: 'gift',      label: 'One gift link' },
  poster:      { price: 49,  product: 'poster',    label: 'One poster' },
  pass:        { price: 299, product: 'pass',      label: 'Yap Pass: a year of unlimited chats, all modes, gift links and posters (not mode stickers or animated cards)' }
};

module.exports = { FREE_RECAPS, PASS_DAYS, PLANS };
