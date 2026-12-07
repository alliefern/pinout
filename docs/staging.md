# Staging, testing and going live

How to try Gone Shipping's apps somewhere private, with fake AI and fake money, and how to switch on the real things later without surprises.

The short version: **staging is a separate Supabase project, a Vercel preview, mock AI and Stripe Test Mode.** Nothing on staging can spend real AI money or take a real payment, and nothing on it touches production data.

## 1. Run the tests

| Command | What it covers | Needs |
| --- | --- | --- |
| `npm test` | DNA, prompt rules, story validation, mock AI, the go-live switches (`test/ai-mode.test.mjs`), Stripe webhook decisions, wallet rules | Nothing. No network. |
| `npm run test:db` | Every migration on a throwaway Postgres: wallet, billing, characters, the two-spends race, webhook replay, generations finishing once | Local PostgreSQL 16 (`initdb`, `pg_ctl`, `psql`) |
| `npm run test:e2e` | The whole Character Builder flow in a real browser, in demo mode with mock AI. 14 steps, from building a character to deleting it, including `MOCK_FAIL_RATE=1` refunds. | A dev server with empty env, and Playwright (below) |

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
2. In its SQL editor, run every file in `supabase/migrations/` **in order**, `0001` through `0020`. The migrations create the storage buckets too, including the private `studio` bucket.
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

Leave `FAL_KEY`, `GEMINI_API_KEY`, `GEMINI_STORY_MODEL`, `AI_DAILY_BUDGET_USD` and `BILLING_LIVE_ENABLED` **unset** on Preview. Character Builder has `status: "dev"`, which shows on previews and never in production.

Things to know about previews:

- **They're behind Vercel's login** (Deployment Protection). Good for privacy. But Stripe can't log in, so its webhooks to a preview are blocked. Vercel's "Protection Bypass for Automation" gives you a secret that can go on the webhook URL. Check Vercel's docs for the exact parameter; it couldn't be verified from the build container.
- **Each deploy gets a new URL.** Use the branch's stable URL, or a staging domain, for OAuth redirects and the Stripe webhook.
- **Vercel cron only runs on production**, so the stuck-job sweeper never fires on a preview. That's fine: a job finishes or refunds whenever its owner's tab polls it. To test the sweeper by hand, `curl -H "Authorization: Bearer $CRON_SECRET" https://<preview>/api/apps/characters/sweep`.

## 3. The staging checklist (Supabase mode, by hand)

Sign in on the preview and check each one. Most also show up in the Supabase table editor.

- [ ] The wallet shows 5 starter credits, and the studio header says **MOCK AI**.
- [ ] Create a character. A second one is refused on the free plan.
- [ ] References: uploads are refused until you tick consent (the server checks too, not just the button). After uploading, the files are in the `studio` bucket under your user id, not in `attachments`.
- [ ] Map a story: 1 credit, 3 or more nodes, and a `timelines` row.
- [ ] Generate: 1 credit. A `generations` row goes from queued to running to succeeded, with `model_key = mock`. The image appears in the `studio` bucket.
- [ ] Set `MOCK_FAIL_RATE=1` and redeploy. Every generation fails, every credit comes back, and the ledger shows a refund per failure. Then set it back to `0`.
- [ ] A scene with kids in it is refused before any credit moves.
- [ ] Drop to chat: the image is copied into `attachments`, and the card shows in #artwork for a second account too. "Share the prompt" off really leaves the prompt out.
- [ ] "I want this removed" on someone else's card writes a `moderation_log` row.
- [ ] Delete the character. Its rows **and** its files in the `studio` bucket are gone.
- [ ] Stripe Test Mode purchase with card `4242 4242 4242 4242` grants credits. Resending the same event from the Stripe dashboard grants nothing.
- [ ] Hit the sweeper with curl (section 2). It answers with counts, and a wrong secret gets a 404.

## 4. Going live

Turning on real AI or real money takes deliberate changes in **several places**. Missing any one of them means mock, or a polite refusal, never a surprise bill:

- AI needs **all** of these:
  - `AI_MODE` set to exactly `live`.
  - A non-preview deploy.
  - The provider key.
  - A verified endpoint.
  - `AI_DAILY_BUDGET_USD`.
  - The provider code written: `src/lib/ai/providers/fal.ts` and `gemini.ts` are stubs that refuse today.
