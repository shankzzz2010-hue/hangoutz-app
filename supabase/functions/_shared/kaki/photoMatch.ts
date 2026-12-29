// GENERATED from packages/shared/src/photoMatch.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Is this Wikimedia Commons file certainly a photo of this exact place? (ADR-076)
 *
 * Used by the weekly search, where nobody looks before a photo goes up, so it says no whenever it
 * is not sure. The file must be named after the place and nothing else: "Snow City Singapore, 02"
 * fits Snow City, "Chinese lion dance in Maxwell Food Centre" does not fit Maxwell Food Centre.
 */
export type PhotoFile = {
  title: string;
  width: number;
  height: number;
  mime: string;
  licence: string;
  author: string;
  /** Description and categories, as plain text. */
  text: string;
  takenOn: string;
  lat: number | null;
  lng: number | null;
};

const LICENCE = /^(CC0|Public domain|CC BY(-SA)? \d\.\d)$/;
/** The only other words a file name may have. */
const PLAIN = new Set(
  (
    'the a at in of on by from and to with singapore sg exterior interior entrance facade front side ' +
    'main view inside outside building night day daytime evening dusk dawn morning afternoon sunset ' +
    'sunrise panorama panoramic aerial img image photo flickr panoramio jan feb mar apr may jun jul ' +
    'aug sep sept oct nov dec january february march april june july august september october ' +
    'november december'
  ).split(' '),
);

export const photoWords = (s: string): string[] =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f’']/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const metres = (aLat: number, aLng: number, bLat: number, bLng: number) =>
  Math.hypot(aLat - bLat, aLng - bLng) * 111_000;

export function photoFits(
  place: { name: string; lat: number; lng: number },
  f: PhotoFile,
): boolean {
  if (f.mime !== 'image/jpeg' || f.width < 1000 || f.width < f.height || f.width > f.height * 2.5)
    return false;
  if (!LICENCE.test(f.licence)) return false;
  if (f.licence.startsWith('CC BY') && !f.author.trim()) return false;
  const year = Number(/\b(1[89]\d\d|20\d\d)\b/.exec(f.takenOn)?.[1] ?? 0);
  if (year && year < 2005) return false;

  // Words we cannot read are dropped, so "火锅 @ Marina Square" would pass as the mall itself.
  if (/[^\P{L}\p{Script=Latin}]/u.test(place.name)) return false;

  const name = photoWords(place.name);
  // One word ("Padang") or a bare number is too common to prove anything.
  if (name.filter((w) => !PLAIN.has(w) && !/^\d+$/.test(w)).length < 2) return false;
  const title = photoWords(f.title.replace(/\.[a-z]+$/i, ''));
  const at = title[0] === 'the' && name[0] !== 'the' ? 1 : 0;
  if (!name.every((w, i) => title[at + i] === w)) return false;
  const rest = title.slice(at + name.length);
  if (!rest.every((w) => PLAIN.has(w) || /^\d+$/.test(w))) return false;

  // The pin decides when there is one: the same name exists in other countries.
  if (f.lat !== null && f.lng !== null) return metres(place.lat, place.lng, f.lat, f.lng) <= 600;
  return photoWords(`${f.title} ${f.text}`).includes('singapore');
}

export const photoCredit = (author: string, licence: string): string => {
  const by = author
    .replace(/\s+/g, ' ')
    .replace(/[ .]+$/, '')
    .trim()
    .slice(0, 80);
  const l = licence === 'Public domain' ? 'public domain' : licence;
  return `${by || 'Unknown author'}, ${l}, via Wikimedia Commons`;
};
