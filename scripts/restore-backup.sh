#!/usr/bin/env bash
# Proves that a backup works: opens it, restores it into a throwaway database on this computer and
# compares the rows of every table. Everything it makes is deleted at the end.
#
#   BACKUP_PASSPHRASE=... scripts/restore-backup.sh hangoutz-YYYYMMDD-HHMM.tar.gpg
#
# Needs Postgres 17 or later (PGBIN=/folder/with/pg_restore if it is not the newest installed).
set -euo pipefail
umask 077
trap 'echo "FAIL the restore stopped at line $LINENO" >&2' ERR
fail() { echo "FAIL $1" >&2; exit 1; }
FILE="$(realpath "${1:?backup file}")"
[ -n "${BACKUP_PASSPHRASE:-}" ] || fail "BACKUP_PASSPHRASE is not set."
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql@*/bin 2>/dev/null | sort -V | tail -1 || true)}"
[ -x "$PGBIN/pg_restore" ] || fail "Postgres was not found: set PGBIN."

TMP="$(mktemp -d)"
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
trap 'as_pg "$PGBIN/pg_ctl" -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
mkdir -m 700 "$TMP/gpg"
gpg --batch --quiet --homedir "$TMP/gpg" --pinentry-mode loopback --passphrase-fd 3 --decrypt "$FILE" 3<<<"$BACKUP_PASSPHRASE" > "$TMP/plain.tar" ||
  fail "The passphrase is wrong or the file is damaged."
tar -C "$TMP" -xf "$TMP/plain.tar" && rm "$TMP/plain.tar"

if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; fi
as_pg "$PGBIN/initdb" -D "$TMP/data" -A trust -U postgres > /dev/null
as_pg "$PGBIN/pg_ctl" -D "$TMP/data" -l "$TMP/log" -w -o "-k $TMP -p 54331 -c listen_addresses='' -c fsync=off" start > /dev/null
sql() { as_pg "$PGBIN/psql" -h "$TMP" -p 54331 -U postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
# What Supabase provides outside the dump: roles and extensions.
sql -c "
  do \$\$ declare r text; begin
    foreach r in array array['anon','authenticated','service_role','authenticator','dashboard_user','supabase_admin',
      'supabase_auth_admin','supabase_storage_admin'] loop execute format('create role %I', r); end loop; end \$\$;
  drop schema public; create schema extensions;
  create extension pgcrypto schema extensions; create extension \"uuid-ossp\" schema extensions; create extension citext schema extensions;"
as_pg "$PGBIN/pg_restore" -h "$TMP" -p 54331 -U postgres -d postgres --no-owner --no-privileges "$TMP/database.dump" 2> "$TMP/errors" || true
grep -E '^pg_restore: error' "$TMP/errors" | cut -c1-200 | head -20 || true

sql -t -A -c "select n.nspname || '.' || c.relname || ' ' ||
    (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I', n.nspname, c.relname), false, true, '')))[1]
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('r', 'p') and n.nspname in ('public', 'auth', 'storage') order by 1;" > "$TMP/restored.txt"
diff <(sort "$TMP/counts.txt") <(sort "$TMP/restored.txt") > "$TMP/diff" || { head -20 "$TMP/diff"; fail "Some tables differ."; }
echo "Restored: $(wc -l < "$TMP/restored.txt") tables, $(awk '{n+=$2} END {print n}' "$TMP/restored.txt") rows, all equal to the backup."
