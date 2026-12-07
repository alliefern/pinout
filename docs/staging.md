# Staging, testing and going live

How to try Gone Shipping's apps somewhere private, with fake AI and fake money, and how to switch on the real things later without surprises.

The short version: **staging is a separate Supabase project, a Vercel preview, mock AI and Stripe Test Mode.** Nothing on staging can spend real AI money or take a real payment, and nothing on it touches production data.

## 1. Run the tests

| Command | What it covers | Needs |
| --- | --- | --- |
| `npm test` | DNA, prompt rules, story validation and briefs, the prompt chat contract, mock AI, the fal provider against a fake fetch, the go-live switches (`test/ai-mode.test.mjs`), Stripe webhook decisions, wallet rules | Nothing. No network. |
| `npm run test:db` | Every migration on a throwaway Postgres: wallet, billing, characters, portraits, your own milestones, the chat counter, the two-spends race, webhook replay, generations finishing once | Local PostgreSQL 16 (`initdb`, `pg_ctl`, `psql`) |
| `npm run test:e2e` | The whole Character Builder flow in a real browser, in demo mode with mock AI. 17 steps: hidden from non-admins, the auto portrait, story questions, your own milestone, the prompt chat, `MOCK_FAIL_RATE=1` refunds, through to deleting the character. | A dev server with empty env, and Playwright (below) |

For the end-to-end run:

```bash
npm i --no-save playwright && npx playwright install chromium   # once per machine
npm run dev                                                      # terminal 1, with no .env.local
npm run test:e2e                                                 # terminal 2
```

Add `-- --mobile` for an iPhone-sized run, `-- --shots` to save a screenshot per step in `e2e/.out/`, and `E2E_BASE_URL=http://localhost:3100` if the server isn't on port 3000. Playwright isn't a dependency of the app on purpose: it would ride along in every deploy for nothing.

