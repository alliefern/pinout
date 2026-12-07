# Gone Shipping

A public chat board for AI builders. One room at a time, no DMs, permanent pin numbers.

## Stack

| Piece | Choice | Why |
| --- | --- | --- |
| App | Next.js 15 (App Router), TypeScript, Tailwind v4 | Deploys straight to Vercel |
| Auth | Supabase Auth with Google and GitHub OAuth | Both providers built in, session cookies work with SSR |
| Database | Supabase Postgres with row-level security | Every rule lives in SQL, so a modified client can't skip it |
| Realtime | Supabase Realtime | Postgres changes for messages, stamps, polls and sprints. Presence for rooms, the roster and LEDs. Broadcast for typing |
| Files | Supabase Storage: `quarantine` (private), `attachments` and `avatars` (public) | Uploads stay private until moderation passes |
| NSFW scan | Sightengine `nudity-2.1`, or a mock for local dev | Toggled with `NSFW_PROVIDER` |
| PNG cards | `html-to-image` in the browser | Launch pass, ship cards and stats receipts render from the same React components the UI uses |

## Run it locally

```bash
npm install
npm run dev
```

With no Supabase env vars, the app runs a **demo board**. Everything lives in your browser's localStorage, tabs sync over BroadcastChannel, and a few seeded builders keep the LEDs lit. Sign-in buttons create a local demo pin, and the demo account gets admin tools so you can try them. Open two tabs to watch realtime work.

To run against Supabase, copy `.env.example` to `.env.local` and fill it in.

## Going live

1. **Create a Supabase project** and run `supabase/migrations/0001_pinout_init.sql` in the SQL editor (or `supabase db push`). It creates the tables, RLS policies, RPCs, storage buckets, realtime publication, the 5 starter rooms (lounge, workbench, ship-it, feedback-wanted, artwork) and the 2 placeholder sponsors.
2. **Turn on OAuth.** In Supabase, go to Authentication > Providers and enable Google and GitHub. Set the redirect URL in each provider console to `https://<project>.supabase.co/auth/v1/callback`. In Authentication > URL Configuration, add `https://<your-site>/auth/callback` (plus your Vercel preview domain) to the allowed redirect URLs.
3. **Set env vars in Vercel:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, and the NSFW settings. Redeploy.
4. **Make yourself admin** after you sign in once:
   ```sql
   update public.profiles set is_admin = true where handle = 'your-handle';
   ```
5. **Real NSFW scanning:** set `NSFW_PROVIDER=sightengine` plus `SIGHTENGINE_USER` and `SIGHTENGINE_SECRET`. If the scanner errors, uploads are rejected (fail closed).
6. Google needs the public `/privacy` and `/terms` URLs before it lets you leave "Testing" mode. Both pages ship with the app. Update the contact email with `NEXT_PUBLIC_CONTACT_EMAIL`.

## Waitlist

`/waitlist` is a standalone signup page (set `NEXT_PUBLIC_WAITLIST_MODE=true` to make it the homepage; the board stays at `/chat`).

Signups post to `/api/waitlist`, which adds the email to a Kit form:

1. In Kit, create a form (an inline form is fine) called "Gone Shipping waitlist". Decide whether you want Kit's double opt-in on.
2. Copy the form's ID from its URL (`app.kit.com/forms/designers/<ID>/edit`) into `KIT_FORM_ID` in Vercel.
3. Optional: add a Kit v4 API key as `KIT_API_KEY` to record the referrer too.

Works on Kit's free plan. Bots that fill the hidden honeypot field get a fake success, and each IP gets 5 tries a minute. Set `WAITLIST_MOCK=true` locally to test without Kit.

## How the rules are enforced

- **Messages** can only be inserted through the `post_message` RPC. It blocks banned users, sends faster than every 1.5s, more than 8 messages in 30s, repeating the same text within 2 minutes, more than 3 links in a message, and more than 6 links in 5 minutes. The client runs the same checks first for instant feedback.
- **Uploads** go to the private `quarantine` bucket. `/api/moderate` downloads the file, identifies it by its bytes (PNG, JPG, GIF, WebP, PDF, valid JSON, UTF-8 Markdown), enforces 10MB, scans images, then copies clean files to a public bucket. A message can only reference an attachment row that this route created for that user.
- **Enter/leave logs** are never stored. Each client derives them from presence changes, with a 5-second grace period so a page reload doesn't print "left" then "entered". They float just above the chat bar and fade out after about five seconds instead of piling up in the history.
- **Single-room lock:** presence is keyed by user ID, and your open tabs follow each other when you switch rooms.
- **Pins** come from a Postgres sequence assigned by a trigger when the auth user is created. Users can't edit `pin`, `is_admin` or `banned_at` (a trigger resets them).
- **Link previews** (`/api/unfurl`) resolve DNS and refuse private IP ranges, re-check every redirect, read at most 300KB and cache results for 7 days.
- **#feedback-wanted is cards only.** Rooms have a `mode`; a `feedback` room accepts nothing but `/feedback <url> <ask>` cards, enforced in `post_message`. Each card carries the link's title, summary and social share image (https only, unknown fields stripped). People rate other people's cards 1 to 5 (`feedback_ratings`, RLS blocks rating your own) and leave written notes through `post_feedback_note` (3s cooldown, 6 a minute, duplicate blocking). Max 3 cards per person per day, and the same link can't be reposted within a week.
- **Badge** (`/api/badge/<handle>`) returns a live SVG with the user's pin and status. Add `?theme=pcb` for the dark version.

## Map

| Spec | Where |
| --- | --- |
| Logo | `src/components/GoneShippingLogo.tsx` (artwork in `logoPaths.ts`), favicons and icons in `public/` |
| Board UI, rooms, presence, commands | `src/components/chat/` |
| Code blocks + syntax colors | `src/components/chat/CodeBlock.tsx`, `src/lib/highlight.ts` (highlight.js, loaded on first use) |
| Hover cards + themes | `src/components/ProfileCard.tsx`, `.pcard` styles in `globals.css` |
| PNG cards | `src/components/cards.tsx`, `src/lib/exportPng.ts` |
| Public profile + stats | `src/app/u/[username]/` |
| Settings, Badges & Embeds | `src/app/settings/page.tsx` |
| Admin | `src/app/admin/page.tsx` |
| Backend interface | `src/lib/backend/` (Supabase and demo implementations) |
| Signed-in shell (header, Switchboard rail, bottom bar) | `src/components/shell/`, mounted by `src/app/(shell)/layout.tsx` |
| Mini apps: registry, manifests, arcade | `src/apps/`, `src/components/apps/`, how-to in `docs/adding-an-app.md` |
| Credits wallet (`/wallet`), `withCredits()` | `src/lib/wallet/`, `src/components/wallet/`, migration `0016_wallet.sql` |
| Billing (Stripe, off and Test Mode by default) | `src/lib/billing/`, `src/app/api/billing/`, migration `0017_billing.sql`, `docs/billing-test-mode.md` |
| Character Builder (studio) | `src/apps/characters/`, `src/app/api/apps/characters/`, migrations `0018`–`0020`, storage bucket `studio` |
| AI providers (mock, fal, Anthropic) and `AI_MODE` | `src/lib/ai/providers/`, model choices in `src/apps/characters/models.ts` |
| Tests | `npm test` (no network), `npm run test:db` (throwaway local Postgres), `npm run test:e2e` (the studio in a browser, mock AI). How to run them, staging, and the go-live order: `docs/staging.md` |
| Schema | `supabase/migrations/0001_pinout_init.sql` |
