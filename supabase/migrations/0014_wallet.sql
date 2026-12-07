-- 0014: the credit wallet. One balance shared by every mini app.
-- Assumes 0001 to 0013 are applied. Safe to run twice.
--
-- Two buckets:
--   plan_credits: the month's subscription allowance. Reset each period, no rollover.
--   pack_credits: top-up packs, the 5 starter credits, prizes. Never expire.
-- Spends take plan credits first, then pack credits. Prices live in credit_costs,
-- never in the client. Every change writes one credit_ledger row.
--
-- Clients can read their own wallet and ledger, and call ensure_wallet() and
-- (admins) admin_grant_credits(). Everything that moves money is service-role only.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.wallets (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  plan_credits integer not null default 0,
  pack_credits integer not null default 0,
  plan_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wallet_not_negative check (plan_credits >= 0 and pack_credits >= 0)
);

create table if not exists public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- total change, and how it split across the two buckets
  delta integer not null,
  plan_delta integer not null default 0,
  pack_delta integer not null default 0,
  bucket text not null,
  reason text not null,
  app_id text,
  action text,
  ref_type text,
  ref_id uuid,
  -- a refund points at the spend it reverses; one refund per spend
  refund_of uuid references public.credit_ledger (id) on delete set null,
  idempotency_key text unique,
  plan_credits_after integer not null,
  pack_credits_after integer not null,
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint ledger_bucket check (bucket in ('plan', 'pack', 'mixed')),
  constraint ledger_reason check (reason in ('starter', 'plan_grant', 'pack_purchase', 'spend', 'refund', 'prize', 'adjust', 'expire')),
  constraint ledger_split check (delta = plan_delta + pack_delta),
  constraint ledger_note_len check (note is null or char_length(note) <= 200)
);
create index if not exists credit_ledger_user_time on public.credit_ledger (user_id, created_at desc);
create unique index if not exists credit_ledger_one_refund on public.credit_ledger (refund_of) where refund_of is not null;
create index if not exists credit_ledger_spends_today on public.credit_ledger (created_at) where reason = 'spend';

-- The price list. Server-owned: edit it here or in the SQL editor, no deploy needed.
create table if not exists public.credit_costs (
  app_id text not null,
  action text not null,
  credits integer not null,
  primary key (app_id, action),
  constraint cost_positive check (credits > 0 and credits <= 1000)
);

insert into public.credit_costs (app_id, action, credits) values
  ('characters', 'standard_image', 1),
  ('characters', 'premium_image', 3),
  ('characters', 'timeline', 1),
  ('hello', 'card', 1)
on conflict (app_id, action) do nothing;

-- ---------------------------------------------------------------------------
-- RLS: read your own rows, write nothing directly
-- ---------------------------------------------------------------------------
alter table public.wallets enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.credit_costs enable row level security;

drop policy if exists "wallets read own" on public.wallets;
create policy "wallets read own" on public.wallets for select to authenticated using (user_id = auth.uid());

drop policy if exists "ledger read own" on public.credit_ledger;
create policy "ledger read own" on public.credit_ledger for select to authenticated using (user_id = auth.uid());

drop policy if exists "costs readable" on public.credit_costs;
create policy "costs readable" on public.credit_costs for select to anon, authenticated using (true);

-- belt and braces on top of RLS: no write grants for browser roles
revoke insert, update, delete, truncate on public.wallets, public.credit_ledger, public.credit_costs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by anyone but the functions below)
-- ---------------------------------------------------------------------------

-- Lock a user's wallet row for the rest of the transaction, creating it at zero if needed.
create or replace function public._wallet_lock(p_user uuid)
returns public.wallets language plpgsql security definer set search_path = public as $$
declare
  v_w public.wallets;
