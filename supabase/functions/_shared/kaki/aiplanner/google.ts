// GENERATED from packages/shared/src/aiplanner/google.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Google Places API (New): Text Search and Place Details with minimal field masks, behind a quota
 * guard that keeps spend at zero (ADR-059).
 *
 *   - Free monthly caps per SKU (Google Maps Platform pricing, March 2025 model): Essentials 10,000,
 *     Pro 5,000, Enterprise 1,000. The guard hard-stops at 80%: 8,000 / 4,000 / 800.
 *   - At most 10 Google calls per plan, up to 3 searches per stop (`GoogleBudget`).
 *   - Only `provider` + `provider_place_id` may be stored. Names, ratings, hours are fetched live for
 *     display, never written to Supabase, and shown with Google attribution.
 *   - One rated search brings ratings, hours and prices for 20 places, so finalists need no lookup.
 */
import type { Amenities } from '../facilities.ts';
import type { Box } from './areas.ts';
import { toMin } from './time.ts';
import type { Candidate, CandidateCategory, OpenPeriod, Provenance } from './types.ts';

export type Sku =
  | 'text_search_ids_only'
  | 'text_search_pro'
  | 'text_search_enterprise'
  | 'text_search_atmosphere'
  | 'place_details_pro'
  | 'place_details_enterprise'
  | 'place_details_photos'
  | 'compute_routes_essentials';

export const SKU_TIER: Record<Sku, 'essentials' | 'pro' | 'enterprise'> = {
  // Text Search with only places.id is the "Text Search Essentials (IDs Only)" SKU.
  text_search_ids_only: 'essentials',
  text_search_pro: 'pro',
  text_search_enterprise: 'enterprise',
  // Its own free 1,000 a month: only asked for when a note needs it (ADR-078).
  text_search_atmosphere: 'enterprise',
  place_details_pro: 'pro',
  place_details_enterprise: 'enterprise',
  // Photo media: 1,000 free a month (ADR-092).
  place_details_photos: 'enterprise',
  compute_routes_essentials: 'essentials',
};

export const FREE_CAP = { essentials: 10_000, pro: 5_000, enterprise: 1_000 } as const;
export const GUARD_FRACTION = 0.8;
export const guardLimit = (sku: Sku) => Math.floor(FREE_CAP[SKU_TIER[sku]] * GUARD_FRACTION);

/** Pro text search: what retrieval needs to prove containment (address) and cuisine (types). */
export const TEXT_SEARCH_FIELDS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.types',
  'places.primaryType',
  'places.businessStatus',
  'places.googleMapsUri',
].join(',');
/**
 * The same search with ratings, review counts, hours and prices for all 20 answers in one call.
 * Used first; when its free amount is gone the plain search above takes over, without ratings.
 */
export const RATED_SEARCH_FIELDS = [
  TEXT_SEARCH_FIELDS,
  'places.rating',
  'places.userRatingCount',
  'places.priceLevel',
  'places.regularOpeningHours',
  'places.accessibilityOptions',
].join(',');
/** And what is there: only when someone's note asks ("dog friendly", "parking"). */
export const AMENITY_SEARCH_FIELDS = [
  RATED_SEARCH_FIELDS,
  'places.restroom',
  'places.outdoorSeating',
  'places.allowsDogs',
  'places.goodForChildren',
  'places.goodForGroups',
  'places.liveMusic',
  'places.reservable',
  'places.servesVegetarianFood',
  'places.parkingOptions',
].join(',');
/** Enterprise details for a finalist: rating, hours, price. One call per finalist. */
export const DETAILS_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'types',
  'rating',
  'userRatingCount',
  'priceLevel',
  'regularOpeningHours',
  'googleMapsUri',
  'accessibilityOptions',
].join(',');

/**
 * Counts and gates calls. `increment` must be atomic in the database (api_usage_hit() in migration
 * 20261225000001) and return false when the call would pass the guard.
 */
export type QuotaStore = {
  increment(provider: 'google_places', sku: Sku, month: string, limit: number): Promise<boolean>;
};

