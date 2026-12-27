#!/usr/bin/env bash
# Builds and publishes the website and the demo to Cloudflare Pages:
#   pnpm deploy:web preview    # https://preview.hangoutz.pages.dev and preview-demo, not the live site
#   pnpm deploy:web            # the live site and the demo
# Run `pnpm check:all` first. Needs .env (docs/deploying.md) and either `npx wrangler login` or
# CLOUDFLARE_API_TOKEN with CLOUDFLARE_ACCOUNT_ID. The "Deploy website" workflow runs this script.
# After each upload it checks the real address: the new files, deep links, headers and the map key.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
case "${1:-live}" in
  live) SITE=main DEMO=demo SITE_URL=https://hangoutz.pages.dev ;;
  preview) SITE=preview DEMO=preview-demo SITE_URL=https://preview.hangoutz.pages.dev ;;
  *) echo "Usage: pnpm deploy:web [live|preview]"; exit 1 ;;
esac
[ -f .env ] || { echo "No .env: see docs/deploying.md"; exit 1; }
publish() { npx --yes wrangler@4 pages deploy "$1" --project-name=hangoutz --branch="$2" --commit-dirty=true; }

look() { # built folder, address: prints what is wrong, nothing when all is well
  local url=$2 want page code head f
  want=$(grep -oE '/?(_expo|xpo)/[^"?]+\.js' "$1/index.html" | tail -1)
  # A page address opened directly must give the app just built, not an error page or the old one.
  for page in / /plan/ai /legal/privacy /p/no-such-code; do
    code=$(curl -sS -o /tmp/deploy-check.html -w '%{http_code}' "$url$page" || true)
    { [ "$code" = 200 ] && grep -qF "$want" /tmp/deploy-check.html; } || echo "$url$page gave $code without the new files"
  done
  head=$(curl -sSI "$url/" | tr -d '\r' || true)
  for f in content-security-policy strict-transport-security x-content-type-options x-frame-options referrer-policy; do
    grep -qi "^$f:" <<<"$head" || echo "$url sends no $f header"
  done
  # Every script the page starts with, at the exact address the page uses.
  while read -r f; do
    head=$(curl -sSI "$url/${f#/}" | tr -d '\r' || true)
    grep -qi '^content-type:.*javascript' <<<"$head" || echo "$f is not served as JavaScript"
    if grep -qi '^cache-control:.*immutable' <<<"$head"; then echo "$f is kept too long"; fi
  done < <(grep -oE '/?(_expo|xpo)/[^"]+\.js[^"]*' "$1/index.html")
}

check() { # A new version takes a while to reach every Cloudflare machine: allow two minutes.
  local wrong
  for _ in $(seq 1 24); do
    wrong=$(look "$1" "$2")
    [ -z "$wrong" ] && { echo "LIVE  $2 (new files, deep links, headers)"; return 0; }
    sleep 5
  done
  sed 's/^/FAIL  /' <<<"$wrong"
  return 1
}

pnpm -s web:build
bash scripts/fetch-interest-photos.sh dist-web site
publish dist-web $SITE
check dist-web $SITE_URL
# The door to the AI reader must be there, and shut to anyone without its secret.
[ "$(curl -sS -X POST -H 'Content-Type: application/json' -d '{}' "$SITE_URL/api/planner-ai")" = '{"error":"Not found"}' ] &&
  echo "LIVE  $SITE_URL/api/planner-ai is up and closed to strangers" ||
  { echo "FAIL  $SITE_URL/api/planner-ai did not answer as expected"; exit 1; }
MAP_KEY=${EXPO_PUBLIC_GOOGLE_MAPS_KEY:-$(sed -n 's/^EXPO_PUBLIC_GOOGLE_MAPS_KEY=//p' .env | tr -d "\"'")}
if [ -z "$MAP_KEY" ]; then
  echo "NOTE  no Google map key in this build: plans with Google places would show no map"
  [ "${1:-live}" = preview ] || exit 1
else
  f=$(grep -rlF -- "$MAP_KEY" dist-web | head -1)
  # Read whole first: `grep -q` hangs up early, which made curl fail on a key that was there. The new
  # file can take a few seconds to reach every Cloudflare server, so it is asked for up to five times.
  found=
  for _ in 1 2 3 4 5; do
    got=$(curl -fsS "$SITE_URL/$(sed 's/\[/%5B/g; s/\]/%5D/g' <<<"${f#dist-web/}")" || true)
    grep -qF -- "$MAP_KEY" <<<"$got" && found=1 && break
    sleep 6
  done
  [ -n "$found" ] && echo "LIVE  $SITE_URL has the map key" ||
    { echo "FAIL  the map key is not on $SITE_URL"; exit 1; }
fi

PHOTO_BASE=$(sed -n 's/^EXPO_PUBLIC_SUPABASE_URL=//p' .env | tr -d "\"'")/storage/v1/object/public/interest-images
# The demo must never see the real database's address, so .env is out of the way while it builds.
KEEP=$(mktemp -d)
trap 'if [ -f "$KEEP/env" ]; then mv "$KEEP/env" .env; fi' EXIT
mv .env "$KEEP/env"
# Real map tiles: this is a website of our own, not the sandboxed preview.
EXPO_PUBLIC_MAP_TILES=on env -u EXPO_PUBLIC_SUPABASE_URL -u EXPO_PUBLIC_SUPABASE_ANON_KEY -u EXPO_PUBLIC_GOOGLE_MAPS_KEY \
  pnpm -s preview:build dist-demo
PHOTOS="$PHOTO_BASE" bash scripts/fetch-interest-photos.sh dist-demo all
node scripts/web-headers.mjs dist-demo
mv "$KEEP/env" .env
publish dist-demo $DEMO
check dist-demo https://$DEMO.hangoutz.pages.dev
