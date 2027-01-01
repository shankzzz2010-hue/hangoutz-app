// GENERATED from packages/shared/src/aiplanner/open.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Open places: 37,000 Singapore venues from the Overture Maps places data (public.open_places,
 * loaded by scripts/import-open-places.py). Its licences allow keeping and showing it on any map,
 * so it is the main source whenever Google is off, and it costs nothing per search.
 */
import { ACTIVITY_BY_KEY, activityQuery, sharpOf } from '../activities.ts';
import { NICHE_BY_KEY } from '../niches.ts';
import { solid } from '../trust.ts';
import { TYPE_CUISINE, WESTERN_FAMILY } from './google.ts';
import type { CandidateQuery } from './retrieve.ts';
import type { Candidate, CandidateCategory, CostInfo, Provenance } from './types.ts';
import { LOOSE_WORD, proofFor, words } from './what.ts';

export const OPEN_ATTRIBUTION = '© Overture Maps Foundation';

export type OpenPlaceRow = {
  id: string;
  name: string;
  category: CandidateCategory;
  kinds: string[];
  address: string | null;
  lat: number;
  lng: number;
  website: string | null;
  confidence: number;
  checked_on: string | null;
  spot_ok?: boolean | null;
  closed?: 'maybe' | 'closed' | null;
};

export type OpenPlacesArgs = {
  p_lat: number;
  p_lng: number;
  p_radius_m: number;
  p_categories: string[] | null;
  p_kinds: string[] | null;
  p_words: string[] | null;
  p_postals: string[] | null;
  p_street: string | null;
  p_pattern: string | null;
  p_limit?: number;
};

/** Restaurants that suit an occasion, as the open data files them. */
const NICE_KINDS = ['french_restaurant', 'italian_restaurant', 'spanish_restaurant', 'tapas_bar', 'bistro', 'portuguese_restaurant', 'greek_restaurant', 'contemporary_restaurant', 'fine_dining_restaurant']; // prettier-ignore
const EATING = ['restaurant', 'cafe', 'food_court'];
const kindsFor = (cuisine: string) => {
  const family = cuisine === 'western' ? WESTERN_FAMILY : [cuisine];
  return Object.entries(TYPE_CUISINE)
    .filter(([, c]) => family.includes(c))
    .map(([k]) => k);
};
const plain = (s: string) => words(s).filter((w) => !/^(the|a|an|of|at|and|in|on|some)$/.test(w));
/** Singular, so "burgers" finds "burger". */
const roots = (s: string) => plain(s).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
/** A JavaScript pattern from our own table as PostgreSQL writes it. */
const forPostgres = (re: RegExp) => re.source.replace(/\\b/g, '\\y');