export class GoogleBudget {
  private total = 0;
  private perSlot = new Map<string, number>();
  constructor(
    readonly maxTotal = 10,
    readonly maxPerSlot = 3,
  ) {}
  take(slotId: string): boolean {
    const n = this.perSlot.get(slotId) ?? 0;
    if (this.total >= this.maxTotal || n >= this.maxPerSlot) return false;
    this.total++;
    this.perSlot.set(slotId, n + 1);
    return true;
  }
  get used() {
    return this.total;
  }
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type GooglePlace = {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  types?: string[];
  primaryType?: string;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  priceLevel?: string;
  regularOpeningHours?: {
    periods?: Array<{
      open: { day: number; hour: number; minute: number };
      close?: { day: number; hour: number; minute: number };
    }>;
  };
  googleMapsUri?: string;
  accessibilityOptions?: { wheelchairAccessibleEntrance?: boolean };
  parkingOptions?: Record<string, boolean | undefined>;
} & Omit<Amenities, 'parking'>;

export type GoogleClient = {
  textSearch(
    query: string,
    /** With `box`, 'only' keeps to that rectangle instead of a square round the point. */
    center: { lat: number; lng: number; box?: Box },
    radiusM: number,
    slotId: string,
    /** 'only': nothing outside the square. 'prefer': near it first, then all of Singapore. */
    area?: 'only' | 'prefer',
    /** Also ask what is there (toilets, parking, dogs), for a note that needs it. */
    amenities?: boolean,
  ): Promise<GooglePlace[] | null>;
  details(placeId: string, slotId: string): Promise<GooglePlace | null>;
  readonly blocked: string | null;
};

const month = (now: Date) => new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 7);

/**
 * The live client. Returns null (and records why in `blocked`) when the key is missing, the budget
 * or quota guard trips, or Google errors: the planner then uses the free sources.
 */
export function googleClient(opts: {
  apiKey: string | null;
  quota: QuotaStore;
  budget: GoogleBudget;
  now: Date;
  /** False leaves opening hours and ratings unknown, and spends none of their allowance. */
  hours?: boolean;
  fetchFn?: Fetch;
}): GoogleClient {
  const f = opts.fetchFn ?? fetch;
  let blocked: string | null = opts.apiKey ? null : 'no_key';
  const count = (sku: Sku) =>
    opts.quota.increment('google_places', sku, month(opts.now), guardLimit(sku));
  const gate = async (sku: Sku, slotId: string) => {
    if (!opts.apiKey) return false;
    if (!opts.budget.take(slotId)) return false;
    const ok = await count(sku);
    // Details running out only means unknown hours; search still works.
    if (!ok && sku !== 'place_details_enterprise') blocked = 'quota_guard';
    return ok;
  };
  return {
    get blocked() {
      return blocked;
    },
    async textSearch(query, center, radiusM, slotId, area = 'only', amenities = false) {
      if (!opts.apiKey || !opts.budget.take(slotId)) return null;
      const full = amenities && opts.hours !== false && (await count('text_search_atmosphere'));
      const rated = full || (opts.hours !== false && (await count('text_search_enterprise')));
      if (!rated && !(await count('text_search_pro'))) {
        blocked = 'quota_guard';
        return null;
      }
      const square = (m: number) => ({
        rectangle: {
          low: { latitude: center.lat - m / 111_000, longitude: center.lng - m / 111_000 },
          high: { latitude: center.lat + m / 111_000, longitude: center.lng + m / 111_000 },
        },
      });
      const corner = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: p.lng });
      const boxed = (b: Box) => ({ rectangle: { low: corner(b.low), high: corner(b.high) } });
      const res = await f('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': opts.apiKey!,
          'X-Goog-FieldMask': full
            ? AMENITY_SEARCH_FIELDS
            : rated
              ? RATED_SEARCH_FIELDS
              : TEXT_SEARCH_FIELDS,
        },
        body: JSON.stringify({
          textQuery: query,
          regionCode: 'SG',
          languageCode: 'en',
          pageSize: 20,
          // Text Search (New) restricts to rectangles only, so "only" is a square round the circle.
          ...(area === 'only'
            ? { locationRestriction: center.box ? boxed(center.box) : square(radiusM) }
            : { locationBias: square(radiusM) }),
        }),
      }).catch(() => null);
      if (!res || !res.ok) {
        blocked = blocked ?? `google_error_${res?.status ?? 'network'}`;
        return null;
      }
      const body = (await res.json().catch(() => ({}))) as { places?: GooglePlace[] };
      return (body.places ?? []).filter((p) => !/^CLOSED/.test(p.businessStatus ?? ''));
    },
    async details(placeId, slotId) {
      if (opts.hours === false) return null;
      if (!/^[A-Za-z0-9_-]{10,300}$/.test(placeId)) return null;
      if (!(await gate('place_details_enterprise', `details:${slotId}`))) return null;
      const res = await f(`https://places.googleapis.com/v1/places/${placeId}`, {
        headers: { 'X-Goog-Api-Key': opts.apiKey!, 'X-Goog-FieldMask': DETAILS_FIELDS },
      }).catch(() => null);
      if (!res || !res.ok) return null;
      return (await res.json().catch(() => null)) as GooglePlace | null;
    },
  };
}

