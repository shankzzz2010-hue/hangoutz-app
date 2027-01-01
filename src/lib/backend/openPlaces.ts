/**
 * Open-data venues as `Place` (ADR-071). Explore gets the ones in a niche; search finds the rest.
 * Each keeps its Overture id: the database makes it a place of ours, with the same id, the first
 * time someone hearts, rates or plans it (`keep_open_place()`).
 */
import {
  activityOf,
  activityQuery,
  aiPlanner,
  MRT_STATIONS,
  nearestStation,
  NICHE_BY_KEY,
  nicheOf,
  nicheText,
  solid,
  type Activity,
  haversineMetres,
  properName,
  properWords,
  sharpOf,
  wishOf,
  readHoursFile,
  type HoursFile,
  type KnownHours,
} from '@kaki/shared';

import { placeArea } from '@/features/map/areas';

import type { Place } from './types';

export type OpenRow = aiPlanner.OpenPlaceRow & {
  niche?: string | null;
  pin_doubted?: boolean;
  closed?: 'maybe' | 'closed' | null;
  closed_why?: ClosedWhy | null;
  closes_on?: string | null;
};
export type ClosedWhy = 'own_list' | 'own_site' | 'building' | 'reports' | 'checked';

const CATEGORY: Record<string, Place['category']> = {
  cafe: 'cafe',
  restaurant: 'restaurant',
  food_court: 'hawker',
  museum: 'museum',
  park: 'outdoor',
  shopping: 'shopping',
  activity: 'sport',
};
const KIND: Record<string, string> = {
  cafe: 'cafe',
  restaurant: 'restaurant',
  food_court: 'hawker',
  museum: 'museum',
  park: 'park',
  shopping: 'mall',
  library: 'library',
  cinema: 'cinema',
};

/** Planning areas whose official name nobody would use to find anything. */
const SAID: Record<string, string> = {
  Museum: 'Museum district',
  'Southern Islands': 'Sentosa and the Southern Islands',
  'Central Water Catchment': 'Central Catchment',
  'Western Water Catchment': 'Western Catchment',
};
const stationNear = (at: { lat: number; lng: number }) => nearestStation(at, MRT_STATIONS);
export const whereabouts = aiPlanner.whereabouts;

const areas = new Map<string, string>();
function areaAt(id: string, at: { lat: number; lng: number }): string {
  const had = areas.get(id);
  if (had) return had;
  // The towns people live in, then every other planning area: Clarke Quay and Sentosa have no town.
  let found: string | undefined = aiPlanner.HOME_AREAS.find((n) => aiPlanner.inArea(at, n, 0));
  if (!found) {
    const outline = placeArea(at.lat, at.lng)?.area;
    found = outline ? (SAID[outline] ?? outline) : (stationNear(at)?.station.name ?? 'Singapore');
  }
  areas.set(id, found);
  return found;
}

export type OpenPhoto = {
  open_place_id: string;
  photo_url: string;
  thumb_url: string;
  photo_source: string;
  photo_attribution: string;
  /** A chain's photo taken at another branch: always labelled. */
  other_branch?: boolean;
};
const openPhotos = new Map<string, OpenPhoto>();
export function setOpenPhotos(rows: readonly OpenPhoto[]) {
  for (const r of rows) openPhotos.set(r.open_place_id, r);
}

/** A verified photo linked to this open place, for a place that has none of its own. */
export function withOpenPhoto(p: Place): Place {
  const f = p.photoUrl ? undefined : openPhotos.get(p.id);
  return f
    ? {
        ...p,
        photoUrl: f.photo_url,
        photoThumbUrl: f.thumb_url,
        photoCredit: f.other_branch
          ? `From a branch of this chain. ${f.photo_attribution}`
          : f.photo_attribution,
        photoSourceUrl: f.photo_source,
        photoRepresentative: !!f.other_branch,
      }
    : p;
}

