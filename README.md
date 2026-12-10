# Yap Report

Turns a WhatsApp or Instagram chat export into a tap-through story of recap cards (who yaps more, emoji language, who texts first, reply speed or group awards, after-midnight share, most dramatic day and streak, words on repeat, funniest moment, duo or group type) plus a sticker sheet made from the chat's funniest moments and stats.

**The chat never leaves the user's phone.** Parsing and stats run in the browser. The server only knows the user's email, what they bought, and one-way hashes of chats they unlocked.

"Yap Report" is a working name. Don't call it "Wrapped" (that's Spotify's) and don't use the WhatsApp logo. Describing it as "for WhatsApp chat exports" is fine.

## What's in here

| Path | What it is |
| --- | --- |
| `src/core.js` | Parser + stats engine (pure JS, no DOM). Tested in `test/core.test.js`. |
| `src/page.html` | The page and the cards. `build.js` inlines `core.js` into it. |
| `build.js` | Writes `public/index.html` (real payments) and `demo/index.html` (everything unlocked, no account). Reads prices from `api/_plans.js` and the Supabase URL + public key from env vars. |
| `api/_plans.js` | **All prices and plans in one place** (free recaps, per-item prices, Yap Pass length). Shared by the page and the server. |
| `api/_lib.js` | Shared server helpers: checks the Supabase sign-in, reads/writes purchases, works out what a user owns. |
| `api/me.js` | What the signed-in user owns: plan, pass expiry, modes, add-ons, recaps / gifts / posters left. |
| `api/use.js` | Spends a recap, gift or poster credit. Recaps are keyed by a hash of the chat, so reopening a chat is free. |
| `api/checkout.js` | Starts a Dodo checkout for a signed-in user and records it as pending. |
| `api/confirm.js` | After checkout, asks Dodo if it was paid and records it. |
| `api/webhook.js` | Dodo webhook (Standard Webhooks signature). Records payments even if the buyer closes the tab. |
| `supabase-schema.sql` | The database: `purchases`, `uses`, and a `customers` view showing who pays for what and until when. |

## Run it

```
npm install      # only needed for local browser tests
npm test         # parser + stats tests
npm run build    # writes public/index.html and demo/index.html
```

Open `demo/index.html` in a browser and press "Try a sample chat".

## Accounts and payments

Live site: https://yap-report.vercel.app (Vercel redeploys on every push to `main`).

**What is stored:** Supabase keeps the user's email (login). Our tables keep only purchases (plan, paid date, Yap Pass end date) and one-way hashes of unlocked chats. Chat text never reaches the server. Gift and leaderboard links carry their data after the `#` in the link, which browsers never send to servers.

### Supabase (login + database)
1. Create a project (region Mumbai). In SQL Editor, run `supabase-schema.sql`.
2. Authentication → URL Configuration: Site URL `https://yap-report.vercel.app`, and add it to Redirect URLs.
3. Authentication → Emails → "Magic Link" template: include `{{ .Token }}` so people get a 6-digit code.
4. Authentication → Emails → SMTP: add your own sender (for example Gmail with an app password). Supabase's built-in sender only mails your own team.
5. Authentication → Sign In / Providers → Google: paste a Google OAuth client ID and secret (Google Cloud console, OAuth client of type "Web", redirect URI `https://<project>.supabase.co/auth/v1/callback`).

### Vercel environment variables
- `SUPABASE_URL`: `https://<project>.supabase.co`
- `SUPABASE_ANON_KEY`: the public anon / publishable key (it goes into the page; that is how Supabase is meant to work)
- `SUPABASE_SERVICE_KEY`: the secret / service_role key (server only, never in the page)
- `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_ENVIRONMENT` (`test_mode` or `live_mode`)
- `DODO_PRODUCTS`: JSON of Dodo product IDs, keys `recap, mode, modes_all, mstickers, anim, addons, gift, poster, pass`
- `DODO_WEBHOOK_SECRET`: from Dodo → Developer → Webhooks, endpoint `https://yap-report.vercel.app/api/webhook`, event `payment.succeeded` (and `payment.failed`)

### Seeing your customers
Supabase → SQL Editor → `select * from public.customers order by signed_up desc;` shows each email, what they bought, and whether their Yap Pass is active and until when.

## Pricing (edit `api/_plans.js`, then the matching Dodo product)

- Free without an account: sample chat in full, first 3 cards of your own chat, all free modes.
- Free account: 3 recaps (one chat each: every card + the regular sticker pack), plus the account-only cards: compatibility or "most likely to…", inside jokes, ghosting report, then vs now, roast my friend, the limited seasonal look, and group leaderboard links.
- One more recap ₹29 · one premium mode ₹29 or all three ₹69 · mode stickers ₹39 · animated cards ₹39 · both ₹69 · gift link ₹49 · A3 poster ₹49. One-time, kept on the account.
- Yap Pass ₹299 for 365 days: unlimited chats, all premium modes, gift links and posters. Mode stickers and animated cards are NOT included (sold separately). Buying again while active adds another year.

## Known limits

- **Voice notes:** Android "Without media" exports write every attachment as `<Media omitted>`, so voice notes can only be told apart in iPhone exports. The "Podcast Host" award and voice counts mostly come from iPhone chats.
- **Date formats tested:** Android 12h and 24h (`dd/mm/yy`), US (`m/d/yy, h:mm AM`), iPhone brackets (`[dd/mm/yy, h:mm:ss PM]`), dotted (`dd.mm.yy`). When day and month are ambiguous it assumes day first (India). Test with 10+ real exports from different phones before launch, and add any new format to `test/core.test.js`.
- **Fonts:** the cards use the phone's own bold system font, so the saved PNG always matches what the user saw.
- **Big chats:** parsing runs on the main thread. Chats of a few hundred thousand messages work but pause for a second or two. Move `YapCore.parse` into a Web Worker if that becomes a complaint.

## Launch checklist (by 28 Dec)

- [ ] Dodo live key + products (`DODO_PRODUCTS` with live IDs), `DODO_PAYMENTS_ENVIRONMENT=live_mode`, live webhook secret
- [ ] Supabase: Google sign-in and your own email sender
- [ ] Contact / Privacy / Terms / Refund pages
- [ ] Test with 10 real exports (Android + iPhone, duo + group)
- [ ] 3 reels using the sample chat or friends' chats (with permission)
