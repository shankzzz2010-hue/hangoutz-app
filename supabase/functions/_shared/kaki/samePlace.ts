// GENERATED from packages/shared/src/samePlace.ts by scripts/sync-functions-shared.mjs. Do not edit.
import { haversineMetres } from './geo.ts';

const GENERIC = new Set(
  'the and of at sg singapore pte ltd restaurant cafe coffee shop store house kitchen bar bakery food outlet'.split(
    ' ',
  ),
);
const words = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f’']/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * Is Google's answer the business we asked about (ADR-092)? Within 80 m, and every word of the
 * shorter name is in the longer one, including a word that is not merely "cafe" or "shop".
 * A missed photo is fine; somebody else's photo is not.
 */
export function samePlace(
  ours: { name: string; lat: number; lng: number },
  theirs: { name: string; lat: number; lng: number },
): boolean {
  if (haversineMetres(ours, theirs) > 80) return false;
  const [short, long] = [words(ours.name), words(theirs.name)].sort((a, b) => a.length - b.length);
  if (!short!.some((w) => !GENERIC.has(w))) return false;
  if (short!.length === 1 && long!.length > 1 && !long!.slice(1).every((w) => GENERIC.has(w)))
    return false;
  return short!.every((w) => long!.includes(w));
}
