#!/usr/bin/env bash
# Every edge function has an import map (without one it typechecks but fails to bundle on Supabase)
# and typechecks. Used by CI and by `pnpm check:all`.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
for f in supabase/functions/*/index.ts; do
  n=$(basename "$(dirname "$f")")
  grep -A3 -F "[functions.$n]" supabase/config.toml | grep -q '^import_map' ||
    { echo "$n has no import_map in supabase/config.toml"; exit 1; }
done
cd supabase/functions && deno check --frozen */index.ts
