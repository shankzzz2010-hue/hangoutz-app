#!/usr/bin/env bash
# The whole backup path on throwaway databases: back up, encrypt, decrypt, restore, compare rows,
# and check that every way it can go wrong stops it. Run with: pnpm test:backup
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
export PATH="$PGBIN:$PATH"
TMP="$(mktemp -d)"; chmod 755 "$TMP"
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
trap 'as_pg "$PGBIN/pg_ctl" -D "$TMP/pg/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
mkdir "$TMP/pg" "$TMP/out"
if [ "$(id -u)" = 0 ]; then chown postgres "$TMP/pg"; fi
as_pg "$PGBIN/initdb" -D "$TMP/pg/data" -A trust -U postgres > /dev/null
as_pg "$PGBIN/pg_ctl" -D "$TMP/pg/data" -l "$TMP/pg/log" -w -o "-k $TMP/pg -p 54330 -c listen_addresses='' -c fsync=off" start > /dev/null
URL="postgresql://postgres@/postgres?host=$TMP/pg&port=54330"
cat "$ROOT"/supabase/tests/00_supabase_shim.sql "$ROOT"/supabase/migrations/*.sql "$ROOT"/supabase/seed/seed.sql \
  "$ROOT"/supabase/tests/01_helpers.sql > "$TMP/all.sql"
echo "select tests.make_user('backup_probe');" >> "$TMP/all.sql"
psql "$URL" -X -q -v ON_ERROR_STOP=1 --set=client_min_messages=warning -f "$TMP/all.sql" > /dev/null

PASS="$(openssl rand -hex 24)"
refuses() { local what="$1"; shift; if "$@" > /dev/null 2>&1; then echo "FAIL accepted $what"; exit 1; else echo "ok   stops: $what"; fi; }
refuses "no database address" env BACKUP_PASSPHRASE="$PASS" SUPABASE_DB_URL= bash "$ROOT/scripts/backup.sh" "$TMP/out"
refuses "no passphrase" env BACKUP_PASSPHRASE= SUPABASE_DB_URL="$URL" bash "$ROOT/scripts/backup.sh" "$TMP/out"
refuses "a short passphrase" env BACKUP_PASSPHRASE=short SUPABASE_DB_URL="$URL" bash "$ROOT/scripts/backup.sh" "$TMP/out"
refuses "a wrong address" env BACKUP_PASSPHRASE="$PASS" SUPABASE_DB_URL="$URL-x" bash "$ROOT/scripts/backup.sh" "$TMP/out"
psql "$URL" -X -q -c 'create database empty'
refuses "an empty database" env BACKUP_PASSPHRASE="$PASS" SUPABASE_DB_URL="${URL/\/postgres?//empty?}" bash "$ROOT/scripts/backup.sh" "$TMP/out"
[ -z "$(ls "$TMP/out")" ] || { echo "FAIL a refused run left a file"; exit 1; }

BACKUP_PASSPHRASE="$PASS" SUPABASE_DB_URL="$URL" bash "$ROOT/scripts/backup.sh" "$TMP/out"
FILE="$(ls "$TMP"/out/*)"
[ "$(ls "$TMP/out" | wc -l)" = 1 ] || { echo "FAIL more than the encrypted file was left"; exit 1; }
if grep -aq 'backup_probe\|PGDMP' "$FILE"; then echo "FAIL readable text in the encrypted file"; exit 1; fi
echo "ok   nothing readable in the file"
# As the workflow runs it: the script has to find Postgres by itself.
env -u PGBIN BACKUP_PASSPHRASE="$PASS" bash "$ROOT/scripts/restore-backup.sh" "$FILE"
refuses "the wrong passphrase" env BACKUP_PASSPHRASE="${PASS}x" bash "$ROOT/scripts/restore-backup.sh" "$FILE"
cp "$FILE" "$TMP/bad.gpg"; printf 'xx' | dd of="$TMP/bad.gpg" bs=1 seek=5000 conv=notrunc 2> /dev/null
refuses "a damaged file" env BACKUP_PASSPHRASE="$PASS" bash "$ROOT/scripts/restore-backup.sh" "$TMP/bad.gpg"
echo "Backup path works end to end."
