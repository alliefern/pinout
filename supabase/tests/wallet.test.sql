-- Wallet rules from migration 0014. Each block raises on failure; NOTICE "ok ..." lines are the passing checks.
\set ON_ERROR_STOP 1
\i supabase/tests/helpers.sql

select pg_temp.new_user('ada') as a, pg_temp.new_user('bo') as b, pg_temp.new_user('cy', true) as admin \gset
insert into auth.users (email) values ('nohandle@test.local') returning id as nohandle \gset

-- ---------------------------------------------------------------- starter credits
select pg_temp.as_user(:'a');
select public.ensure_wallet();
select public.ensure_wallet();
select public.ensure_wallet();
do $$ begin
  perform pg_temp.eq((select pack_credits from public.wallets), 5, 'starter pack credits');
  perform pg_temp.eq((select count(*)::int from public.credit_ledger where reason = 'starter'), 1, 'starter rows');
  raise notice 'ok   5 starter credits, once, however many times ensure_wallet runs';
end $$;
reset role;

select pg_temp.as_user(:'nohandle');
do $$ begin
  perform pg_temp.expect_error('select public.ensure_wallet()', 'not_onboarded');
  raise notice 'ok   no handle, no starter credits';
end $$;
reset role;

-- ---------------------------------------------------------------- the browser can't touch money
select pg_temp.as_user(:'b');
select public.ensure_wallet();
do $$
declare a uuid := (select id from public.profiles where handle = 'ada');
begin
  perform pg_temp.eq((select count(*)::int from public.wallets), 1, 'b sees only their own wallet');
  perform pg_temp.eq((select count(*)::int from public.credit_ledger where user_id = a), 0, 'b reads none of a''s ledger');
  perform pg_temp.expect_error('update public.wallets set pack_credits = 999', 'permission denied');
  perform pg_temp.expect_error(format('insert into public.wallets (user_id, pack_credits) values (%L, 999)', gen_random_uuid()), 'permission denied');
  perform pg_temp.expect_error(format('insert into public.credit_ledger (user_id, delta, bucket, reason, plan_credits_after, pack_credits_after) values (%L, 999, ''pack'', ''adjust'', 0, 999)', auth.uid()), 'permission denied');
  perform pg_temp.expect_error('delete from public.credit_ledger', 'permission denied');
  perform pg_temp.expect_error('update public.credit_costs set credits = 1', 'permission denied');
  perform pg_temp.expect_error(format('select public.spend_credits(%L, ''characters'', ''standard_image'', null, ''client-try-123'')', auth.uid()), 'permission denied');
  perform pg_temp.expect_error(format('select public.grant_pack_credits(%L, 100, ''client-try-456'')', auth.uid()), 'permission denied');
  perform pg_temp.expect_error(format('select public.grant_plan_credits(%L, 450, now(), ''client-try-789'')', auth.uid()), 'permission denied');
  perform pg_temp.expect_error('select public.refund_credits(gen_random_uuid(), ''x'')', 'permission denied');
  perform pg_temp.expect_error(format('select public.admin_grant_credits(%L, 50, ''nice try'')', auth.uid()), 'admin_only');
  raise notice 'ok   browser role: reads only its own rows, can''t write wallet or ledger, can''t spend, grant or refund';
end $$;
reset role;

set role anon;
do $$ begin
  perform pg_temp.eq((select count(*)::int from public.wallets), 0, 'anon sees no wallets');
  perform pg_temp.expect_error('select public.ensure_wallet()', 'permission denied');
  raise notice 'ok   signed-out role sees nothing and can''t create a wallet';
end $$;
reset role;