/** Google place types -> cuisine tags. Only Google's own type labels; never guessed from names. */
export const TYPE_CUISINE: Record<string, string> = {
  korean_restaurant: 'korean',
  japanese_restaurant: 'japanese',
  sushi_restaurant: 'japanese',
  ramen_restaurant: 'japanese',
  american_restaurant: 'western',
  steak_house: 'western',
  hamburger_restaurant: 'western',
  italian_restaurant: 'italian',
  pizza_restaurant: 'italian',
  chinese_restaurant: 'chinese',
  thai_restaurant: 'thai',
  indian_restaurant: 'indian',
  vietnamese_restaurant: 'vietnamese',
  mexican_restaurant: 'mexican',
  french_restaurant: 'french',
  indonesian_restaurant: 'indonesian',
  middle_eastern_restaurant: 'middle_eastern',
  turkish_restaurant: 'middle_eastern',
  lebanese_restaurant: 'middle_eastern',
  seafood_restaurant: 'seafood',
  vegetarian_restaurant: 'vegetarian',
  vegan_restaurant: 'vegetarian',
  // Extra labels used by the open places data.
  cantonese_restaurant: 'chinese',
  sichuan_restaurant: 'chinese',
  hunan_restaurant: 'chinese',
  fujian_restaurant: 'chinese',
  dongbei_restaurant: 'chinese',
  beijing_restaurant: 'chinese',
  shanghainese_restaurant: 'chinese',
  taiwanese_restaurant: 'chinese',
  dim_sum_restaurant: 'chinese',
  dumpling_restaurant: 'chinese',
  steakhouse: 'western',
  burger_restaurant: 'western',
  bar_and_grill_restaurant: 'western',
  diner: 'western',
  european_restaurant: 'western',
  british_restaurant: 'western',
  fish_and_chips_restaurant: 'western',
  malaysian_restaurant: 'malay',
  doner_kebab_restaurant: 'middle_eastern',
  taco_restaurant: 'mexican',
};
/** Cuisines that count as "western" when the user asks for western food. */
export const WESTERN_FAMILY = ['western', 'italian', 'french', 'american'];

const PRICE: Record<string, [number, number | null]> = {
  PRICE_LEVEL_FREE: [0, 0],
  PRICE_LEVEL_INEXPENSIVE: [5, 15],
  PRICE_LEVEL_MODERATE: [15, 35],
  PRICE_LEVEL_EXPENSIVE: [35, 70],
  PRICE_LEVEL_VERY_EXPENSIVE: [70, null],
};

/** Google's own yes or no for each. What it leaves out stays unknown. */
function amenitiesOf(p: GooglePlace): Amenities | null {
  const out: Amenities = {};
  for (const k of ['restroom', 'outdoorSeating', 'allowsDogs', 'goodForChildren', 'goodForGroups', 'liveMusic', 'reservable', 'servesVegetarianFood'] as const) if (p[k] != null) out[k] = p[k]; // prettier-ignore
  const has = Object.entries(p.parkingOptions ?? {}).flatMap(([k, v]) => (v ? [k] : []));
  if (has.length) out.parking = has.some((k) => /^free/.test(k)) ? 'free' : has.every((k) => /^paid/.test(k)) ? 'paid' : 'some'; // prettier-ignore
  return Object.keys(out).length ? out : null;
}

function categoryOf(types: string[]): CandidateCategory {
  if (types.includes('movie_theater')) return 'cinema';
  if (types.includes('food_court')) return 'food_court';
  if (types.includes('cafe') || types.includes('coffee_shop')) return 'cafe';
  if (types.some((t) => t.endsWith('restaurant') || t === 'restaurant' || t === 'steak_house'))
    return 'restaurant';
  if (types.includes('museum') || types.includes('art_gallery')) return 'museum';
  if (types.includes('park')) return 'park';
  if (types.includes('shopping_mall')) return 'shopping';
  return 'activity';
}

/** Singapore only, by the address: a search near Woodlands also knows Johor Bahru. */
export const inSingapore = (p: { address: string | null }) =>
  !/malaysia|johor|indonesia|batam/i.test(p.address ?? '') &&
  (!p.address || /singapore/i.test(p.address));

/**
 * Where a map puts a listing with no real address: the exact middle of Singapore, in the forest by
 * Peirce Reservoir. A shop pinned there once sent a plan on a 75-minute walk.
 */
const NOWHERE = { lat: 1.352083, lng: 103.819836 };
const pinnedNowhere = (lat: number, lng: number) =>
  Math.abs(lat - NOWHERE.lat) < 0.0004 && Math.abs(lng - NOWHERE.lng) < 0.0004;

/**
 * Google files nearly every KTV under "bar", so the family ones went missing with the nightlife.
 * Known family chains, and rooms that call themselves karaoke and nothing that sounds like a bar.
 */
