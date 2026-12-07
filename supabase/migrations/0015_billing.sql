-- 0015_billing: Stripe customers, subscriptions and webhook idempotency.
--
-- Stripe is the source of truth for who pays for what; these tables are our copy
-- of it, written only by the webhook (service role). Credits still only move
-- through the wallet functions from 0014.
--
-- The credit rule, in one place (see plan_period() below):
--   * new subscription or renewal invoice paid -> plan credits reset to that plan's allowance
--   * mid-period upgrade invoice paid          -> top up by (new allowance - most already granted this period)
--   * downgrade                                -> nothing taken; the next renewal resets to the lower allowance
--   * subscription ended (cancel at period end, or unpaid) -> plan credits expire, packs untouched
-- Every grant is keyed on the Stripe invoice (or subscription) id, so a replayed
-- event can't grant twice, and nothing ever claws back credits someone paid for.

create table if not exists public.billing_customers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_subscription_id text not null unique,
  stripe_price_id text,
  plan text not null,
  status text not null,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  -- the biggest allowance already granted for the current period; upgrades top up past it, never twice
  credited_allowance integer not null default 0,
  credited_period_end timestamptz,
  updated_at timestamptz not null default now(),
  constraint subscription_plan check (plan in ('studio', 'power'))
);

create table if not exists public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

alter table public.billing_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.stripe_events enable row level security;

drop policy if exists "billing customer read own" on public.billing_customers;
create policy "billing customer read own" on public.billing_customers for select to authenticated using (user_id = auth.uid());
drop policy if exists "subscription read own" on public.subscriptions;
create policy "subscription read own" on public.subscriptions for select to authenticated using (user_id = auth.uid());
-- stripe_events: no policies at all; only the service role touches it

revoke insert, update, delete, truncate on public.billing_customers, public.subscriptions from anon, authenticated;
revoke all on public.stripe_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Webhook idempotency: claim an event id before handling it. A replay gets false
-- and changes nothing. If handling fails, release it so Stripe's retry runs.
-- ---------------------------------------------------------------------------
create or replace function public.claim_stripe_event(p_id text, p_type text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into public.stripe_events (id, type) values (p_id, p_type) on conflict (id) do nothing;
  return found;
end $$;

create or replace function public.release_stripe_event(p_id text)
returns void language sql security definer set search_path = public as $$
  delete from public.stripe_events where id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- upsert_subscription: mirror Stripe's subscription. One row per person. A late
-- event for an older subscription never overwrites a newer live one.
-- ---------------------------------------------------------------------------
create or replace function public.upsert_subscription(
  p_user uuid,
  p_subscription text,
  p_price text,
  p_plan text,
  p_status text,
  p_period_end timestamptz,
  p_cancel_at_period_end boolean
) returns public.subscriptions language plpgsql security definer set search_path = public as $$
declare
  v_old public.subscriptions;
  v_row public.subscriptions;
begin
  if p_plan not in ('studio', 'power') then raise exception 'bad_plan'; end if;
  select * into v_old from public.subscriptions where user_id = p_user for update;
  if v_old.user_id is not null
     and v_old.stripe_subscription_id <> p_subscription
     and v_old.status in ('active', 'trialing', 'past_due')
     and p_status not in ('active', 'trialing', 'past_due') then
    return v_old;  -- stale news about a subscription they've already replaced
  end if;
  insert into public.subscriptions as s (user_id, stripe_subscription_id, stripe_price_id, plan, status, current_period_end, cancel_at_period_end, updated_at)
  values (p_user, p_subscription, p_price, p_plan, p_status, p_period_end, coalesce(p_cancel_at_period_end, false), now())
  on conflict (user_id) do update set
    stripe_subscription_id = excluded.stripe_subscription_id,
    stripe_price_id = excluded.stripe_price_id,
    plan = excluded.plan,
    status = excluded.status,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    -- a different subscription starts its credit tally from zero
    credited_allowance = case when s.stripe_subscription_id = excluded.stripe_subscription_id then s.credited_allowance else 0 end,
    credited_period_end = case when s.stripe_subscription_id = excluded.stripe_subscription_id then s.credited_period_end else null end,
    updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

-- ---------------------------------------------------------------------------
-- plan_period: grant credits for a paid subscription invoice.
--   p_kind 'reset'   (subscription_create, subscription_cycle)
--   p_kind 'upgrade' (subscription_update): only the part above what this period already got
-- Idempotent on p_idem (the invoice id), and the credited_allowance tally makes
-- an upgrade-downgrade-upgrade loop grant the difference once, not every time.
-- ---------------------------------------------------------------------------
create or replace function public.plan_period(
  p_user uuid,
  p_subscription text,
  p_allowance integer,
  p_period_end timestamptz,
  p_idem text,
  p_kind text
) returns integer language plpgsql security definer set search_path = public as $$
declare
  v_sub public.subscriptions;
  v_extra integer;
begin
  if p_kind not in ('reset', 'upgrade') then raise exception 'bad_mode'; end if;
  if p_allowance is null or p_allowance < 0 then raise exception 'bad_amount'; end if;
  select * into v_sub from public.subscriptions where user_id = p_user and stripe_subscription_id = p_subscription for update;
  if v_sub.user_id is null then raise exception 'unknown_subscription'; end if;
  if exists (select 1 from public.credit_ledger where idempotency_key = p_idem) then return 0; end if;

  if p_kind = 'reset' then
    perform public.grant_plan_credits(p_user, p_allowance, p_period_end, p_idem, 'reset');
    update public.subscriptions set credited_allowance = p_allowance, credited_period_end = p_period_end where user_id = p_user;
    return p_allowance;
  end if;

  v_extra := p_allowance - v_sub.credited_allowance;
  if v_extra <= 0 then return 0; end if;
  perform public.grant_plan_credits(p_user, v_extra, null, p_idem, 'topup');
  update public.subscriptions set credited_allowance = p_allowance where user_id = p_user;
  return v_extra;
end $$;

-- ---------------------------------------------------------------------------
-- current_plan: what someone is entitled to right now. Plans stay on through
-- past_due (Stripe is retrying) until the period ends plus a day of grace.
-- ---------------------------------------------------------------------------
create or replace function public.current_plan(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select plan from public.subscriptions
     where user_id = p_user
       and status in ('active', 'trialing', 'past_due')
       and (current_period_end is null or current_period_end > now() - interval '1 day')
  ), 'free');
$$;

revoke execute on function public.claim_stripe_event(text, text) from public, anon, authenticated;
revoke execute on function public.release_stripe_event(text) from public, anon, authenticated;
revoke execute on function public.upsert_subscription(uuid, text, text, text, text, timestamptz, boolean) from public, anon, authenticated;
revoke execute on function public.plan_period(uuid, text, integer, timestamptz, text, text) from public, anon, authenticated;
revoke execute on function public.current_plan(uuid) from public, anon, authenticated;
grant execute on function public.claim_stripe_event(text, text) to service_role;
grant execute on function public.release_stripe_event(text) to service_role;
grant execute on function public.upsert_subscription(uuid, text, text, text, text, timestamptz, boolean) to service_role;
grant execute on function public.plan_period(uuid, text, integer, timestamptz, text, text) to service_role;
grant execute on function public.current_plan(uuid) to service_role;