- Money needs `BILLING_ENABLED=true` **and** `BILLING_LIVE_ENABLED=true` **and** an `sk_live_` key. A live key is refused without the second flag.
- The app needs a code change, its registry `status`, before production shows it at all.

### Before anything (Allie, in the vendor dashboards; the app can't do these)

1. **fal.ai:** a modest prepaid balance, a spending cap, and usage alerts. Reviews of fal's account handling are mixed, so don't park a big balance there.
2. **Google Cloud:** a budget with alerts on the project that owns `GEMINI_API_KEY`.
3. **Stripe:** account activated for live payments, live products and prices created, and a live webhook endpoint pointing at production.
4. **Privacy and terms** reviewed and current, with the AI providers named.

### Write and check the live AI providers

1. Read each model's page on fal.ai and Google's docs **on the day**. Fill in `endpoint` and `verifiedOn` in `src/apps/characters/models.ts` (or use `FAL_STANDARD_ENDPOINT` / `FAL_PREMIUM_ENDPOINT`), and correct `estCostUsd`.
2. Write `src/lib/ai/providers/fal.ts` and `gemini.ts` against the interfaces in `types.ts`.
3. Try them **locally against the staging Supabase**, not on a preview (previews force mock):

   ```bash
   AI_MODE=live AI_DAILY_BUDGET_USD=1 FAL_KEY=... GEMINI_API_KEY=... GEMINI_STORY_MODEL=... npm run build && npm start
   ```

   Make one timeline and one image of each tier. Check the `generations` rows: the real model key, a sensible `est_cost_usd`, and the image in the `studio` bucket.

### Production, in this order

Set each variable **for Production only**, then redeploy. Vercel only reads env changes on a new deploy.

1. In the production Supabase, run any migrations it doesn't have yet, in order (`0016` to `0020` for these phases).
2. `CRON_SECRET`. Then check Vercel's Cron Jobs tab shows the sweeper.
3. `AI_DAILY_BUDGET_USD`, for example `5` for the first week. Start low.
4. `FAL_KEY`, `GEMINI_API_KEY`, `GEMINI_STORY_MODEL`, plus the endpoint overrides if you used them.
5. `AI_MODE=live`. This is the AI switch.
6. Stripe live: `STRIPE_SECRET_KEY` (`sk_live_...`), `STRIPE_WEBHOOK_SECRET` (the live endpoint's), and the live `STRIPE_PRICE_*`. Then `BILLING_ENABLED=true` and `BILLING_LIVE_ENABLED=true`. This is the money switch.
7. In code, through a reviewed PR: Character Builder's `status` in `src/apps/characters/manifest.ts` goes from `dev` to `beta`. Later, once it's earned it, from `beta` to `live`.

### First-day checks

- [ ] fal and Google spend caps and alerts are on (check them, don't assume).
- [ ] `AI_DAILY_BUDGET_USD` is set. The studio header no longer says MOCK AI.
- [ ] **One real generation** of each tier: a real image, a `generations` row with a real model key and cost, and the credits in the ledger.
- [ ] **One real $15 Studio Pass payment**, then refund it in the Stripe dashboard **and cancel the subscription there too**. Heads-up: the app doesn't listen for refunds yet, only checkouts, invoices and subscription changes. So the refund alone leaves the plan credits in the wallet. Canceling the subscription makes them expire at the end of the period (plus a day of grace), or an admin adjustment can take them back sooner. Check the ledger matches what you expect.
- [ ] The sweeper ran: Vercel's cron logs, or its JSON answer.
- [ ] Tomorrow, compare the vendor dashboards' real spend with the sum of `est_cost_usd`. If they're far apart, fix `estCostUsd` in `models.ts`, because the budget kill switch counts estimates.

### If something goes wrong

- **Stop AI spend:** set `AI_MODE=mock` (or `AI_DAILY_BUDGET_USD=0`) and redeploy. Paid AI calls stop. Jobs already queued with a real vendor are refunded when they're next checked (the mock can't poll them), so members don't pay for anything they don't get.
- **Stop payments:** set `BILLING_ENABLED=false` and redeploy. Checkout, portal and webhook routes answer 404. Stripe retries webhooks for days, so nothing is lost when you turn it back on.
- **Hide the app:** set its `status` back to `dev` and deploy.
