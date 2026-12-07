-- Billing rules from migration 0017. NOTICE "ok ..." lines are the passing checks.
\set ON_ERROR_STOP 1
\i supabase/tests/helpers.sql

select pg_temp.new_user('payer') as p, pg_temp.new_user('snoop') as s \gset

-- ---------------------------------------------------------------- the browser reads its own row and writes nothing
select pg_temp.as_service();
select public.upsert_subscription(:'p', 'sub_1', 'price_studio', 'studio', 'active', now() + interval '30 days', false);
insert into public.billing_customers (user_id, stripe_customer_id) values (:'p', 'cus_1');
reset role;
select pg_temp.as_user(:'s');
do $$ begin
  perform pg_temp.eq((select count(*)::int from public.subscriptions), 0, 'snoop sees no one else''s subscription');
  perform pg_temp.eq((select count(*)::int from public.billing_customers), 0, 'snoop sees no one else''s customer');
  perform pg_temp.expect_error('select count(*) from public.stripe_events', 'permission denied');
  perform pg_temp.expect_error(format('insert into public.subscriptions (user_id, stripe_subscription_id, plan, status) values (%L, ''sub_x'', ''power'', ''active'')', auth.uid()), 'permission denied');
  perform pg_temp.expect_error('update public.subscriptions set plan = ''power''', 'permission denied');
  perform pg_temp.expect_error(format('select public.plan_period(%L, ''sub_1'', 450, now(), ''in_x'', ''reset'')', auth.uid()), 'permission denied');
  perform pg_temp.expect_error('select public.claim_stripe_event(''evt_x'', ''x'')', 'permission denied');
  raise notice 'ok   browser role: no billing writes, no event table, no one else''s rows';
end $$;
reset role;
select pg_temp.as_user(:'p');
do $$ begin
  perform pg_temp.eq((select plan from public.subscriptions), 'studio', 'payer reads their own plan');
  raise notice 'ok   a subscriber can read their own subscription';
end $$;
reset role;

-- ---------------------------------------------------------------- webhook events are claimed once
select pg_temp.as_service();
do $$ begin
  perform pg_temp.eq(public.claim_stripe_event('evt_1', 'invoice.paid'), true, 'first delivery claims');
  perform pg_temp.eq(public.claim_stripe_event('evt_1', 'invoice.paid'), false, 'replay is refused');
  perform public.release_stripe_event('evt_1');
  perform pg_temp.eq(public.claim_stripe_event('evt_1', 'invoice.paid'), true, 'released event can be retried');
  raise notice 'ok   a replayed webhook event is refused; a failed one can be retried';
end $$;

-- ---------------------------------------------------------------- the credit rule
do $$
declare p uuid := (select id from public.profiles where handle = 'payer');
begin
  perform public.plan_period(p, 'sub_1', 150, now() + interval '30 days', 'in_create', 'reset');
  perform public.plan_period(p, 'sub_1', 150, now() + interval '30 days', 'in_create', 'reset');
  perform pg_temp.eq((select plan_credits from public.wallets where user_id = p), 150, 'new Studio Pass: 150, once');
  perform public.spend_credits(p, 'characters', 'premium_image', null, 'bill-spend-01');
  -- upgrade to Power mid-period: top up 300 on top of the 147 left
  perform public.upsert_subscription(p, 'sub_1', 'price_power', 'power', 'active', now() + interval '30 days', false);
  perform pg_temp.eq(public.plan_period(p, 'sub_1', 450, null, 'in_up_1', 'upgrade'), 300, 'upgrade tops up the difference');
  perform pg_temp.eq((select plan_credits from public.wallets where user_id = p), 447, 'upgrade adds to what is left');
  -- downgrade then upgrade again in the same period: no second top-up
  perform public.upsert_subscription(p, 'sub_1', 'price_studio', 'studio', 'active', now() + interval '30 days', false);
  perform pg_temp.eq(public.plan_period(p, 'sub_1', 150, null, 'in_down_1', 'upgrade'), 0, 'downgrade grants nothing');
  perform pg_temp.eq((select plan_credits from public.wallets where user_id = p), 447, 'downgrade takes nothing back');
  perform public.upsert_subscription(p, 'sub_1', 'price_power', 'power', 'active', now() + interval '30 days', false);
  perform pg_temp.eq(public.plan_period(p, 'sub_1', 450, null, 'in_up_2', 'upgrade'), 0, 're-upgrade in the same period grants nothing');
  -- renewal on Studio after the downgrade: reset to 150
  perform public.upsert_subscription(p, 'sub_1', 'price_studio', 'studio', 'active', now() + interval '60 days', false);
  perform public.plan_period(p, 'sub_1', 150, now() + interval '60 days', 'in_cycle_1', 'reset');
  perform pg_temp.eq((select plan_credits from public.wallets where user_id = p), 150, 'renewal resets to the current plan');
  perform pg_temp.expect_error(format('select public.plan_period(%L, ''sub_nope'', 150, now(), ''in_zz'', ''reset'')', p), 'unknown_subscription');
  raise notice 'ok   one grant per invoice; upgrades top up once; downgrades wait for renewal; nothing clawed back';
end $$;

-- ---------------------------------------------------------------- entitlements follow the subscription
do $$
declare p uuid := (select id from public.profiles where handle = 'payer'); s uuid := (select id from public.profiles where handle = 'snoop');
begin
  perform pg_temp.eq(public.current_plan(s), 'free', 'no subscription is free');
  perform pg_temp.eq(public.current_plan(p), 'studio', 'active studio');
  perform public.upsert_subscription(p, 'sub_1', 'price_studio', 'studio', 'active', now() + interval '60 days', true);
  perform pg_temp.eq(public.current_plan(p), 'studio', 'canceled at period end keeps the plan until then');
  perform public.upsert_subscription(p, 'sub_1', 'price_studio', 'studio', 'past_due', now() + interval '60 days', false);
  perform pg_temp.eq(public.current_plan(p), 'studio', 'past_due keeps the plan while Stripe retries');
  perform public.upsert_subscription(p, 'sub_1', 'price_studio', 'studio', 'canceled', now() + interval '60 days', false);
  perform public.end_plan(p, 'sub_end:sub_1');
  perform pg_temp.eq(public.current_plan(p), 'free', 'ended subscription is free');
  perform pg_temp.eq((select plan_credits from public.wallets where user_id = p), 0, 'ending expires plan credits');
  -- they come back with a new subscription; a late event about the old one doesn't knock them off
  perform public.upsert_subscription(p, 'sub_2', 'price_power', 'power', 'active', now() + interval '30 days', false);
  perform pg_temp.eq((select credited_allowance from public.subscriptions where user_id = p), 0, 'new subscription starts a fresh tally');
  perform public.upsert_subscription(p, 'sub_1', 'price_studio', 'studio', 'canceled', now(), false);
  perform pg_temp.eq(public.current_plan(p), 'power', 'stale event for the old subscription ignored');
  raise notice 'ok   plan follows Stripe: cancel and past_due keep it to period end; stale events can''t downgrade a new subscription';
end $$;
reset role;

do $$ begin
  perform pg_temp.eq(
    (select count(*)::int from public.wallets w
      where w.plan_credits + w.pack_credits <> coalesce((select sum(delta) from public.credit_ledger l where l.user_id = w.user_id), 0)),
    0, 'wallets that disagree with their ledger');
  raise notice 'ok   every wallet still equals the sum of its ledger';
end $$;