const openHours = new Map<string, KnownHours>();
let hoursAsked: Promise<void> | null = null;
/** Opening hours we may keep (ADR-106): one small file, read once. */
export function openHoursReady(): Promise<void> {
  const base = typeof document === 'undefined' ? (process.env.EXPO_PUBLIC_WEB_URL ?? '') : '';
  hoursAsked ??= fetch(`${base}/open-hours.json`)
    .then(async (r) => {
      if (!r.ok) throw new Error('no hours');
      for (const [id, k] of readHoursFile((await r.json()) as HoursFile)) openHours.set(id, k);
    })
    .catch(() => {
      hoursAsked = null;
    });
  return hoursAsked;
}
export const knownOpenHours = (): ReadonlyMap<string, KnownHours> => openHours;
export function withOpenHours(p: Place): Place {
  // Places of our own are in the file by their short name; from now on also by their id.
  const k = p.openingHours ? undefined : (openHours.get(p.id) ?? openHours.get(p.slug));
  if (k) openHours.set(p.id, k);
  return k ? { ...p, openingHours: k.hours, hoursFrom: { source: k.source, on: k.on } } : p;
}
/** What we hold about a place outside its own record: a photo, and when it opens. */
export const withExtras = (p: Place): Place => withOpenHours(withOpenPhoto(p));

export function openToPlace(r: OpenRow): Place {
  const niche =
    (r.niche !== undefined ? (r.niche ? NICHE_BY_KEY.get(r.niche) : null) : nicheOf(r)) ?? null;
  const area = areaAt(r.id, r);
  const mrt = stationNear(r);
  const walk = mrt && mrt.walkMinutes <= 20 ? mrt : null;
  return withExtras({
    id: r.id,
    name: properName(r.name),
    slug: r.id,
    category: niche?.category ?? CATEGORY[r.category] ?? 'other',
    description: niche?.line ?? 'Found through open map data. Check the details before you go.',
    address: whereabouts(r.address, area, r),
    area,
    lat: r.lat,
    lng: r.lng,
    nearestMrtCode: walk?.station.code ?? null,
    nearestMrtName: walk?.station.name ?? null,
    walkMinutes: walk?.walkMinutes ?? null,
    priceBand: 2,
    priceKnown: false,
    tags: [],
    indoor: r.category !== 'park',
    openingHours: null,
    photoUrl: null,
    photoThumbUrl: null,
    photoCredit: null,
    photoSourceUrl: null,
    photoRepresentative: false,
    kind: niche?.kind ?? KIND[r.category] ?? null,
    // Saved as http by some: still their site, and opened as https wherever that works.
    website: /^https?:\/\//i.test(r.website ?? '') ? r.website! : null,
    weather: null,
    // Only used to sort "newest": being in the data is not news.
    createdAt: '2026-01-01T00:00:00Z',
    niche: niche?.key ?? null,
    openData: true,
    unsure: r.confidence < SURE || !!r.closed,
    sure: solid(r, new Date().toISOString()),
    pinDoubted: r.pin_doubted === true,
    closed: r.closed
      ? { sure: r.closed === 'closed', why: r.closed_why ?? 'checked' }
      : hasShut(r)
        ? { sure: true, why: 'building' }
        : null,
    closesOn: r.closes_on ?? null,
    openKinds: r.kinds,
  });
}

/** Its building had a closing date, and it has come. */
export const hasShut = (r: { closes_on?: string | null }) =>
  !!r.closes_on && r.closes_on <= new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
/** Under this the open data itself doubts a venue is still there: last in a list, never dealt. */
export const SURE = 0.8;
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Ours first, then every venue in a niche that we do not already hold. */
export function withOpenPlaces(ours: readonly Place[], open: readonly OpenRow[]): Place[] {
  const ids = new Set(ours.map((p) => p.id));
  const near = new Map<string, Place[]>();
  for (const p of ours) near.set(plain(p.name), [...(near.get(plain(p.name)) ?? []), p]);
  const same = (r: OpenRow) =>
    (near.get(plain(r.name)) ?? []).some(
      (p) => Math.abs(p.lat - r.lat) < 0.003 && Math.abs(p.lng - r.lng) < 0.003,
    );
  return [
    ...ours,
    ...open.filter((r) => aiPlanner.stillThere(r) && !ids.has(r.id) && !same(r)).map(openToPlace),
  ];
}

