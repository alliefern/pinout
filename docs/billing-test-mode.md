# Billing in Stripe Test Mode

Credits work without any of this: everyone gets 5 starter credits and the wallet runs on
migration `0014_wallet.sql`. This page is for the paid side (plans and top-up packs),
which is **off by default** and **Test Mode only** until someone deliberately flips it.

## The switches

| Variable | Default | What it does |
| --- | --- | --- |
| `BILLING_ENABLED` | `false` | Off: the wallet shows plans as "coming soon", and `/api/billing/checkout`, `/portal` and `/webhook` answer 404. Nothing on the site can start a checkout. |
| `BILLING_LIVE_ENABLED` | `false` | Unless this is exactly `true`, a live key (`sk_live_` or `rk_live_`) is refused and the reason is logged. |
| `STRIPE_SECRET_KEY` | empty | `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | empty | `whsec_...` from `stripe listen` (local) or the dashboard endpoint (staging) |
| `STRIPE_PRICE_STUDIO` / `_POWER` / `_PACK` | empty | Price IDs from the Test Mode dashboard |

All of these are server-only. None of them start with `NEXT_PUBLIC_`.

## One-time setup in the Stripe dashboard (Test Mode toggle on)

1. **Products:** create three.
   - Studio Pass: recurring, $15/month
   - Power Creator: recurring, $35/month
   - Top-up pack: one-time, $10
   Copy each price ID (`price_...`) into the env vars above.
2. **Billing Portal** (Settings, Billing, Customer portal):
   - Turn on "Cancel subscriptions" and choose "at end of billing period".
   - Turn on "Switch plans", with both plan prices listed.
   - Leave proration on. Upgrades then send a `subscription_update` invoice, and that's what tops up credits.
3. Apply migrations `0014_wallet.sql` and `0015_billing.sql` in the Supabase SQL editor, in that order. Both are safe to run twice.

## Running it locally

```bash
stripe login
stripe listen --forward-to localhost:3000/api/billing/webhook
```

`stripe listen` prints a `whsec_...` secret. Put it in `.env.local` as `STRIPE_WEBHOOK_SECRET`, set
`BILLING_ENABLED=true` and the `sk_test_` key, then `npm run dev`. The webhook needs the real
Supabase setup (`SUPABASE_SERVICE_ROLE_KEY`); the demo board has no billing.

## Test cards

Any future expiry date, any CVC, any postcode. These come from Stripe's testing docs (docs.stripe.com/testing). If one behaves differently, trust that page over this one.

| Card | What happens |
| --- | --- |
| `4242 4242 4242 4242` | Pays |
| `4000 0000 0000 0341` | Attaches fine, then fails on the next charge. Use it for the renewal-failure path. |
| `4000 0000 0000 9995` | Declined (insufficient funds) at checkout |
| `4000 0025 0000 3155` | Asks for 3D Secure first |

## What to click, and what should happen

| Do this | Expect on /wallet |
| --- | --- |
| Buy Studio Pass with 4242 | Plan "Studio Pass", 150 plan credits, reset date a month out. Ledger: "Monthly plan credits +150". |
| Buy a top-up pack | +100 pack credits. Ledger: "Top-up pack". |
| Manage subscription → switch to Power Creator | Plan "Power Creator". Plan credits go up by 300 (on top of what's left). |
| Switch back to Studio, then to Power again (same month) | No second +300. Downgrades never take credits away. |
| Cancel in the portal | "Canceled. Drops to Free on <date>." Credits stay until then. |
| Advance the subscription past its period (Test Clocks, below) | Plan "Free", plan credits expired, pack credits untouched. |
| Renewal with the `...0341` card | Plan stays while Stripe retries, the wallet says the last payment didn't go through, and no new credits arrive. |

To move time forward, use a [Test Clock](https://docs.stripe.com/billing/testing/test-clocks):
create a customer on a clock in the dashboard, subscribe them, then advance the clock a month.

## Replaying an event

Every event ID is recorded in `stripe_events` before it's handled. A replay changes nothing and
answers `{ "replay": true }`. If handling throws, the record is removed and we answer 500, so Stripe's own retry runs it again.

```bash
stripe events resend evt_...                 # replay one event to your listener
stripe trigger invoice.payment_failed        # fire a synthetic event
```

Synthetic `stripe trigger` events aren't tied to a Gone Shipping user, so the webhook logs them as ignored. That's expected.

## The credit rule

The full rule is in the header of `supabase/migrations/0015_billing.sql`. Short version:

- A paid invoice for a new subscription or a renewal resets plan credits to that plan's allowance. Monthly credits don't roll over.
- A paid mid-period upgrade invoice tops up the difference above the most this period has already had.
- A downgrade takes nothing. The next renewal resets to the lower allowance.
- When the subscription ends, plan credits expire. Pack and starter credits never expire.
- Every grant is keyed on the Stripe invoice, session or subscription ID, so nothing is granted twice.

## Tests

```bash
npm test          # webhook decisions + demo wallet rules (no network)
npm run test:db   # 0014/0015 on a throwaway local Postgres, including the race test
```

`test:db` needs a local PostgreSQL 16 (`initdb`, `pg_ctl`, `psql`).