/** One search per wanted cuisine, so "Thai or Japanese" finds both. */
export function openPlacesArgs(q: CandidateQuery): OpenPlacesArgs[] {
  const base: OpenPlacesArgs = {
    p_lat: q.lat,
    p_lng: q.lng,
    p_radius_m: Math.round(q.radiusM),
    ...(q.limit ? { p_limit: q.limit } : {}),
    p_categories: null,
    p_kinds: null,
    p_words: null,
    p_postals: q.malls?.length ? q.malls.map((m) => m.postalCode) : null,
    p_street: null,
    p_pattern: null,
  };
  if (q.street) return [{ ...base, p_street: q.street }];
  if (q.lean?.length && q.kind === 'meal' && !q.venue) {
    const { lean, ...rest } = q;
    const late = () => openPlacesArgs({ ...rest, sought: undefined, activity: 'supper', loose: true }); // prettier-ignore
    return [
      ...(lean.includes('cheap') ? [{ ...base, p_categories: ['food_court'] }] : []),
      ...(lean.includes('late') ? late() : []),
      ...(lean.includes('nice') ? [{ ...base, p_categories: ['restaurant'], p_kinds: NICE_KINDS }] : []), // prettier-ignore
      ...openPlacesArgs(rest),
    ];
  }
  if (q.sought) {
    // The thing by its own words, then where it is likely to be found; `matchWhat` proves each one.
    const { sought, ...rest } = q;
    const name = roots(sought.label);
    const near = [...new Set([...(q.activity ? [q.activity] : []), ...sought.like])].flatMap((k) =>
      openPlacesArgs({ ...rest, activity: k, loose: true }),
    );
    const said = roots(q.text ?? q.title ?? '');
    const diets = (q.dietary ?? []).map((d) => ({ ...base, p_categories: EATING, p_words: [d.replace(/n$/, '')] })); // prettier-ignore
    return [
      ...diets,
      {
        ...base,
        p_words: said.length ? said : name,
        p_pattern: sought.find ?? (name.join('.*') || null),
      },
      ...(near.length
        ? [
            {
              ...base,
              p_kinds: near.flatMap((x) => x.p_kinds ?? []),
              p_pattern: near.flatMap((x) => (x.p_pattern ? [`(${x.p_pattern})`] : [])).join('|') || null, // prettier-ignore
            },
          ]
        : []),
    ];
  }
  const a = q.activity ? ACTIVITY_BY_KEY.get(q.activity) : null;
  if (a) {
    const want = activityQuery(a);
    const niches = want.niches.flatMap((k) => NICHE_BY_KEY.get(k) ?? []);
    const kinds = [...want.kinds, ...niches.flatMap((n) => n.kinds?.split('|') ?? [])];
    const sharp = q.loose ? null : sharpOf(q.text ?? q.title ?? '');
    if (sharp)
      return [
        {
          ...base,
          p_kinds: kinds.some((k) => sharp.test(k)) ? kinds.filter((k) => sharp.test(k)) : null,
          p_pattern: forPostgres(sharp),
        },
      ];
    const names = [want.pattern, ...niches.map((n) => n.name)].filter((x) => !!x);
    if (!kinds.length && !names.length) return [];
    return [
      {
        ...base,
        p_kinds: kinds.length ? kinds : null,
        p_pattern: names.length ? forPostgres(new RegExp(names.join('|'))) : null,
      },
    ];
  }
  if (q.venue) return [{ ...base, p_words: roots(q.venue) }];
  if (q.kind === 'movie') return [{ ...base, p_categories: ['cinema'] }];
  if (q.kind === 'meal') {
    const eat = { ...base, p_categories: EATING };
    const diet = (q.dietary ?? []).flatMap((d): OpenPlacesArgs[] => [
      { ...eat, p_words: [d.replace(/n$/, '')] },
    ]);
    if (q.dish) return [{ ...eat, p_words: roots(q.dish) }, ...diet];
    if (q.sweet) {
      const d = proofFor('dessert')!;
      return [{ ...eat, p_kinds: d.types, p_pattern: forPostgres(d.name!) }, ...diet];
    }
    if (q.cuisine?.length)
      return [
        ...q.cuisine.map((c) =>
          c === 'hawker'
            ? { ...base, p_categories: ['food_court'] }
            : { ...eat, p_kinds: kindsFor(c), p_words: [c.replace(/_/g, ' ')] },
        ),
        ...diet,
      ];
    return diet.length ? diet : [eat];
  }
  if (q.kind !== 'activity') return [];
  const title = q.title ?? '';
  if (!title) return [{ ...base, p_categories: ['museum', 'park', 'library'] }];
  const proof = proofFor(title);
  // "Yarn shop" is found by "yarn": a name seldom says it is a shop. `matchWhat` checks the rest.
  const all = q.text && !proof ? roots(q.text) : [];
  const telling = all.filter((w) => !LOOSE_WORD.test(w));
  const own = telling.length ? telling : all;
  if (proof)
    return [
      {
        ...base,
        p_kinds: proof.nameOnly ? null : proof.types,
        p_pattern: proof.name ? forPostgres(proof.name) : null,
      },
    ];
  return own.length ? [{ ...base, p_words: own }] : [];
}

/** What this kind of place usually costs, for budgets. Always shown as an estimate. */
function typicalCost(category: string, kinds: string[], fetchedAt: string): CostInfo | null {
  const range: [number, number] | null =
    category === 'food_court' || kinds.includes('fast_food_restaurant')
      ? [5, 12]
      : category === 'cafe'
        ? [6, 18]
        : kinds.some((k) => /steakhouse|french_restaurant|buffet/.test(k))
          ? [30, 60]
          : category === 'restaurant'
            ? [15, 35]
            : category === 'park' || category === 'library'
              ? [0, 0]
              : null;
  return (
    range && {
      min: range[0],
      max: range[1],
      prov: { source: 'planner', sourceUrl: null, fetchedAt, status: 'estimated' },
    }
  );
}

