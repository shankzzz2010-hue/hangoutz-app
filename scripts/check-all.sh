#!/usr/bin/env bash
# The full local check, including everything GitHub used to run: `pnpm check:all`.
# GitHub's free minutes are limited (CLAUDE.md, Appendix A), so this runs before any push, and it
# counts as "checks passed" if GitHub Actions has run out. Prints a short table; logs stay in a
# temporary folder. Exits 1 if anything failed.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
LOGS=$(mktemp -d)
FAILED=0
declare -a NAMES PIDS

start() { # name, command
  (bash -c "$2" >"$LOGS/$1.log" 2>&1; echo $? >"$LOGS/$1.code") &
  NAMES+=("$1") PIDS+=($!)
}
finish() {
  wait "${PIDS[@]}"
  for n in "${NAMES[@]}"; do
    if [ "$(cat "$LOGS/$n.code")" = 0 ]; then
      echo "PASS  $n  $(grep -E '^ *Tests:? |^DB tests|passed' "$LOGS/$n.log" | tail -1 | sed 's/\x1b\[[0-9;]*m//g' | tr -s ' ')"
    else
      FAILED=1
      echo "FAIL  $n"
      tail -25 "$LOGS/$n.log"
    fi
  done
  NAMES=() PIDS=()
}

echo "check:all on $(git rev-parse --short HEAD)$(git diff --quiet HEAD || echo ' plus uncommitted changes'), $(date -u '+%Y-%m-%d %H:%M UTC')"
# Rewrites generated files, so it goes first and alone.
start generated-files 'before=$(git diff | sha256sum); pnpm -s map:build && pnpm -s functions:sync && node scripts/build-seed.mts && [ "$before" = "$(git diff | sha256sum)" ]'
finish
start types 'pnpm -s typecheck'
start app-tests 'pnpm -s test --maxWorkers=2'
start shared-tests 'pnpm -s test:shared'
finish
start lint 'pnpm -s lint'
start formatting 'pnpm -s format:check'
start admin-tests 'pnpm -s test:admin'
start edge-functions 'bash scripts/check-functions.sh'
start database 'pnpm -s test:db'
start backup-path 'pnpm -s test:backup'
finish
start admin-build 'pnpm -s admin:build'
start website-build 'pnpm -s web:build'
finish
echo "logs: $LOGS"
exit $FAILED