const FAMILY_KTV =
  /\b(teo heng|cash studio|have ?fun|k\.? ?star|party ?world|manekineko|7th heaven|sing my song|family (?:ktv|karaoke))\b/i;
const familyKaraoke = (c: Candidate) =>
  FAMILY_KTV.test(c.name) ||
  (/\b(ktv|karaoke)\b/i.test(c.name) &&
    !c.tags?.includes('night_club') &&
    !/\b(bar|bistro|lounge|club|pub|nightlife|hostess|live ?house)\b/i.test(c.name));

/** Places for adults. Left out unless the person is known to be one. */
export const forAdults = (c: Candidate) =>
  (!familyKaraoke(c) && adultsOnly(c)) ||
  /\b(night ?club|casino|strip club|ktv lounge|hostess)\b/i.test(c.name);
const adultsOnly = (c: Candidate) =>
  /^(bar|pub|night_club|casino|cocktail_bar|wine_bar|lounge_bar|hookah_bar|liquor_store|brewery|adult_entertainment_store|strip_club)$/.test(
    c.tags?.[0] ?? '',
  );

export function candidateFromGoogle(
  p: GooglePlace,
  fetchedAt: string,
  source: 'google_places' | 'fixture' = 'google_places',
  /** Day of the week (0 Sunday), to read that day's hours from a rated search. */
  dow?: number,
): Candidate | null {
  if (!p.id || !p.location || !p.displayName?.text) return null;
  if (pinnedNowhere(p.location.latitude, p.location.longitude)) return null;
  const types = [...new Set([...(p.primaryType ? [p.primaryType] : []), ...(p.types ?? [])])];
  const h = dow == null ? null : hoursOn(p, dow);
  const published = !!p.regularOpeningHours?.periods?.length;
  const cuisine = [...new Set(types.map((t) => TYPE_CUISINE[t]).filter((x): x is string => !!x))];
  const url = p.googleMapsUri ?? `https://www.google.com/maps/place/?q=place_id:${p.id}`;
  const prov: Provenance = { source, sourceUrl: url, fetchedAt, status: 'verified' };
  const price = p.priceLevel ? PRICE[p.priceLevel] : undefined;
  const amenities = amenitiesOf(p);
  return {
    id: `google_places:${p.id}`,
    provider: source === 'fixture' ? 'fixture' : 'google_places',
    providerId: p.id,
    name: p.displayName.text,
    category: categoryOf(types),
    lat: p.location.latitude,
    lng: p.location.longitude,
    address: p.formattedAddress ?? null,
    cuisine,
    tags: types,
    ...(p.accessibilityOptions?.wheelchairAccessibleEntrance != null
      ? { wheelchair: p.accessibilityOptions.wheelchairAccessibleEntrance }
      : {}),
    ...(amenities ? { amenities } : {}),
    cuisineProv: cuisine.length ? prov : null,
    mallId: null,
    containmentProv: null,
    cost: price ? { min: price[0], max: price[1], prov: { ...prov, status: 'estimated' } } : null,
    hours: h
      ? { ...h, prov }
      : published && dow != null
        ? // Hours are published and there are none that day: closed.
          { open: '23:59', close: '23:59', prov }
        : null,
    rating: p.rating ?? null,
    ...(p.rating != null ? { reviews: p.userRatingCount ?? 0 } : {}),
    photoUrl: null,
    prov,
    attribution: 'Google Maps',
  };
}

/** Opening hours for a date from Google's regularOpeningHours (day 0 = Sunday). */
export function hoursOn(
  p: GooglePlace,
  dow: number,
): (OpenPeriod & { more?: OpenPeriod[] }) | null {
  const all = p.regularOpeningHours?.periods ?? [];
  const f = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  // Always open is written as one period that starts on Sunday and never closes.
  if (all.length === 1 && !all[0]!.close) return { open: '00:00', close: '23:59' };
  const [first, ...more] = all
    .filter((x) => x.open.day === dow)
    .map((x) => ({
      open: f(x.open.hour, x.open.minute),
      close: x.close ? f(x.close.hour, x.close.minute) : '23:59',
    }))
    .sort((a, b) => a.open.localeCompare(b.open))
    // Sessions with a short changeover (a museum, a playground) are one visit, not a closing.
    .reduce<OpenPeriod[]>((days, x) => {
      const last = days.at(-1);
      if (last && last.close > last.open && toMin(x.open) - toMin(last.close) <= 30)
        days[days.length - 1] = { open: last.open, close: x.close };
      else days.push(x);
      return days;
    }, []);
  return first ? { ...first, ...(more.length ? { more } : {}) } : null;
}
