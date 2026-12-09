# Yap Report

Turns a WhatsApp chat export into 10 story-size recap cards: who texts more, emoji language, who starts conversations, reply speed (or group awards), after-midnight share, longest streak, words on repeat, laughs / sorrys / love-yous, and a duo or group type.

**The chat never leaves the user's phone.** Parsing and stats run in the browser. The only thing that touches your server is the payment (plan name, order ID, payment ID).

"Yap Report" is a working name. Don't call it "Wrapped" (that's Spotify's) and don't use the WhatsApp logo. Describing it as "for WhatsApp chat exports" is fine.

## What's in here

| Path | What it is |
| --- | --- |
| `src/core.js` | Parser + stats engine (pure JS, no DOM). Tested in `test/core.test.js`. |
| `src/page.html` | The page and the cards. `build.js` inlines `core.js` into it. |
| `build.js` | Writes `public/index.html` (real payments) and `demo/index.html` (unlocks without paying). Edit `siteLabel` and prices here. |
| `api/create-order.js` | Vercel function: creates a Razorpay order (₹49 duo, ₹99 group). |
| `api/verify.js` | Vercel function: checks Razorpay's payment signature before unlocking. |

## Run it

```
npm install      # only needed for local browser tests
npm test         # parser + stats tests
npm run build    # writes public/index.html and demo/index.html
```

Open `demo/index.html` in a browser and press "Try a sample chat".

## Go live on Vercel (about 30 minutes)

1. Put this folder on GitHub and import it in Vercel. `vercel.json` already sets the build command and output folder.
2. In `build.js`, set `siteLabel` to your real domain. It is printed on every card, which is your free advertising.
3. Create a Razorpay account. Use **test mode** keys first.
4. In Vercel → Settings → Environment Variables, add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
5. Deploy, upload a chat, press Unlock, and pay with a Razorpay test card. All 10 cards should unlock.
6. Switch to live keys once Razorpay activates your account. They will ask for KYC (PAN and bank details) and usually want Terms, Privacy, Refund and Contact pages on the site. Add those as simple pages in `public/`.

## Pricing in the code

- 3 cards free, with a PREVIEW ribbon and 2× resolution.
- ₹49 unlocks all 10 cards for a one-to-one chat; ₹99 for a group chat (3+ people). Saves are 1080×1920 with no ribbon, plus "Save all cards (.zip)".
- The unlock is remembered in that browser (localStorage). It's a ₹49 product, so that's fine for now.

## Known limits

- **Voice notes:** Android "Without media" exports write every attachment as `<Media omitted>`, so voice notes can only be told apart in iPhone exports. The "Podcast Host" award and voice counts mostly come from iPhone chats.
- **Date formats tested:** Android 12h and 24h (`dd/mm/yy`), US (`m/d/yy, h:mm AM`), iPhone brackets (`[dd/mm/yy, h:mm:ss PM]`), dotted (`dd.mm.yy`). When day and month are ambiguous it assumes day first (India). Test with 10+ real exports from different phones before launch, and add any new format to `test/core.test.js`.
- **Fonts:** the cards use the phone's own bold system font, so the saved PNG always matches what the user saw.
- **Big chats:** parsing runs on the main thread. Chats of a few hundred thousand messages work but pause for a second or two. Move `YapCore.parse` into a Web Worker if that becomes a complaint.

## Launch checklist (by 28 Dec)

- [ ] Real domain in `siteLabel`
- [ ] Razorpay live keys + policy pages
- [ ] Test with 10 real exports (Android + iPhone, duo + group)
- [ ] 3 reels using the sample chat or friends' chats (with permission)