-- ---------------------------------------------------------------- spend order, prices from the table
select pg_temp.as_service();
select public.grant_plan_credits(:'a', 2, now() + interval '30 days', 'in_test_1');
do $$
declare a uuid := (select id from public.profiles where handle = 'ada'); r record;
begin
  perform pg_temp.eq((select plan_credits from public.wallets where user_id = a), 2, 'plan credits granted');
  select * into r from public.spend_credits(a, 'characters', 'standard_image', null, 'spend-a-0001');
  perform pg_temp.eq(r.credits, 1, 'standard costs 1 (from credit_costs)');
  perform pg_temp.eq((r.plan_credits, r.pack_credits)::text, '(1,5)', 'first spend comes out of plan credits');
  select * into r from public.spend_credits(a, 'characters', 'premium_image', null, 'spend-a-0002');
  perform pg_temp.eq(r.credits, 3, 'premium costs 3');
  perform pg_temp.eq((r.plan_credits, r.pack_credits)::text, '(0,3)', 'then pack credits once plan runs out');
  perform pg_temp.eq((select bucket from public.credit_ledger where idempotency_key = 'spend-a-0002'), 'mixed', 'split spend is marked mixed');
  perform pg_temp.eq((select (plan_delta, pack_delta)::text from public.credit_ledger where idempotency_key = 'spend-a-0002'), '(-1,-2)', 'split recorded per bucket');
  perform pg_temp.expect_error(format('select * from public.spend_credits(%L, ''characters'', ''free_lunch'', null, ''spend-a-0003'')', a), 'unknown_action');
  perform pg_temp.expect_error(format('select * from public.spend_credits(%L, ''characters'', ''standard_image'', null, ''short'')', a), 'bad_idempotency_key');
  raise notice 'ok   plan credits first, then pack; price comes from credit_costs; unknown actions refused';
end $$;

-- ---------------------------------------------------------------- idempotent spend, never below zero
do $$
declare a uuid := (select id from public.profiles where handle = 'ada'); r record;
begin
  select * into r from public.spend_credits(a, 'characters', 'premium_image', null, 'spend-a-0002');
  perform pg_temp.eq(r.replayed, true, 'repeat key is a replay');
  perform pg_temp.eq((select pack_credits from public.wallets where user_id = a), 3, 'replay charged nothing');
  perform pg_temp.eq((select count(*)::int from public.credit_ledger where idempotency_key = 'spend-a-0002'), 1, 'one ledger row per key');
  select * into r from public.spend_credits(a, 'characters', 'premium_image', null, 'spend-a-0004');
  perform pg_temp.eq(r.pack_credits, 0, 'spent down to zero');
  perform pg_temp.expect_error(format('select * from public.spend_credits(%L, ''characters'', ''standard_image'', null, ''spend-a-0005'')', a), 'insufficient_credits');
  perform pg_temp.eq((select (plan_credits, pack_credits)::text from public.wallets where user_id = a), '(0,0)', 'failed spend left the wallet alone');
  perform pg_temp.eq((select count(*)::int from public.credit_ledger where idempotency_key = 'spend-a-0005'), 0, 'failed spend wrote no ledger row');
  raise notice 'ok   same idempotency key charges once; balance never goes below zero';
end $$;

-- ---------------------------------------------------------------- refunds: exact, once
do $$
declare a uuid := (select id from public.profiles where handle = 'ada'); s uuid; r1 public.credit_ledger; r2 public.credit_ledger;
begin
  s := (select id from public.credit_ledger where idempotency_key = 'spend-a-0004');
  r1 := public.refund_credits(s, 'generation_failed');
  r2 := public.refund_credits(s, 'generation_failed');
  perform pg_temp.eq(r1.id, r2.id, 'second refund returns the first');
  perform pg_temp.eq((select pack_credits from public.wallets where user_id = a), 3, 'refunded exactly 3, once');
  perform pg_temp.eq((select count(*)::int from public.credit_ledger where refund_of = s), 1, 'one refund row');
  perform pg_temp.expect_error(format('select public.refund_credits(%L, ''x'')', r1.id), 'not_a_spend');
  raise notice 'ok   a refund gives back exactly what the spend took, and only once';
end $$;

