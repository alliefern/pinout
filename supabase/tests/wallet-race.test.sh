#!/usr/bin/env bash
# Two spends at the same instant against a balance that covers one: exactly one succeeds.
# Uses the database run.sh started (PGHOST/PGPORT are exported there).
set -euo pipefail
q() { psql -X -q -t -A -v ON_ERROR_STOP=1 "$@"; }
uid=$(q -c "insert into auth.users (email) values ('race@test.local') returning id" | head -1)
q -c "update public.profiles set handle = 'racer' where id = '$uid'" >/dev/null
# exactly 3 credits: one premium image
q -c "select public._wallet_lock('$uid'); update public.wallets set pack_credits = 3 where user_id = '$uid';" >/dev/null
q -c "insert into public.credit_ledger (user_id, delta, pack_delta, bucket, reason, plan_credits_after, pack_credits_after, note) values ('$uid', 3, 3, 'pack', 'adjust', 0, 3, 'race setup')" >/dev/null

spend() {
  # each session waits for the same wall-clock instant, then spends with its own key
  psql -X -q -t -A -c "set role service_role; select pg_sleep(greatest(0, extract(epoch from (date_trunc('second', now()) + interval '2 seconds' - clock_timestamp())))); select * from public.spend_credits('$uid', 'characters', 'premium_image', null, 'race-$1-key');" 2>&1
}
spend one > /tmp/race-one.$$ & p1=$!
spend two > /tmp/race-two.$$ & p2=$!
wait $p1 || true; wait $p2 || true
ok=$(cat /tmp/race-one.$$ /tmp/race-two.$$ | grep -c "|f$" || true)
denied=$(cat /tmp/race-one.$$ /tmp/race-two.$$ | grep -c "insufficient_credits" || true)
rm -f /tmp/race-one.$$ /tmp/race-two.$$
left=$(q -c "select pack_credits from public.wallets where user_id = '$uid'")
spends=$(q -c "select count(*) from public.credit_ledger where user_id = '$uid' and reason = 'spend'")
[ "$ok" = 1 ] && [ "$denied" = 1 ] && [ "$left" = 0 ] && [ "$spends" = 1 ] || { echo "ok=$ok denied=$denied left=$left spends=$spends"; exit 1; }
echo "two simultaneous spends on a one-spend balance: 1 charged, 1 refused (insufficient_credits), balance 0"

# same idempotency key fired twice at once: one charge
q -c "update public.wallets set pack_credits = 6 where user_id = '$uid'; insert into public.credit_ledger (user_id, delta, pack_delta, bucket, reason, plan_credits_after, pack_credits_after, note) values ('$uid', 6, 6, 'pack', 'adjust', 0, 6, 'race setup 2')" >/dev/null
same() { psql -X -q -t -A -c "set role service_role; select pg_sleep(greatest(0, extract(epoch from (date_trunc('second', now()) + interval '2 seconds' - clock_timestamp())))); select * from public.spend_credits('$uid', 'characters', 'premium_image', null, 'race-same-key');" 2>&1; }
same > /dev/null & p1=$!; same > /dev/null & p2=$!; wait $p1; wait $p2
left=$(q -c "select pack_credits from public.wallets where user_id = '$uid'")
[ "$left" = 3 ] || { echo "same-key double fire left $left, want 3"; exit 1; }
echo "same idempotency key fired twice at once: charged once"
