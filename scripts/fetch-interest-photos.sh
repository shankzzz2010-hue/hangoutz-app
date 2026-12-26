#!/usr/bin/env bash
# Puts the "What do you like doing?" photos into a built website, so it serves them itself.
#   fetch-interest-photos.sh <built folder> site   the ones that are not in our storage
#   PHOTOS=<public bucket address> fetch-interest-photos.sh <built folder> all   every one (the demo)
# From data/curated/interest-images.tsv. A photo that will not download leaves its colour tile.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
OUT="$1/interest-images"
mkdir -p "$OUT"
AGENT='HangoutzBuild/1 (+https://hangoutz.pages.dev)'
ON_SITE=' barre.jpg pickleball.jpg laser_tag.jpg '
one() { # file, source page
  local from
  if [[ "$ON_SITE" == *" $1 "* ]]; then
    from="https://commons.wikimedia.org/wiki/Special:FilePath/${2##*/File:}?width=500"
  elif [ "$MODE" = all ]; then
    from="$PHOTOS/$1"
  else
    return 0
  fi
  if curl -fsSL --retry 3 -A "$AGENT" -o "$OUT/$1.part" "$from" && file -b --mime-type "$OUT/$1.part" | grep -q '^image/'; then
    mv "$OUT/$1.part" "$OUT/$1"
  else
    rm -f "$OUT/$1.part"
    echo "NOTE  no photo: $1"
  fi
}
export -f one
export OUT AGENT ON_SITE PHOTOS="${PHOTOS:-}" MODE="$2"
tail -n +2 data/curated/interest-images.tsv | awk -F'\t' '{print $2 "|" $6}' |
  xargs -P 8 -d '\n' -I{} bash -c 'one "${1%%|*}" "${1#*|}"' _ {}
echo "PHOTOS  $(find "$OUT" -name '*.jpg' | wc -l) in $OUT"
