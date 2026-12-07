#!/usr/bin/env bash
# Database tests. Spins up a throwaway local Postgres, applies a stub of the
# Supabase bits we use, then every migration in order (twice, where they're
# meant to be idempotent), then runs the tests.
#
#   bash supabase/tests/run.sh
#
# Needs the Postgres 15+ server binaries (initdb, pg_ctl, psql). Set PG_BIN if
# they're not on PATH. Run as a normal user (or as root with a "postgres" user).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
PG_BIN="${PG_BIN:-$(dirname "$(command -v initdb 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1)")}"
[ -x "$PG_BIN/initdb" ] || { echo "Can't find initdb. Set PG_BIN to your Postgres bin folder."; exit 1; }

as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }

tmp="$(mktemp -d)"
[ "$(id -u)" = 0 ] && chown postgres "$tmp"
port="${PG_TEST_PORT:-54329}"
cleanup() { as_pg "$PG_BIN/pg_ctl" -D "$tmp/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT

as_pg "$PG_BIN/initdb" -D "$tmp/data" -U postgres -A trust >/dev/null
as_pg "$PG_BIN/pg_ctl" -D "$tmp/data" -o "-p $port -k $tmp -c listen_addresses='' -c wal_level=logical" -l "$tmp/log" -w start >/dev/null

export PGHOST="$tmp" PGPORT="$port" PGUSER=postgres PGDATABASE=postgres
psqlq() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }

psqlq -f "$here/stub-supabase.sql" >/dev/null
for f in "$repo"/supabase/migrations/*.sql; do
  psqlq -f "$f" >/dev/null 2>"$tmp/err" || { echo "FAIL applying $(basename "$f")"; cat "$tmp/err"; exit 1; }
done
echo "ok   migrations 0001+ applied"

# Our migrations (0016 on) must survive a second run.
for f in "$repo"/supabase/migrations/00{1[6-9],[2-9]}*.sql; do
  [ -e "$f" ] || continue
  psqlq -f "$f" >/dev/null 2>"$tmp/err" || { echo "FAIL re-running $(basename "$f")"; cat "$tmp/err"; exit 1; }
done
echo "ok   0016+ re-run cleanly"

cd "$repo"
status=0
shopt -s nullglob
for t in "$here"/*.test.sql; do
  if out="$(psqlq -f "$t" 2>&1)"; then
    echo "ok   $(basename "$t")"
    echo "$out" | grep -E "^(psql:.*)?NOTICE:  ok" | sed 's/.*NOTICE:  /       /' || true
  else
    echo "FAIL $(basename "$t")"; echo "$out" | tail -20; status=1
  fi
done
for t in "$here"/*.test.sh; do
  if out="$(bash "$t" 2>&1)"; then echo "ok   $(basename "$t")"; echo "$out" | sed 's/^/       /'; else echo "FAIL $(basename "$t")"; echo "$out" | tail -20; status=1; fi
done
exit $status