The end-to-end test runs in **demo mode** (everything in your browser's localStorage). It can't sign in to a real Supabase, because sign-in is Google or GitHub. The Supabase side gets the manual checklist in section 3.

## 2. Set up staging (once)

### Supabase: a separate project

Don't share a database with production. A staging bug that deletes rows should delete fake rows.

1. Create a new Supabase project, for example `gone-shipping-staging`.
2. In its SQL editor, run every file in `supabase/migrations/` **in order**, `0001` through `0021`. The migrations create the storage buckets too, including the private `studio` bucket.
3. Authentication > Providers: turn on Google and GitHub (test OAuth apps are fine). Authentication > URL Configuration: add your staging URL plus `/auth/callback`.
4. Make yourself admin after signing in once: `update public.profiles set is_admin = true where handle = 'your-handle';`

### Vercel: preview environment variables

In Vercel, Project Settings > Environment Variables, set these **for Preview only**:

| Variable | Staging value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | from the **staging** Supabase project |
| `AI_MODE` | `mock` (previews run mock whatever this says, but write it down anyway) |
| `MOCK_FAIL_RATE` | `0` normally. Set `1` to check refunds, then put it back. |
| `CRON_SECRET` | any long random string |
| `NSFW_PROVIDER` | `mock`. Sightengine can't scan the mock SVGs, so with it on, Drop to chat fails closed. |
| `BILLING_ENABLED` | `true` |
| `STRIPE_SECRET_KEY` | `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*` | from Stripe **Test Mode** (see `docs/billing-test-mode.md`) |

Leave `FAL_KEY`, `AI_DAILY_BUDGET_USD` and `BILLING_LIVE_ENABLED` **unset** on Preview. Character Builder has `status: "private"`: admins only, everywhere, and listed nowhere (no rail, arcade, roster label, prompt library link or Drop to chat). Admins open it from **/admin > Private apps**.

Things to know about previews:

- **They're behind Vercel's login** (Deployment Protection). Good for privacy. But Stripe can't log in, so its webhooks to a preview are blocked. Vercel's "Protection Bypass for Automation" gives you a secret that can go on the webhook URL. Check Vercel's docs for the exact parameter; it couldn't be verified from the build container.
- **Each deploy gets a new URL.** Use the branch's stable URL, or a staging domain, for OAuth redirects and the Stripe webhook.
- **Vercel cron only runs on production**, so the stuck-job sweeper never fires on a preview. That's fine: a job finishes or refunds whenever its owner's tab polls it. To test the sweeper by hand, `curl -H "Authorization: Bearer $CRON_SECRET" https://<preview>/api/apps/characters/sweep`.

## 3. The staging checklist (Supabase mode, by hand)

Sign in on the preview and check each one. Most also show up in the Supabase table editor.

- [ ] Signed in as a non-admin: `/apps/characters` says "No app on that pin", and nothing mentions the studio anywhere.
- [ ] As an admin, /admin > Private apps > open. The wallet shows 5 starter credits, and the studio header says **MOCK AI**.
- [ ] Create a character. You land on References, a reference portrait shoots itself (1 credit) and is filed there, locked. A second character is refused on the free plan.
- [ ] Edit DNA, Save DNA: a new portrait replaces the old one in References (1 credit); the old one stays in the Gallery.
- [ ] References: uploads are refused until you tick consent (the server checks too, not just the button). After uploading, the files are in the `studio` bucket under your user id, not in `attachments`.
- [ ] Answer the story questions, Generate storyline & prompts: 1 credit, the milestone count you picked, and a `timelines` row with the answers in `brief`.
- [ ] Add a milestone by hand: free, appended at the end.
- [ ] Prompt chat: a reply with prompts, Run prompt lands in the Gallery (1 credit). `studio_chat_usage` has a count for today and nothing you typed.
- [ ] Generate: 1 credit. A `generations` row goes from queued to running to succeeded, with `model_key = mock`. The image appears in the `studio` bucket.
- [ ] Set `MOCK_FAIL_RATE=1` and redeploy. Every generation fails, every credit comes back, and the ledger shows a refund per failure. Then set it back to `0`.
- [ ] A scene with kids in it is refused before any credit moves.
- [ ] No Drop to chat button anywhere while the studio is private (the drop route answers 404 too).
- [ ] Delete the character. Its rows **and** its files in the `studio` bucket are gone.
- [ ] Stripe Test Mode purchase with card `4242 4242 4242 4242` grants credits. Resending the same event from the Stripe dashboard grants nothing.
- [ ] Hit the sweeper with curl (section 2). It answers with counts, and a wrong secret gets a 404.

## 4. Going live

The studio is built to go live **privately first**: production, real AI, real money from your own fal and Anthropic accounts, but only admins can open it. Members see nothing until its `status` changes in code.

Real AI needs **all** of these, and missing any one means mock or a polite refusal, never a surprise bill:

- `AI_MODE` set to exactly `live`, on a non-preview deploy.
- `AI_DAILY_BUDGET_USD` set. It counts images, timelines and prompt chat messages, by estimate.
- `FAL_KEY` for images. Stories and the prompt chat use the existing `ANTHROPIC_API_KEY`.

Money needs `BILLING_ENABLED=true` **and** `BILLING_LIVE_ENABLED=true` **and** an `sk_live_` key.

### The models (checked December 7, 2026)

`src/apps/characters/models.ts` has the endpoints and prices, read off fal.ai's own pages that day:

- **Standard, 1 credit:** FLUX.2 klein 9B (`fal-ai/flux-2/klein/9b/edit` with references, `fal-ai/flux-2/klein/9b` without). About $0.01 per megapixel in and out, so a few cents a shot. FLUX's own safety checker is on.
- **Premium, 3 credits:** Nano Banana 2 (`fal-ai/nano-banana-2/edit`, `fal-ai/nano-banana-2`), Google's model through fal. $0.08 an image at 1K.
- **Stories and the prompt chat:** Claude, through the same helper as Sum up. A timeline is estimated at $0.10, a chat message at $0.02.

Jobs go through fal's queue: submit, then the status route polls until done. fal's image links are temporary, so finished images are copied into the private `studio` bucket straight away.

Prices change. Recheck fal's pages before raising credit prices or the budget.

### Before anything (Allie, in the vendor dashboards; the app can't do these)

1. **fal.ai:** create a key, load a modest balance, and set a spending limit and usage alerts.
2. **Anthropic Console:** a monthly spend limit on the key Gone Shipping already uses.
3. **Image scanning:** production's `NSFW_PROVIDER` is unset, which means uploads (chat and References) are **not really scanned** yet. Add Sightengine keys and set `NSFW_PROVIDER` before any member gets access. Admin-only testing is fine without.
4. **Stripe (later, for members):** account activated, live products and prices, a live webhook endpoint.

### Production, in this order

Set each variable **for Production only**, then redeploy. Vercel only reads env changes on a new deploy.

1. In the production Supabase, run the migrations it doesn't have yet, in order (`0016` to `0021`).
2. `CRON_SECRET` (any long random string). Check Vercel's Cron Jobs tab shows the sweeper.
3. `AI_DAILY_BUDGET_USD`, for example `5` for the first week.
4. `AI_MODE=live`.
5. `FAL_KEY`. Until it's there, images refuse with "AI is unavailable" and refund; stories and the chat already work.
6. Open /admin > Private apps > Character Builder and try it.
7. For members, later, through a reviewed PR: `status` in `src/apps/characters/manifest.ts` from `private` to `beta`, plus Stripe live (`STRIPE_*`, `BILLING_ENABLED`, `BILLING_LIVE_ENABLED`).

### First-day checks

- [ ] fal and Anthropic spend limits and alerts are on (check them, don't assume).
- [ ] The studio header no longer says MOCK AI.
- [ ] **One real shot** of each tier: a real image, a `generations` row with a real model key and cost, and the credits in the ledger.
- [ ] One storyline and a few prompt chat messages.
- [ ] The sweeper ran: Vercel's cron logs, or its JSON answer.
- [ ] Tomorrow, compare fal's and Anthropic's real spend with the estimates (`est_cost_usd` on `generations` and `timelines`, and `studio_chat_usage`). If they're far apart, fix `estCostUsd` in `models.ts` or `CHAT_EST_COST_USD` in `chat.ts`, because the budget counts estimates.
- [ ] Later, before members: one real $15 Studio Pass payment, then refund it in Stripe **and cancel the subscription there too** (the app doesn't listen for refunds yet).

### If something goes wrong

- **Stop AI spend:** set `AI_MODE=mock` (or `AI_DAILY_BUDGET_USD=0`) and redeploy. New paid calls stop. Jobs already queued at fal keep being checked with `FAL_KEY` until they finish or refund, because they're already paid for; remove `FAL_KEY` too if you want them refunded instead.
- **Stop payments:** set `BILLING_ENABLED=false` and redeploy.
- **Hide the app from admins too:** set its `status` to `dev` (previews only) or `soon` and deploy.