export const searchWords = (q: string): string[] => {
  const all = q
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1)
    .map((w) => (w.length > 4 ? w.replace(/s$/, '') : w))
    .slice(0, 5);
  // "H&M" has no word in it at all, so it is looked for as it is written.
  const own = q
    .toLowerCase()
    .trim()
    .replace(/[%_\\]/g, '');
  return all.length || own.length < 3 ? all : [own];
};

/** Everything the open data holds for an activity (ADR-072), surest first. */
export function activityRows(rows: readonly OpenRow[], a: Activity): OpenRow[] {
  const q = activityQuery(a);
  const kinds = new Set(q.kinds);
  const name = q.pattern ? new RegExp(q.pattern) : null;
  const niches = new Set(q.niches);
  return rows.filter(
    (r) =>
      aiPlanner.stillThere(r) &&
      (r.kinds.some((k) => kinds.has(k)) ||
        !!name?.test(nicheText(r.name)) ||
        niches.has((r.niche !== undefined ? r.niche : nicheOf(r)?.key) ?? '')),
  );
}

export function searchOpenRows(
  rows: readonly OpenRow[],
  query: string,
  /** Only the closest of them, chosen before the slow part: a whole page for each is not free. */
  near?: { lat: number; lng: number; most: number },
): Place[] {
  // Something to buy, eat or be a fan of has its own words: "football jersey" is in no shop's name.
  query = properWords(query);
  const wish = wishOf(query);
  if (wish) {
    const fits = rows.filter((r) => aiPlanner.stillThere(r) && wish.fit(r.name, r.kinds) > 0);
    const like = fits.length ? null : wish.near;
    if (like) fits.push(...rows.filter((r) => aiPlanner.stillThere(r) && like(r.name, r.kinds) >= 0.6)); // prettier-ignore
    if (fits.length || wish.known) return closest(fits, near).slice(0, near ? near.most : 600).map(openToPlace); // prettier-ignore
  }
  const asked = activityOf(query);
  const words = searchWords(query);
  if (asked) {
    const byId = new Map([...activityRows(rows, asked.activity), ...(words.length > 1 ? called(rows, words) : [])].map((r) => [r.id, r])); // prettier-ignore
    return closest([...byId.values()], near, sharpOf(query)).map(openToPlace);
  }
  return words.length ? closest(called(rows, words), near).map(openToPlace) : [];
}
/** More than any chain here has outlets. */
export const NAMED = 300;
function called(rows: readonly OpenRow[], words: readonly string[]): OpenRow[] {
  return rows
    .filter((r) => {
      if (!aiPlanner.stillThere(r)) return false;
      const text = `${properName(r.name)} ${r.kinds.join(' ')}`.toLowerCase().replace(/_/g, ' ').replace(/['’]/g, ''); // prettier-ignore
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => Number(!!nicheOf(b)) - Number(!!nicheOf(a)) || b.confidence - a.confidence)
    .slice(0, NAMED);
}

/** The closest, and every one that is just what was typed however far: matcha among the tea shops. */
function closest(
  rows: readonly OpenRow[],
  near?: { lat: number; lng: number; most: number },
  sharp: RegExp | null = null,
) {
  if (!near || rows.length <= near.most) return rows;
  const exact = (r: OpenRow) => !!sharp && (sharp.test(nicheText(r.name)) || r.kinds.some((k) => sharp.test(k.replace(/_/g, ' ')))); // prettier-ignore
  return rows
    .map((r) => ({ r, far: exact(r) ? 0 : 1 + haversineMetres(near, r) }))
    .sort((a, b) => a.far - b.far)
    .slice(0, near.most)
    .map((x) => x.r);
}