begin
  insert into public.wallets (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into v_w from public.wallets where user_id = p_user for update;
  return v_w;
end $$;

-- Write a ledger row and move the wallet by (plan_delta, pack_delta) in one go.
create or replace function public._wallet_move(
  p_user uuid,
  p_plan_delta integer,
  p_pack_delta integer,
  p_reason text,
  p_idem text default null,
  p_app text default null,
  p_action text default null,
  p_ref_type text default null,
  p_ref_id uuid default null,
  p_refund_of uuid default null,
  p_note text default null,
  p_by uuid default null
) returns public.credit_ledger language plpgsql security definer set search_path = public as $$
declare
  v_w public.wallets;
  v_row public.credit_ledger;
begin
  -- check before writing, so an overdraft is our own code and not the table's check constraint
  select * into v_w from public.wallets where user_id = p_user;
  if v_w.user_id is null then raise exception 'bad_user'; end if;
  if v_w.plan_credits + p_plan_delta < 0 or v_w.pack_credits + p_pack_delta < 0 then raise exception 'insufficient_credits'; end if;
  update public.wallets
     set plan_credits = plan_credits + p_plan_delta,
         pack_credits = pack_credits + p_pack_delta,
         updated_at = now()
   where user_id = p_user
  returning * into v_w;

  insert into public.credit_ledger (
    user_id, delta, plan_delta, pack_delta, bucket, reason, app_id, action, ref_type, ref_id,
    refund_of, idempotency_key, plan_credits_after, pack_credits_after, note, created_by
  ) values (
    p_user, p_plan_delta + p_pack_delta, p_plan_delta, p_pack_delta,
    case when p_plan_delta <> 0 and p_pack_delta <> 0 then 'mixed' when p_plan_delta <> 0 then 'plan' else 'pack' end,
    p_reason, p_app, p_action, p_ref_type, p_ref_id, p_refund_of, p_idem,
    v_w.plan_credits, v_w.pack_credits, left(p_note, 200), p_by
  ) returning * into v_row;
  return v_row;
end $$;

-- Plan credits are only good for the period they were granted for. If a period
-- ended more than a day ago and no renewal arrived (webhook late, plan lapsed),
-- expire what's left before anything else touches the wallet.
create or replace function public._wallet_expire_plan_if_due(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_w public.wallets;
begin
  select * into v_w from public.wallets where user_id = p_user;
  if v_w.plan_credits > 0 and v_w.plan_period_end is not null and v_w.plan_period_end < now() - interval '1 day' then
    perform public._wallet_move(p_user, -v_w.plan_credits, 0, 'expire', null, null, null, null, null, null, 'plan period ended');
  end if;
end $$;

revoke execute on function public._wallet_lock(uuid) from public, anon, authenticated;
revoke execute on function public._wallet_move(uuid, integer, integer, text, text, text, text, text, uuid, uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public._wallet_expire_plan_if_due(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- ensure_wallet: create the caller's wallet and hand out the starter credits, once
-- ---------------------------------------------------------------------------
create or replace function public.ensure_wallet()
returns public.wallets language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_w public.wallets;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then raise exception 'not_signed_in'; end if;
  -- same gate as post_message: no handle, no free credits (slows down account farming)
  if v_profile.handle is null then raise exception 'not_onboarded'; end if;
  if v_profile.banned_at is not null then raise exception 'banned'; end if;

  perform public._wallet_lock(v_uid);
  perform public._wallet_expire_plan_if_due(v_uid);
  if not exists (select 1 from public.credit_ledger where idempotency_key = 'starter:' || v_uid) then
    perform public._wallet_move(v_uid, 0, 5, 'starter', 'starter:' || v_uid, null, null, null, null, null, 'welcome to the arcade');
  end if;
  select * into v_w from public.wallets where user_id = v_uid;
  return v_w;
end $$;

-- ---------------------------------------------------------------------------
-- spend_credits: look the price up, take plan credits first, then pack credits
-- ---------------------------------------------------------------------------
create or replace function public.spend_credits(
  p_user uuid,
  p_app text,
  p_action text,
  p_ref uuid,
  p_idem text,
  p_ref_type text default null
) returns table (ledger_id uuid, credits integer, plan_credits integer, pack_credits integer, replayed boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_cost integer;
  v_w public.wallets;
  v_prev public.credit_ledger;
  v_row public.credit_ledger;
  v_plan_take integer;
  v_pack_take integer;
begin
  if p_user is null then raise exception 'not_signed_in'; end if;
  if p_idem is null or char_length(p_idem) < 8 or char_length(p_idem) > 200 then raise exception 'bad_idempotency_key'; end if;
  select c.credits into v_cost from public.credit_costs c where c.app_id = p_app and c.action = p_action;
  if v_cost is null then raise exception 'unknown_action'; end if;

  -- the wallet lock serializes every spend for this user, so the replay check
  -- below always sees a concurrent twin that already committed
  v_w := public._wallet_lock(p_user);

  select * into v_prev from public.credit_ledger where idempotency_key = p_idem;
  if v_prev.id is not null then
    if v_prev.user_id <> p_user or v_prev.reason <> 'spend' then raise exception 'idempotency_conflict'; end if;
    return query select v_prev.id, -v_prev.delta, v_w.plan_credits, v_w.pack_credits, true;
    return;
  end if;

  perform public._wallet_expire_plan_if_due(p_user);
  select * into v_w from public.wallets where user_id = p_user;

  v_plan_take := least(v_w.plan_credits, v_cost);
  v_pack_take := v_cost - v_plan_take;
  if v_pack_take > v_w.pack_credits then raise exception 'insufficient_credits'; end if;

  v_row := public._wallet_move(p_user, -v_plan_take, -v_pack_take, 'spend', p_idem, p_app, p_action, p_ref_type, p_ref);
  return query select v_row.id, v_cost, v_row.plan_credits_after, v_row.pack_credits_after, false;
end $$;

-- ---------------------------------------------------------------------------
-- refund_credits: give back exactly what one spend took, once
-- ---------------------------------------------------------------------------
create or replace function public.refund_credits(p_ledger_id uuid, p_reason text)
returns public.credit_ledger language plpgsql security definer set search_path = public as $$
declare
  v_spend public.credit_ledger;
  v_prev public.credit_ledger;
  v_plan_back integer;
  v_pack_back integer;
begin
  select * into v_spend from public.credit_ledger where id = p_ledger_id;
  if v_spend.id is null or v_spend.reason <> 'spend' then raise exception 'not_a_spend'; end if;

  perform public._wallet_lock(v_spend.user_id);

  select * into v_prev from public.credit_ledger where refund_of = p_ledger_id;
  if v_prev.id is not null then return v_prev; end if;

  v_plan_back := -v_spend.plan_delta;
  v_pack_back := -v_spend.pack_delta;
  -- the plan period rolled over (or expired) since the spend: the plan credits it
  -- took would be wiped by the reset, so the plan portion comes back as pack credits
  if v_plan_back > 0 and exists (
    select 1 from public.credit_ledger
     where user_id = v_spend.user_id and reason in ('plan_grant', 'expire') and created_at >= v_spend.created_at and id <> v_spend.id
  ) then
    v_pack_back := v_pack_back + v_plan_back;
    v_plan_back := 0;
  end if;

  return public._wallet_move(
    v_spend.user_id, v_plan_back, v_pack_back, 'refund', 'refund:' || p_ledger_id,
    v_spend.app_id, v_spend.action, v_spend.ref_type, v_spend.ref_id, p_ledger_id, coalesce(p_reason, 'refund')
  );
end $$;

-- ---------------------------------------------------------------------------
-- grant_plan_credits: the month's allowance
--   mode 'reset' (new subscription, renewal): unused plan credits expire, then the
--     balance is set to the allowance. Monthly credits don't roll over.
--   mode 'topup' (upgrade mid-period): add the difference between plans on top.
-- Idempotent on p_idem (use the Stripe invoice id).
-- ---------------------------------------------------------------------------
create or replace function public.grant_plan_credits(
  p_user uuid,
  p_amount integer,
  p_period_end timestamptz,
  p_idem text,
  p_mode text default 'reset'
) returns public.credit_ledger language plpgsql security definer set search_path = public as $$
declare
  v_w public.wallets;
  v_prev public.credit_ledger;
  v_row public.credit_ledger;
begin
  if p_amount is null or p_amount < 0 then raise exception 'bad_amount'; end if;
  if p_idem is null then raise exception 'bad_idempotency_key'; end if;
  if p_mode not in ('reset', 'topup') then raise exception 'bad_mode'; end if;
  v_w := public._wallet_lock(p_user);

  select * into v_prev from public.credit_ledger where idempotency_key = p_idem;
  if v_prev.id is not null then return v_prev; end if;

  if p_mode = 'reset' and v_w.plan_credits > 0 then
    perform public._wallet_move(p_user, -v_w.plan_credits, 0, 'expire', null, null, null, null, null, null, 'new plan period');
  end if;
  update public.wallets set plan_period_end = coalesce(p_period_end, plan_period_end) where user_id = p_user;
  v_row := public._wallet_move(p_user, p_amount, 0, 'plan_grant', p_idem, null, null, null, null, null,
                               case when p_mode = 'topup' then 'plan upgrade' else 'monthly credits' end);
  return v_row;
end $$;

-- grant_pack_credits: a top-up pack. Idempotent on p_idem (use the Checkout Session id).
create or replace function public.grant_pack_credits(p_user uuid, p_amount integer, p_idem text)
returns public.credit_ledger language plpgsql security definer set search_path = public as $$
declare
  v_prev public.credit_ledger;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'bad_amount'; end if;
  if p_idem is null then raise exception 'bad_idempotency_key'; end if;
  perform public._wallet_lock(p_user);
  select * into v_prev from public.credit_ledger where idempotency_key = p_idem;
  if v_prev.id is not null then return v_prev; end if;
  return public._wallet_move(p_user, 0, p_amount, 'pack_purchase', p_idem, null, null, null, null, null, 'top-up pack');
end $$;

-- end_plan: the subscription is over. Unused plan credits expire; pack credits stay.
create or replace function public.end_plan(p_user uuid, p_idem text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_w public.wallets;
begin
  if p_idem is null then raise exception 'bad_idempotency_key'; end if;
  v_w := public._wallet_lock(p_user);
  if exists (select 1 from public.credit_ledger where idempotency_key = p_idem) then return; end if;
  update public.wallets set plan_period_end = null where user_id = p_user;
  if v_w.plan_credits > 0 then
    perform public._wallet_move(p_user, -v_w.plan_credits, 0, 'expire', p_idem, null, null, null, null, null, 'plan ended');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- admin_grant_credits: prizes and corrections, from the admin page
-- ---------------------------------------------------------------------------
create or replace function public.admin_grant_credits(p_user uuid, p_amount integer, p_note text, p_reason text default 'adjust')
returns public.credit_ledger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if p_reason not in ('adjust', 'prize') then raise exception 'bad_reason'; end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 10000 then raise exception 'bad_amount'; end if;
  if p_reason = 'prize' and p_amount < 0 then raise exception 'bad_amount'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'bad_user'; end if;
  perform public._wallet_lock(p_user);
  -- a negative adjustment can't push the pack bucket below zero (_wallet_move raises insufficient_credits)
  return public._wallet_move(p_user, 0, p_amount, p_reason, null, null, null, null, null, null, btrim(coalesce(p_note, '')), v_uid);
end $$;

-- ---------------------------------------------------------------------------
-- Who can call what
-- ---------------------------------------------------------------------------
revoke execute on function public.ensure_wallet() from public, anon;
grant execute on function public.ensure_wallet() to authenticated;

revoke execute on function public.admin_grant_credits(uuid, integer, text, text) from public, anon;
grant execute on function public.admin_grant_credits(uuid, integer, text, text) to authenticated;

-- service role only (API routes): nobody in a browser can spend, refund or grant
revoke execute on function public.spend_credits(uuid, text, text, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.refund_credits(uuid, text) from public, anon, authenticated;
revoke execute on function public.grant_plan_credits(uuid, integer, timestamptz, text, text) from public, anon, authenticated;
revoke execute on function public.grant_pack_credits(uuid, integer, text) from public, anon, authenticated;
revoke execute on function public.end_plan(uuid, text) from public, anon, authenticated;
grant execute on function public.spend_credits(uuid, text, text, uuid, text, text) to service_role;
grant execute on function public.refund_credits(uuid, text) to service_role;
grant execute on function public.grant_plan_credits(uuid, integer, timestamptz, text, text) to service_role;
grant execute on function public.grant_pack_credits(uuid, integer, text) to service_role;
grant execute on function public.end_plan(uuid, text) to service_role;
