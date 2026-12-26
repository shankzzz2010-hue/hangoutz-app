#!/usr/bin/env bash
# Runs every migration, the seed and the RLS/RPC tests against a throwaway Postgres.
#
#   pnpm test:db                      # starts a temporary local cluster (needs Postgres 15+ installed)
#   DATABASE_URL=postgres://... pnpm test:db   # uses an existing server (superuser), creates kaki_test
#
# Never point DATABASE_URL at your Supabase project: the test shim creates fake auth objects.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB=kaki_test
CLEANUP=""

run_as_pg() {
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}

if [ -n "${DATABASE_URL:-}" ]; then
  psql "$DATABASE_URL" -q -c "drop database if exists $DB" -c "create database $DB"
  CONN="${DATABASE_URL%/*}/$DB"
else
  PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
  [ -n "$PGBIN" ] || PGBIN="$(dirname "$(command -v initdb || command -v pg_ctl)")"
  TMP="$(mktemp -d)"
  [ "$(id -u)" = "0" ] && chown postgres "$TMP"
  run_as_pg "$PGBIN/initdb" -D "$TMP/data" -A trust -U postgres >/dev/null
  run_as_pg "$PGBIN/pg_ctl" -D "$TMP/data" -l "$TMP/log" -w \
    -o "-k $TMP -p 54329 -c listen_addresses='' -c fsync=off" start >/dev/null
  CLEANUP="$TMP"
  trap 'run_as_pg "$PGBIN/pg_ctl" -D "$CLEANUP/data" -m immediate stop >/dev/null; rm -rf "$CLEANUP"' EXIT
  run_as_pg psql -h "$TMP" -p 54329 -U postgres -q -c "create database $DB"
  CONN="postgresql://postgres@/$DB?host=$TMP&port=54329"
fi

PSQL=(psql "$CONN" -X -q -v ON_ERROR_STOP=1 --set=client_min_messages=warning)
if [ -z "${DATABASE_URL:-}" ]; then PSQL=(run_as_pg "${PSQL[@]}"); fi

echo "Applying shim, migrations and seed"
"${PSQL[@]}" -f "$ROOT/supabase/tests/00_supabase_shim.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  "${PSQL[@]}" -f "$f"
done
"${PSQL[@]}" -f "$ROOT/supabase/seed/seed.sql"
"${PSQL[@]}" -f "$ROOT/supabase/seed/community-clubs.sql"
"${PSQL[@]}" -f "$ROOT/supabase/seed/mall-directory.sql"
"${PSQL[@]}" -f "$ROOT/supabase/seed/interests.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/01_helpers.sql"

pass=0
for f in "$ROOT"/supabase/tests/[1-9]*_test.sql; do
  name="$(basename "$f")"
  out="$("${PSQL[@]}" --set=client_min_messages=notice -f "$f" 2>&1)" || {
    echo "$out" | grep -v '^$'
    echo "FAIL $name"
    exit 1
  }
  n="$(echo "$out" | grep -c 'NOTICE:  ok' || true)"
  pass=$((pass + n))
  echo "ok   $name ($n checks)"
done
# The PDPA export script (supabase/scripts) must run against the current schema.
out="$( { echo "begin; select tests.as_owner(); select tests.activate_samples(2);
  select tests.make_user('export_probe');
  insert into hearts (user_id, place_id) select id, tests.place(1) from profiles where username = 'export_probe';";
  sed "s/REPLACE_WITH_USERNAME/export_probe/" "$ROOT/supabase/scripts/export-user-data.sql";
  echo "rollback;"; } | "${PSQL[@]}" -t -A 2>&1)" || { echo "$out"; echo "FAIL export-user-data.sql"; exit 1; }
echo "$out" | grep -q '"username": "export_probe"' && echo "$out" | grep -q '"hearts": \[' || {
  echo "$out"; echo "FAIL export-user-data.sql output"; exit 1; }
echo "ok   export-user-data.sql"
echo "All database tests passed: $pass checks"