export function candidateFromOpenPlace(row: OpenPlaceRow, fetchedAt: string): Candidate {
  // Their "ramen" label is used for any noodle shop, so it counts only beside "japanese".
  const kinds = row.kinds.includes('japanese_restaurant')
    ? row.kinds
    : row.kinds.map((k) => (k === 'ramen_restaurant' ? 'noodle_restaurant' : k));
  const cuisine = [...new Set(kinds.flatMap((k) => (TYPE_CUISINE[k] ? [TYPE_CUISINE[k]!] : [])))];
  const prov: Provenance = {
    source: 'overture',
    sourceUrl: row.website ?? 'https://overturemaps.org',
    fetchedAt: row.checked_on ?? fetchedAt,
    // The data says how sure it is; only a sure listing is stated as fact.
    status: row.confidence >= 0.9 ? 'verified' : 'estimated',
  };
  return {
    id: `overture:${row.id}`,
    provider: 'overture',
    providerId: row.id,
    name: row.name,
    category: row.category,
    lat: row.lat,
    lng: row.lng,
    address: row.address,
    cuisine,
    tags: kinds,
    confidence: row.confidence,
    solid: solid(row, fetchedAt),
    cuisineProv: cuisine.length ? prov : null,
    mallId: null,
    containmentProv: null,
    cost: typicalCost(row.category, kinds, fetchedAt),
    hours: null,
    rating: null,
    photoUrl: null,
    prov,
    attribution: OPEN_ATTRIBUTION,
  };
}

/** Each word begins one of theirs, or all of them run together do: "mala" is not in "guatemala". */
function wordStarts(ws: readonly string[]): (text: string) => boolean {
  const at = (w: string) =>
    new RegExp(/^[\p{Script=Latin}\p{N} ]+$/u.test(w) ? `(?<![\\p{L}\\p{N}])${w}` : w.replace(/[^\p{L}\p{N} ]/gu, '.'), 'u'); // prettier-ignore
  const each = ws.map(at);
  const joined = ws.length > 1 ? at(ws.join('')) : null;
  return (text) => each.every((r) => r.test(text)) || !!joined?.test(text);
}

/** The same search over a list in memory (the demo and tests). */
export function searchOpenPlaces(
  rows: readonly OpenPlaceRow[],
  a: OpenPlacesArgs,
  limit = a.p_limit ?? 80,
): OpenPlaceRow[] {
  const d = a.p_radius_m / 111_000;
  const starts = a.p_words?.length ? wordStarts(a.p_words) : null;
  const re = a.p_pattern ? new RegExp(a.p_pattern.replace(/\\y/g, '\\b')) : null;
  return rows
    .filter((r) => {
      if (Math.abs(r.lat - a.p_lat) > d || Math.abs(r.lng - a.p_lng) > d) return false;
      if (a.p_categories && !a.p_categories.includes(r.category)) return false;
      if (a.p_street && !r.address?.toLowerCase().includes(a.p_street)) return false;
      if (!a.p_kinds && !a.p_words && !re) return true;
      const text = `${r.name} ${r.kinds.join(' ')}`
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/['’]/g, '');
      return !!a.p_kinds?.some((k) => r.kinds.includes(k)) || !!starts?.(text) || !!re?.test(text);
    })
    .sort((x, y) => {
      const rank = (r: OpenPlaceRow) =>
        (a.p_postals?.some((p) => r.address?.includes(p)) ? 0 : 2) + (r.confidence >= 0.85 ? 0 : 1);
      const far = (r: OpenPlaceRow) => (r.lat - a.p_lat) ** 2 + (r.lng - a.p_lng) ** 2;
      return rank(x) - rank(y) || far(x) - far(y);
    })
    .slice(0, limit);
}

/** The compact copy the website serves (public/open-places.json), as rows. */
export type OpenPlacesFile = {
  kinds: string[];
  rows: Array<
    [
      string,
      string,
      CandidateCategory,
      number[],
      string | null,
      number,
      number,
      number,
      string | null,
      /** 1: its pin is where OneMap puts its address. */
      (0 | 1)?,
    ]
  >;
};
/** A whole building that has shut, which the open data has not caught up with. */
const SHUT = /\bjcube\b/i;
/** How many venues `open_places` holds (import of 2026-12-23): said in words, rounded down. */
export const OPEN_PLACES_COUNT = 37_747;
export const stillThere = (r: { name: string; address: string | null }) =>
  !SHUT.test(`${r.name} ${r.address ?? ''}`);

export const rowsFromFile = (f: OpenPlacesFile): OpenPlaceRow[] =>
  f.rows
    .filter(([, name, , , address]) => stillThere({ name, address }))
    .map(([id, name, category, kinds, address, lat, lng, confidence, checked_on, spot]) => ({
      id,
      name,
      category,
      kinds: kinds.map((k) => f.kinds[k]!),
      address,
      lat,
      lng,
      website: null,
      confidence,
      checked_on,
      spot_ok: spot === 1,
    }));

/** The open places source over a list in memory. */
export const openPlacesFrom =
  (rows: readonly OpenPlaceRow[], fetchedAt: string) =>
  (q: CandidateQuery): Promise<Candidate[]> =>
    Promise.resolve(
      openPlacesArgs(q)
        .flatMap((a) => searchOpenPlaces(rows, a))
        .map((r) => candidateFromOpenPlace(r, fetchedAt)),
    );
