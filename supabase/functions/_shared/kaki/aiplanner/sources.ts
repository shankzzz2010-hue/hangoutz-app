// GENERATED from packages/shared/src/aiplanner/sources.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Free fallback sources and the showtimes adapter.
 *
 *   - mall directory tenants (generated from OneMap: containment proven by postal code)
 *   - OpenStreetMap through Overpass (crowd-sourced, so 'estimated'), kept a week
 *   - showtimes: no free official cinema API exists, so a movie stop is 'unverified' with a booking
 *     link unless a permitted source returned real times. Never print a time nobody retrieved or typed.
 */
import { ACTIVITY_BY_KEY, ownKinds, pickNames } from '../activities.ts';
import { inOutlines } from './areas.ts';
import { MALLS } from './mallData.ts';
import { matchMall } from './resolve.ts';
import { words } from './what.ts';
import type { Candidate, MallRecord, Provenance, Showtimes } from './types.ts';

export function tenantCandidates(mall: MallRecord, fetchedAt: string): Candidate[] {
  return mall.tenants.map((t) => {
    const prov: Provenance = {
      source: 'mall_directory',
      sourceUrl: 'https://www.onemap.gov.sg',
      fetchedAt,
      status: 'verified',
    };
    return {
      id: `mall_directory:${mall.id}:${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      provider: 'mall_directory',
      providerId: `${mall.id}:${t.name}`,
      name: t.name,
      category:
        t.category === 'cinema'
          ? 'cinema'
          : t.category === 'library'
            ? 'library'
            : t.category === 'food_court'
              ? 'food_court'
              : 'other',
      lat: t.lat,
      lng: t.lng,
      address: `${mall.street}, ${mall.name}, Singapore ${mall.postalCode}`,
      cuisine: [],
      cuisineProv: null,
      mallId: mall.id,
      containmentProv: prov,
      cost: null,
      hours: null,
      rating: null,
      photoUrl: null,
      // The category comes from the tenant's own name ("Shaw Theatres ..."), so it is an estimate.
      prov: { ...prov, status: 'estimated' },
      attribution: 'OneMap, Singapore Land Authority',
    };
  });
}

export const cinemasIn = (malls: readonly MallRecord[], fetchedAt: string) =>
  malls.flatMap((m) => tenantCandidates(m, fetchedAt)).filter((c) => c.category === 'cinema');

export const allCinemas = (fetchedAt: string) => cinemasIn(MALLS, fetchedAt);

/** The operator's own booking site, from the cinema's name. Links only; nothing is fetched. */
export function bookingUrl(cinemaName: string, date?: string): string {
  const n = cinemaName.toLowerCase();
  if (n.includes('shaw')) return `https://shaw.sg/showtimes${date ? `?date=${date}` : ''}`;
  if (n.includes('golden village') || /\bgv\b/.test(n)) return 'https://www.gv.com.sg';
  return `https://www.google.com/search?q=${encodeURIComponent(`${cinemaName} showtimes`)}`;
}

/** A showtimes provider: returns null when it has no permitted source for this cinema. */
export type ShowtimeSource = (q: {
  cinema: Candidate;
  title: string;
  date: string;
}) => Promise<Showtimes | null>;

/**
 * Showtimes for a film at a cinema. With no permitted source (the default: cinema sites are not
 * fetched, see the planner report), the answer is 'unverified' with no times.
 */
export async function showtimesFor(
  cinema: Candidate,
  title: string,
  date: string,
  source: ShowtimeSource | null,
): Promise<Showtimes> {
  const got = source ? await source({ cinema, title, date }).catch(() => null) : null;
  if (got) return got;
  return {
    status: 'unverified',
    times: [],
    sourceUrl: bookingUrl(cinema.name, date),
    fetchedAt: null,
    runtimeMinutes: null,
  };
}

// OpenStreetMap / Overpass ------------------------------------------------------------------------

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

const EATING = '"amenity"~"^(restaurant|cafe|fast_food|food_court|ice_cream)$"';
/** Activity words -> OpenStreetMap tag filters. Unknown words are looked up by name instead. */
const OSM_ACTIVITY: Array<[RegExp, string[]]> = [
  [/bowling/, ['"leisure"="bowling_alley"']],
  [/karaoke/, ['"amenity"="karaoke_box"', '"karaoke"="yes"']],
  [/arcade/, ['"leisure"="amusement_arcade"']],
  [/escape room/, ['"leisure"="escape_game"']],
  [/museum/, ['"tourism"="museum"']],
  [/gallery/, ['"tourism"="gallery"', '"tourism"="museum"']],
  [/beach/, ['"natural"="beach"']],
  [/cycling/, ['"amenity"="bicycle_rental"']],
  [/shopping/, ['"shop"="mall"', '"shop"="department_store"']],
  [/swimming/, ['"leisure"="swimming_pool"]["access"!="private"', '"leisure"="water_park"']],
  [/skating/, ['"leisure"="ice_rink"']],
  [/board games/, ['"leisure"="tabletop_games"', '"shop"="games"']],
  [/climbing/, ['"sport"="climbing"']],
  [/library|study/, ['"amenity"="library"']],
  [/picnic|park|nature walk/, ['"leisure"="park"]["name"', '"leisure"="nature_reserve"']],
  [/playground/, ['"leisure"="playground"]["name"']],
  [/zoo/, ['"tourism"="zoo"']],
  [/aquarium/, ['"tourism"="aquarium"']],
  [/cafe/, ['"amenity"="cafe"']],
  [/dessert/, ['"amenity"="ice_cream"', '"cuisine"~"dessert|ice_cream|bubble_tea|cake|waffle",i']],
  [/workout/, ['"leisure"="fitness_centre"']],
];

export type OsmQuery = {
  lat: number;
  lng: number;
  radiusM: number;
  kind?: string;
  title?: string;
  text?: string;
  malls?: readonly MallRecord[];
};

/** Plain letters and spaces only, so a person's words can never change the query. */
const safeWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);

/** An Overpass QL query for one stop, plus the outlines of the malls asked for. */
export function overpassQuery(q: OsmQuery): string {
  const around = `(around:${Math.min(3000, Math.round(q.radiusM))},${q.lat.toFixed(5)},${q.lng.toFixed(5)})`;
  const title = (q.title ?? '').toLowerCase();
  const tags = OSM_ACTIVITY.find(([re]) => re.test(title))?.[1];
  const parts: string[] = [];
  if ((q.kind ?? 'meal') === 'meal') {
    parts.push(`nwr[${EATING}]["name"]${around};`);
  } else if (tags) for (const t of tags) parts.push(`nwr[${t}]["name"]${around};`);
  else {
    const w = safeWords(q.text ?? q.title ?? '');
    if (w.length >= 3)
      parts.push(
        `nwr["name"~"${w.replace(/ /g, '.*')}",i][~"^(shop|amenity|leisure|tourism|craft)$"~"."]${around};`,
        `nwr["shop"="${w.replace(/ shops?$/, '').replace(/ /g, '_')}"]["name"]${around};`,
      );
  }
  if (!parts.length) return '';
  const outlines = (q.malls ?? [])
    .slice(0, 4)
    .map(
      (m) =>
        `wr["name"]["building"](around:120,${m.lat.toFixed(5)},${m.lng.toFixed(5)});wr["name"]["shop"="mall"](around:120,${m.lat.toFixed(5)},${m.lng.toFixed(5)});`,
    )
    .join('');
  return `[out:json][timeout:15];(${parts.join('')});out center 80;${outlines ? `(${outlines});out geom 12;` : ''}`;
}

type LL = { lat: number; lon: number };
type OsmElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: LL;
  geometry?: LL[];
  members?: Array<{ role?: string; geometry?: LL[] }>;
  tags?: Record<string, string>;
};

const WESTERN_TAGS = /^(burger|steak_house|steak|american|fish_and_chips|grill|european|british)$/;
const CUISINE_TAG: Record<string, string> = {
  ramen: 'japanese',
  sushi: 'japanese',
  udon: 'japanese',
  pizza: 'italian',
  pasta: 'italian',
  dim_sum: 'chinese',
  hotpot: 'chinese',
  szechuan: 'chinese',
  cantonese: 'chinese',
  dumpling: 'chinese',
  kebab: 'middle_eastern',
  turkish: 'middle_eastern',
  lebanese: 'middle_eastern',
  malaysian: 'malay',
};

/** "Mo-Su 10:00-22:00" or "24/7" as one pair of times; anything more complicated is left unknown. */
export function simpleHours(raw: string | undefined): { open: string; close: string } | null {
  if (!raw) return null;
  if (raw.trim() === '24/7') return { open: '00:00', close: '23:59' };
  const m = /^(?:(?:Mo-Su|Daily)\s+)?(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/.exec(raw.trim());
  return m ? { open: m[1]!, close: m[2]! } : null;
}

const mallOutlines = (els: OsmElement[], malls: readonly MallRecord[]) =>
  els.flatMap((e) => {
    const mall = e.tags?.name && (e.geometry || e.members) ? matchMall(e.tags.name, malls) : null;
    if (!mall) return [];
    const rings = e.geometry
      ? [e.geometry]
      : (e.members ?? []).filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry!);
    return rings
      .filter((r) => r.length >= 4)
      .map((r) => ({ mall, ring: r.map((p) => ({ lat: p.lat, lng: p.lon })) }));
  });

export function candidatesFromOverpass(
  body: { elements?: OsmElement[] },
  fetchedAt: string,
  malls: readonly MallRecord[] = [],
): Candidate[] {
  const out: Candidate[] = [];
  const outlines = mallOutlines(body.elements ?? [], malls);
  for (const e of body.elements ?? []) {
    if (e.geometry || e.members) continue; // a mall's own outline, not a venue
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    const t = e.tags ?? {};
    const name = t['name:en'] ?? t.name;
    if (lat == null || lng == null || !name) continue;
    if (t['disused:amenity'] || t.opening_hours === 'closed') continue;
    const url = `https://www.openstreetmap.org/${e.type}/${e.id}`;
    const prov: Provenance = { source: 'osm', sourceUrl: url, fetchedAt, status: 'estimated' };
    const raw = (t.cuisine ?? '')
      .split(/[;,]/)
      .map((s) => s.trim().toLowerCase().replace(/ /g, '_'))
      .filter(Boolean);
    const cuisine = [
      ...new Set(raw.map((s) => (WESTERN_TAGS.test(s) ? 'western' : (CUISINE_TAG[s] ?? s)))),
    ];
    const tags = [
      ...raw,
      ...['amenity', 'shop', 'leisure', 'tourism', 'sport', 'craft', 'natural']
        .map((k) => t[k])
        .filter((v): v is string => !!v),
      ...(t.karaoke === 'yes' || t.amenity === 'karaoke_box' ? ['karaoke'] : []),
      ...(t.leisure === 'tabletop_games' ? ['board_games'] : []),
      ...['halal', 'vegetarian', 'vegan'].filter((d) => /^(yes|only)$/.test(t[`diet:${d}`] ?? '')),
    ];
    const addr = [t['addr:housenumber'], t['addr:street'], t['addr:postcode']]
      .filter(Boolean)
      .join(' ');
    // Inside the mall's building outline on the map is proof of WHERE.
    const inMall =
      outlines.find((o) => inOutlines({ lat, lng }, [o.ring], 0))?.mall ??
      malls.find((m) => t['addr:postcode'] === m.postalCode);
    const hours = simpleHours(t.opening_hours);
    out.push({
      id: `osm:${e.type}/${e.id}`,
      provider: 'osm',
      providerId: `${e.type}/${e.id}`,
      name,
      category:
        t.amenity === 'cafe'
          ? 'cafe'
          : t.amenity === 'food_court'
            ? 'food_court'
            : t.amenity === 'restaurant' || t.amenity === 'fast_food'
              ? 'restaurant'
              : t.amenity === 'library'
                ? 'library'
                : t.tourism === 'museum'
                  ? 'museum'
                  : t.leisure === 'park' || t.leisure === 'nature_reserve' || t.natural === 'beach'
                    ? 'park'
                    : t.shop
                      ? 'shopping'
                      : 'activity',
      lat,
      lng,
      address: addr || null,
      cuisine,
      tags,
      ...(t.wheelchair ? { wheelchair: t.wheelchair === 'yes' } : {}),
      cuisineProv: cuisine.length ? prov : null,
      mallId: inMall?.id ?? null,
      containmentProv: inMall ? { ...prov, status: 'verified' } : null,
      cost: null,
      hours: hours ? { ...hours, prov } : null,
      rating: null,
      photoUrl: null,
      prov,
      attribution: '© OpenStreetMap contributors',
    });
  }
  return out;
}

/** A cache for answers whose terms allow keeping them (a table on the server; a Map in tests). */
export type JsonCache = {
  get(key: string): Promise<unknown | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
};

const OSM_CACHE_S = 7 * 86_400;

async function digest(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function overpassSearch(
  q: OsmQuery,
  deps: {
    fetchFn: typeof fetch;
    cache: JsonCache;
    fetchedAt: string;
    /** False when the shared daily allowance is used up: then only cached answers are used. */
    allow?: () => Promise<boolean>;
  },
): Promise<Candidate[]> {
  const query = overpassQuery(q);
  if (!query) return [];
  const key = `overpass:2:${await digest(query)}`;
  let body = (await deps.cache.get(key)) as { elements?: OsmElement[] } | null;
  if (!body) {
    if (deps.allow && !(await deps.allow())) return [];
    const res = await deps
      .fetchFn(OVERPASS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'hangoutz-planner/3 (+https://hangoutz.pages.dev)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(18_000),
      })
      .catch(() => null);
    if (!res || !res.ok) return [];
    body = (await res.json().catch(() => null)) as { elements?: OsmElement[] } | null;
    if (!body?.elements) return [];
    // An empty answer can mean the server was busy, so it is not kept.
    if (body.elements.length) await deps.cache.set(key, body, OSM_CACHE_S);
  }
  return candidatesFromOverpass(body, deps.fetchedAt, q.malls ?? []);
}

// Hangoutz catalogue --------------------------------------------------------------------------------

export type CatalogueRow = {
  id: string;
  name: string;
  category: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  cost_band: string | null;
  photo_path: string | null;
  photo_representative: boolean | null;
  opening_hours?: unknown;
  indoor?: boolean | null;
  weather?: string | null;
  description?: string | null;
  kind?: string | null;
};

const CATALOGUE_CATEGORY: Record<string, Candidate['category']> = {
  hawker: 'food_court',
  cafe: 'cafe',
  museum: 'museum',
  outdoor: 'park',
  sport: 'activity',
  shopping: 'shopping',
  other: 'other',
};

/** What a hidden place says about others like it. Broad kinds say nothing. */
export const kindTags = (p: { category: string; kind?: string | null }): string[] =>
  [p.kind ?? '', CATALOGUE_CATEGORY[p.category] ?? 'other'].filter(
    (t) => t && t !== 'other' && t !== 'activity' && t !== 'shopping',
  );

const COST: Record<string, [number, number | null]> = {
  free: [0, 0],
  under_10: [0, 10],
  under_25: [10, 25],
  over_25: [25, null],
};

/**
 * A catalogue place as a candidate. Its photo is used only when it shows that exact place
 * (never a representative photo); otherwise the card shows a category icon tile.
 */
export function candidateFromCatalogue(
  r: CatalogueRow,
  fetchedAt: string,
  photoUrl: (path: string) => string,
): Candidate | null {
  if (r.lat == null || r.lng == null) return null;
  const prov: Provenance = {
    source: 'catalogue',
    sourceUrl: `https://hangoutz.pages.dev/place/${r.id}`,
    fetchedAt,
    status: 'verified',
  };
  const cost = r.cost_band ? COST[r.cost_band] : undefined;
  const category = CATALOGUE_CATEGORY[r.category] ?? 'other';
  return {
    // `weather` is the record. `indoor` alone defaults to false, so only a yes means anything.
    indoor: r.weather ? r.weather !== 'outdoor' : r.indoor ? true : null,
    about: r.description?.trim() || null,
    id: `catalogue:${r.id}`,
    provider: 'catalogue',
    providerId: r.id,
    name: r.name,
    category,
    lat: r.lat,
    lng: r.lng,
    address: r.address,
    ...(r.kind ? { tags: kindTags(r) } : {}),
    cuisine: category === 'food_court' ? ['hawker'] : [],
    cuisineProv: category === 'food_court' ? prov : null,
    mallId: null,
    containmentProv: null,
    cost: cost ? { min: cost[0], max: cost[1], prov: { ...prov, status: 'estimated' } } : null,
    hours: null,
    rating: null,
    // The 640px card copy where there is one: a swipe should not wait for a full photo.
    photoUrl:
      r.photo_path && r.photo_representative === false
        ? photoUrl(r.photo_path.replace(/^commons\//, 'thumbs/commons/'))
        : null,
    prov,
    attribution: null,
  };
}

/** What to look up in the catalogue for a slot: exact kinds, and a name where a kind is too broad. */
export type CatalogueFilter = {
  /** `activity`: any of these exact names, or of `kinds`. */
  column: 'category' | 'kind' | 'name' | 'activity';
  kinds?: string[];
  /** For `name`: words that must all appear in the place's name. */
  values: string[];
  name?: RegExp;
};

const NATURE = ['park', 'garden', 'reserve', 'coast'];
const ACTIVITY_KINDS: Array<[RegExp, string[], RegExp?]> = [
  [/museum|gallery|exhibition/, ['museum']],
  [/library/, ['library']],
  [/study|revis/, ['library', 'study']],
  [/playground/, ['playground', 'kids_play']],
  [/beach|island/, ['coast']],
  [/picnic|cycl|bike/, ['park', 'garden', 'coast']],
  [/hike|hiking|nature|trail/, ['reserve', 'park', 'coast']],
  [/garden/, ['garden', 'therapeutic', 'park']],
  [/park|walk|stroll|outdoor/, NATURE],
  [/temple|mosque|church|worship/, ['worship']],
  [/heritage|histor|landmark|sightsee/, ['historic', 'landmark']],
  [/swim|pool/, ['pool']],
  [/bouldering|climb/, ['climbing']],
  [/bowling/, ['arcade'], /bowl/i],
  [/arcade/, ['arcade'], /arcade|timezone|cow play/i],
  [/ice|skat/, ['arcade', 'stadium'], /skat|\bice\b|\brink\b/i],
  [/badminton|tennis|basketball|court/, ['court', 'stadium']],
  [/gym|workout|fitness/, ['fitness', 'stadium']],
  [/kayak|sail|water sport/, ['water_sports']],
  [/golf/, ['golf']],
  [/escape room/, ['escape_room']],
  [/zoo/, ['attraction'], /\bzoo\b|safari|river wonders/i],
  [/aquarium/, ['attraction'], /aquarium/i],
  [/pottery|workshop/, ['workshop']],
  [/shop|mall/, ['mall']],
  [/cafe/, ['cafe']],
];

/**
 * Which catalogue places can fill a slot. A named activity only matches its own kind, so "library"
 * can never come back as a temple; one we hold no kind for (karaoke) matches nothing and stays
 * unfilled. Null means the catalogue has nothing to offer.
 */
export function catalogueFilterFor(
  kind: string,
  title?: string,
  text?: string,
  activity?: string,
): CatalogueFilter | null {
  const a = activity ? ACTIVITY_BY_KEY.get(activity) : null;
  if (a) return { column: 'activity', values: pickNames(a), kinds: ownKinds(a) };
  if (kind === 'meal') return { column: 'category', values: ['hawker', 'cafe'] };
  if (kind === 'movie') return null;
  const t = (title ?? '').trim().toLowerCase();
  if (!t)
    return {
      column: 'kind',
      values: [...NATURE, 'museum', 'historic', 'landmark', 'attraction', 'library'],
    };
  const hit = ACTIVITY_KINDS.find(([re]) => re.test(t));
  if (!hit) {
    const w = words(text ?? t).filter((x) => x.length > 2 && !/^(the|and|for|shop|place)$/.test(x));
    return w.length ? { column: 'name', values: w.slice(0, 4) } : null;
  }
  return { column: 'kind', values: hit[1], ...(hit[2] ? { name: hit[2] } : {}) };
}
