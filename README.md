# Yap Report

Turns a WhatsApp chat export into 10 story-size recap cards: who texts more, emoji language, who starts conversations, reply speed (or group awards), after-midnight share, longest streak, words on repeat, laughs / sorrys / love-yous, and a duo or group type.

**The chat never leaves the user's phone.** Parsing and stats run in the browser. The only thing that touches your server is the payment (plan name and Dodo checkout session ID).

"Yap Report" is a working name. Don't call it "Wrapped" (that's Spotify's) and don't use the WhatsApp logo. Describing it as "for WhatsApp chat exports" is fine.

## What's in here

| Path | What it is |
| --- | --- |
| `src/core.js` | Parser + stats engine (pure JS, no DOM). Tested in `test/core.test.js`. |
| `src/page.html` | The page and the cards. `build.js` inlines `core.js` into it. |
| `build.js` | Writes `public/index.html` (real payments) and `demo/index.html` (unlocks without paying). Edit `siteLabel` and prices here. |
| `api/checkout.js` | Vercel function: starts a Dodo Payments checkout for the duo (₹79) or group (₹149) product. |
| `api/confirm.js` | Vercel function: asks Dodo whether that checkout was paid before unlocking. |

## Run it

```
npm install      # only needed for local browser tests
npm test         # parser + stats tests
npm run build    # writes public/index.html and demo/index.html
```

Open `demo/index.html` in a browser and press "Try a sample chat".

## Payments (Dodo Payments)

Live site: https://yap-report.vercel.app (Vercel redeploys on every push to `main`).

1. In Dodo Payments, create two **one-time** products priced in INR: "Yap Report pack" at ₹79 and "Yap Report group pack" at ₹149. Copy both product IDs (`pdt_…`).
2. Under Developer → API Keys, create an API key. Use **test mode** first.
3. In Vercel → yap-report → Settings → Environment Variables, add:
   - `DODO_PAYMENTS_API_KEY`: the API key
   - `DODO_PRODUCT_DUO`: the ₹79 product ID
   - `DODO_PRODUCT_GROUP`: the ₹149 product ID
   - `DODO_PAYMENTS_ENVIRONMENT`: `test_mode` (change to `live_mode` with a live key when you launch)
4. Redeploy (Deployments → ⋯ → Redeploy), then test the unlock with a Dodo test payment.

How the unlock works: the page saves the chat in the buyer's own browser (IndexedDB), sends them to Dodo's checkout, and on return asks `/api/confirm` whether the session's `payment_status` is `succeeded`. Then it restores the chat and unlocks all 10 cards. The chat is never sent anywhere.

## Pricing in the code

- 3 cards free, with a PREVIEW ribbon and 2× resolution.
- ₹79 unlocks all 10 cards for a one-to-one chat; ₹149 for a group chat (3+ people). Saves are 1080×1920 with no ribbon, plus "Save all cards (.zip)".
- The unlock is remembered in that browser (localStorage). Fine for a ₹79 product; one purchase unlocks that browser.

## Known limits

- **Voice notes:** Android "Without media" exports write every attachment as `<Media omitted>`, so voice notes can only be told apart in iPhone exports. The "Podcast Host" award and voice counts mostly come from iPhone chats.
- **Date formats tested:** Android 12h and 24h (`dd/mm/yy`), US (`m/d/yy, h:mm AM`), iPhone brackets (`[dd/mm/yy, h:mm:ss PM]`), dotted (`dd.mm.yy`). When day and month are ambiguous it assumes day first (India). Test with 10+ real exports from different phones before launch, and add any new format to `test/core.test.js`.
- **Fonts:** the cards use the phone's own bold system font, so the saved PNG always matches what the user saw.
- **Big chats:** parsing runs on the main thread. Chats of a few hundred thousand messages work but pause for a second or two. Move `YapCore.parse` into a Web Worker if that becomes a complaint.

## Launch checklist (by 28 Dec)

- [ ] Dodo live key + products, `DODO_PAYMENTS_ENVIRONMENT=live_mode`
- [ ] Contact / Privacy / Terms / Refund pages
- [ ] Test with 10 real exports (Android + iPhone, duo + group)
- [ ] 3 reels using the sample chat or friends' chats (with permission)