-- ---------------------------------------------------------------- refund after a plan reset keeps the credits
do $$
declare a uuid := (select id from public.profiles where handle = 'ada'); s uuid; w record;
begin
  perform public.grant_plan_credits(a, 150, now() + interval '30 days', 'in_test_2');
  perform public.spend_credits(a, 'characters', 'premium_image', null, 'spend-a-0006');   -- 3 from plan
  s := (select id from public.credit_ledger where idempotency_key = 'spend-a-0006');
  -- the month rolls over before the job finishes failing
  perform public.grant_plan_credits(a, 150, now() + interval '60 days', 'in_test_3');
  perform public.refund_credits(s, 'timeout');
  select * into w from public.wallets where user_id = a;
  perform pg_temp.eq(w.plan_credits, 150, 'new period allowance untouched');
  perform pg_temp.eq(w.pack_credits, 6, 'plan portion came back as pack credits (3 + 3)');
  -- in_test_2 found 0 plan credits left (nothing to expire); in_test_3 expired the 147 unused
  perform pg_temp.eq((select string_agg(plan_delta::text, ',') from public.credit_ledger where user_id = a and reason = 'expire'), '-147', 'only unused plan credits expire at a reset');
  raise notice 'ok   refund after a plan reset lands in pack credits, so nothing is lost';
end $$;

-- ---------------------------------------------------------------- grants are idempotent
do $$
declare a uuid := (select id from public.profiles where handle = 'ada');
begin
  perform public.grant_plan_credits(a, 150, now() + interval '60 days', 'in_test_3');
  perform pg_temp.eq((select plan_credits from public.wallets where user_id = a), 150, 'repeat invoice grants nothing');
  perform public.grant_pack_credits(a, 100, 'cs_test_1');
  perform public.grant_pack_credits(a, 100, 'cs_test_1');
  perform pg_temp.eq((select pack_credits from public.wallets where user_id = a), 106, 'repeat pack grant grants nothing');
  perform public.grant_plan_credits(a, 300, null, 'in_test_upgrade', 'topup');
  perform pg_temp.eq((select plan_credits from public.wallets where user_id = a), 450, 'upgrade tops up on top of what is left');
  perform public.end_plan(a, 'sub_end_1');
  perform public.end_plan(a, 'sub_end_1');
  perform pg_temp.eq((select (plan_credits, pack_credits)::text from public.wallets where user_id = a), '(0,106)', 'ending the plan expires plan credits only');
  raise notice 'ok   plan, pack and end-of-plan grants are idempotent; packs are never touched';
end $$;

-- ---------------------------------------------------------------- lapsed plan credits expire on their own
do $$
declare b uuid := (select id from public.profiles where handle = 'bo'); r record;
begin
  perform public.grant_plan_credits(b, 150, now() - interval '3 days', 'in_test_lapsed');
  select * into r from public.spend_credits(b, 'characters', 'standard_image', null, 'spend-b-0001');
  perform pg_temp.eq((r.plan_credits, r.pack_credits)::text, '(0,4)', 'lapsed plan credits are not spendable');
  raise notice 'ok   plan credits past their period (plus a day of grace) expire instead of being spent';
end $$;
reset role;

-- ---------------------------------------------------------------- admin grants
select pg_temp.as_user(:'admin');
do $$
declare b uuid := (select id from public.profiles where handle = 'bo');
begin
  perform public.admin_grant_credits(b, 25, 'won the weekly', 'prize');
  perform public.admin_grant_credits(b, -4, 'typo fix');
  perform pg_temp.expect_error(format('select public.admin_grant_credits(%L, -999, ''too far'')', b), 'insufficient_credits');
  perform pg_temp.expect_error(format('select public.admin_grant_credits(%L, -5, ''negative prize'', ''prize'')', b), 'bad_amount');
  perform pg_temp.expect_error(format('select public.admin_grant_credits(%L, 5, ''x'', ''spend'')', b), 'bad_reason');
end $$;
reset role;
do $$
declare b uuid := (select id from public.profiles where handle = 'bo');
begin
  perform pg_temp.eq((select pack_credits from public.wallets where user_id = b), 25, 'admin prize + adjustment');
  perform pg_temp.eq((select created_by is not null from public.credit_ledger where user_id = b and reason = 'prize'), true, 'admin recorded');
  raise notice 'ok   admins can grant prizes and adjustments, never below zero';
end $$;

-- ---------------------------------------------------------------- every row balances
do $$ begin
  perform pg_temp.eq(
    (select count(*)::int from public.wallets w
      where w.plan_credits + w.pack_credits <> coalesce((select sum(delta) from public.credit_ledger l where l.user_id = w.user_id), 0)),
    0, 'wallets that disagree with their ledger');
  raise notice 'ok   every wallet equals the sum of its ledger';
end $$;
