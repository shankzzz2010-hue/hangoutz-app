import { opensLate, PLACE_KINDS, themeOfKind, type PlaceTheme } from '@kaki/shared';

import type { Place } from '@/lib/backend';

/**
 * Place collections (founder request 2026-12-17, ADR-050): about 500 places are too many to
 * scroll, so browsing starts from a dozen themed groups, each with a few sub-groups. Groups are
 * lenses, not folders: a free museum is in Heritage and in Rainy day. Topic groups come from each
 * place's structured kind (`places.kind`, ADR-052), one sub-group per kind; the cross-cutting
 * lenses (free, rainy, late, hidden) from price, indoor and tags.
 */
export type ClusterKey =
  | 'food'
  | 'nature'
  | 'free'
  | 'heritage'
  | 'active'
  | 'play'
  | 'make'
  | 'rainy'
  | 'shopping'
  | 'late'
  | 'hidden';

type Matcher = (p: Place) => boolean;
export type SubCluster = { key: string; label: string; match: Matcher };
export type Cluster = {
  key: ClusterKey;
  title: string;
  /** One line that says what is inside before you open it. */
  blurb: string;
  match: Matcher;
  subs: SubCluster[];
};

/** A topic group: every kind in a theme, one sub-group per kind (ADR-052). */
function themed(key: ClusterKey, theme: PlaceTheme, title: string, blurb: string): Cluster {
  const kinds = PLACE_KINDS.filter((k) => k.theme === theme);
  return {
    key,
    title,
    blurb,
    match: (p) => themeOfKind(p.kind) === theme,
    subs: kinds.map((k) => ({ key: k.key, label: k.label, match: (p: Place) => p.kind === k.key })),
  };
}

export const CLUSTERS: Cluster[] = [
  themed(
    'food',
    'food',
    'Hawker centres & food',
    'Hawker centres, cafes and dessert spots, most meals under $10',
  ),
  themed(
    'nature',
    'nature',
    'Parks & nature',
    'Parks, reserves, beaches and gardens, free to walk in',
  ),
  {
    key: 'free',
    title: 'Free hangout spots',
    blurb: 'Libraries, public spaces and third spaces you can just walk into',
    match: (p) => themeOfKind(p.kind) === 'spaces' || (p.priceBand === 0 && p.kind === 'landmark'),
    subs: [
      ...PLACE_KINDS.filter((k) => k.theme === 'spaces').map((k) => ({
        key: k.key,
        label: k.label,
        match: (p: Place) => p.kind === k.key,
      })),
      { key: 'landmark', label: 'Neighbourhoods', match: (p: Place) => p.kind === 'landmark' },
    ],
  },
  themed(
    'heritage',
    'heritage',
    'Heritage & museums',
    'Museums, galleries, historic sites and places of worship',
  ),
  themed(
    'active',
    'active',
    'Sport & active',
    'Stadiums, pools, courts, climbing walls and fitness corners',
  ),
  themed(
    'play',
    'play',
    'Games & play',
    'Big attractions, escape rooms, arcades, bowling, cinemas and kids’ play spaces',
  ),
  themed(
    'make',
    'make',
    'Workshops & making',
    'Pottery, art jamming, crafts and studios to book a session at',
  ),
  {
    key: 'rainy',
    title: 'Rainy day',
    blurb: 'Indoors and dry, whatever the sky does',
    match: (p) => p.indoor || p.tags.includes('rainy_day'),
    subs: [
      { key: 'free', label: 'Free', match: (p) => p.priceBand === 0 },
      { key: 'paid', label: 'Paid', match: (p) => p.priceBand > 0 },
    ],
  },
  themed('shopping', 'shopping', 'Malls & markets', 'Malls and markets with somewhere to sit'),
  {
    key: 'late',
    title: 'Late nights',
    blurb: 'Supper spots and places open late',
    match: (p) => p.tags.includes('supper') || opensLate(p.openingHours),
    subs: [],
  },
  {
    key: 'hidden',
    title: 'Hidden gems',
    blurb: 'Lesser-known spots worth the trip',
    match: (p) => p.tags.includes('hidden_gem'),
    subs: [],
  },
];

export const clusterByKey = new Map(CLUSTERS.map((c) => [c.key, c]));

export function isClusterKey(v: unknown): v is ClusterKey {
  return typeof v === 'string' && clusterByKey.has(v as ClusterKey);
}

/** Places in a group (and sub-group), in the given order. */
export function placesIn(places: readonly Place[], key: ClusterKey, sub?: string | null): Place[] {
  const c = clusterByKey.get(key);
  if (!c) return [];
  const s = sub ? c.subs.find((x) => x.key === sub) : undefined;
  return places.filter((p) => c.match(p) && (!s || s.match(p)));
}

/** Sub-groups that have at least one place, with their counts, for chips. */
export function subsWithCounts(places: readonly Place[], key: ClusterKey) {
  const c = clusterByKey.get(key);
  if (!c) return [];
  const inC = places.filter(c.match);
  return c.subs
    .map((s) => ({ ...s, count: inC.filter(s.match).length }))
    .filter((s) => s.count > 0);
}

/**
 * Up to `n` cover photos for a group: places with a real photo first (not representative),
 * picked evenly through the list so covers do not all come from one area.
 */
export function coverPhotos(places: readonly Place[], n = 3): Place[] {
  const real = places.filter((p) => p.photoUrl && !p.photoRepresentative);
  const pool = real.length >= n ? real : places.filter((p) => p.photoUrl);
  if (pool.length <= n) return pool;
  const step = pool.length / n;
  return Array.from({ length: n }, (_, i) => pool[Math.floor(i * step)]!);
}

type Listed = Pick<Place, 'id' | 'name' | 'photoUrl'>;

/** Pictures first, then by name with unit numbers ("17 Upper Boon Keng…") after real names. */
export function photosFirst<T extends Listed>(list: T[]): T[] {
  const rank = (p: T) => (p.photoUrl ? 0 : /^\d/.test(p.name) ? 2 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** The same, but the pictures change order each day, so a short row is not the same eight for ever. */
export function todaysRow<T extends Listed>(list: T[], day: string): T[] {
  const turn = (p: T) => {
    let h = 2166136261;
    for (const c of day + p.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return (h ^ (h >>> 15)) >>> 0;
  };
  const sorted = photosFirst(list);
  const n = sorted.filter((p) => p.photoUrl).length;
  return [...sorted.slice(0, n).sort((a, b) => turn(a) - turn(b)), ...sorted.slice(n)];
}

/** Search results: the place itself, then names that start with or hold the words, then the rest. */
export function bestMatches<T extends Listed>(list: T[], query: string): T[] {
  const flat = (s: string) =>
    s
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const q = flat(query);
  const rank = (p: T) => {
    const n = flat(p.name);
    if (n === q) return 0;
    if (n.startsWith(q)) return 1;
    return ` ${n}`.includes(` ${q}`) ? 2 : 3;
  };
  return photosFirst(list).sort((a, b) => rank(a) - rank(b));
}
