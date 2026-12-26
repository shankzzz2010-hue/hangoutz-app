#!/usr/bin/env bash
# One encrypted backup of the database: dump, encrypt, prove it opens again, keep only the encrypted
# file. Any missing secret, empty table list or failed step ends with an error.
#
#   SUPABASE_DB_URL=... BACKUP_PASSPHRASE=... scripts/backup.sh <folder>
#
# Set PG_DOCKER=1 to use Postgres 17 from Docker (the live database's version) instead of a local
# one. Photos live in Storage, not in the database, so they are not in this file.
set -euo pipefail
umask 077

fail() { echo "::error::$1" >&2; exit 1; }
[ -n "${SUPABASE_DB_URL:-}" ] || fail "SUPABASE_DB_URL is not set, so nothing was backed up."
[ -n "${BACKUP_PASSPHRASE:-}" ] || fail "BACKUP_PASSPHRASE is not set, so nothing was backed up."
[ "${#BACKUP_PASSPHRASE}" -ge 16 ] || fail "BACKUP_PASSPHRASE is too short: use at least 16 characters."

OUT="$(mkdir -p "${1:?folder}" && cd "$1" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# The dump and the row counts come from the same snapshot, so they always agree.
cat > "$WORK/dump.sql" <<'SQL'
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
begin isolation level repeatable read read only;
select pg_export_snapshot() as snap \gset
\setenv SNAP :snap
\o counts.txt
select n.nspname || '.' || c.relname || ' ' ||
       (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I', n.nspname, c.relname), false, true, '')))[1]
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('r', 'p') and n.nspname in ('public', 'auth', 'storage') order by 1;
\o
\! pg_dump "$SUPABASE_DB_URL" --snapshot="$SNAP" --format=custom --no-owner --no-privileges --schema=public --schema=auth --schema=storage --file=database.dump || touch failed
commit;
SQL
# The address goes in through the environment, never on a command line that a log could show.
RUN='cd "$WORKDIR" && psql "$SUPABASE_DB_URL" -X -f dump.sql && test ! -e failed && pg_restore --list database.dump > contents.txt'
if [ -n "${PG_DOCKER:-}" ]; then
  docker run --rm --user "$(id -u):$(id -g)" -e SUPABASE_DB_URL -e WORKDIR=/work -v "$WORK:/work" \
    postgres:17 bash -c "$RUN" || fail "The database could not be dumped."
else
  WORKDIR="$WORK" bash -c "$RUN" || fail "The database could not be dumped."
fi

[ -s "$WORK/database.dump" ] || fail "The dump is empty."
grep -q 'TABLE DATA public profiles' "$WORK/contents.txt" || fail "The dump has no profiles table."
grep -Eq '^public\.places [1-9]' "$WORK/counts.txt" || fail "The dump has no places in it."

FILE="$OUT/hangoutz-$(date -u +%Y%m%d-%H%M).tar.gpg"
crypt() { gpg --batch --yes --quiet --homedir "$WORK/gpg" --pinentry-mode loopback --passphrase-fd 3 "$@" 3<<<"$BACKUP_PASSPHRASE"; }
mkdir -m 700 "$WORK/gpg"
tar -C "$WORK" -cf - database.dump counts.txt |
  crypt --symmetric --cipher-algo AES256 --s2k-digest-algo SHA512 --s2k-count 65011712 -o "$FILE" ||
  fail "The file could not be encrypted."
# Open it again before trusting it.
crypt --decrypt "$FILE" | tar -xOf - database.dump | cmp - "$WORK/database.dump" ||
  fail "The encrypted file does not open to the same dump."
echo "Encrypted backup: $(basename "$FILE"), $(du -h "$FILE" | cut -f1), $(wc -l < "$WORK/counts.txt") tables"
