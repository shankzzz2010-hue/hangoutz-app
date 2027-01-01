#!/usr/bin/env bash
# Makes the public copy of the code: what the app needs to be tested, built and released, as files
# with no history. Notes, reports, benchmarks, founder to-dos and the backup job stay in the
# private project. Usage: scripts/public-copy.sh <empty folder>
set -euo pipefail
out="${1:?usage: public-copy.sh <empty folder>}"
mkdir -p "$out"
[ -z "$(ls -A "$out" | grep -v '^\.git$' || true)" ] || { echo "$out is not empty"; exit 1; }
cd "$(git rev-parse --show-toplevel)"
# Named one by one, so a new file at the top is private until it is added here.
git archive HEAD -- app src admin packages functions public assets data scripts \
  supabase/functions supabase/migrations supabase/tests supabase/seed supabase/config.toml \
  .github/workflows/ci.yml .github/workflows/ci-db.yml .github/workflows/deploy-db.yml \
  .github/workflows/deploy-functions.yml .github/workflows/fill-addresses.yml .github/workflows/open-hours.yml .github/workflows/deploy-web.yml \
  app.json eas.json eslint.config.js jest.config.js jest.setup.ts package.json pnpm-lock.yaml \
  pnpm-workspace.yaml tsconfig.json .prettierrc.json .prettierignore .npmrc .gitignore .env.example \
  | tar -x -C "$out"
# Only the lists the app is built from. The raw ones, some gathered from other sites, stay private.
find "$out/data/curated" -type f ! -name facilities.tsv ! -name official-hours.tsv ! -name open-addresses.tsv ! -name open-moves.tsv ! -name pins-ask.json ! -name pins-doubted.json ! -name pins-settled.json ! -name pins-unproven.json ! -name open-closed.tsv ! -name interests.tsv ! -name place-lines.tsv \
  ! -name place-kinds.tsv ! -name interest-images.tsv ! -name onemap-malls.json -delete
cat > "$out/README.md" <<'R'
# Hangoutz

Find things to do in Singapore, and plan them with friends: https://hangoutz.pages.dev

Expo (React Native and web), TypeScript, Supabase and Cloudflare Pages.

    pnpm install
    pnpm start        # demo mode: no keys needed
    pnpm check

No licence is given: the code is here to read, and all rights are reserved.
R
