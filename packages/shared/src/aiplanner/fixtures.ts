/**
 * Recorded and synthetic fixtures for tests, the benchmark and demo mode. Never used in production.
 *
 *   - ONEMAP_FIXTURE: real OneMap answers recorded 2026-12-19 through the search-location function.
 *   - GOOGLE_FIXTURE: SYNTHETIC Google Places (New) responses in the API's own shape. Every venue
 *     name starts with "FIXTURE" and is not a real business: no Google key was available to record
 *     real responses, and the planner must never present invented venues as real.
 */
import { googleClient, GoogleBudget, type GooglePlace, type QuotaStore } from './google.ts';
import type { GeoHit, Geocoder } from './resolve.ts';
import type { Candidate } from './types.ts';
import type { CandidateQuery } from './retrieve.ts';
import { distanceKm } from './time.ts';

export const ONEMAP_FIXTURE: Record<string, GeoHit[]> = {
  'toh guan': [
    {
      name: 'Toh Guan Road',
      address: 'Toh Guan Road',
      lat: 1.336700851566303,
      lng: 103.7476153935622,
      postalCode: null,
    },
  ],
  'toh guan centre': [
    {
      name: 'Toh Guan Centre',
      address: '21 Toh Guan Road East Toh Guan Centre Singapore 608609',
      lat: 1.3376451991357,
      lng: 103.7546831574749,
      postalCode: '608609',
    },
  ],
  'jurong east': [
    {
      name: 'Jurong East MRT Station (JE5)',
      address: '10 Jurong East Street 12 Singapore 609690',
      lat: 1.333207,
      lng: 103.742308,
      postalCode: '609690',
    },
  ],
};

/** A geocoder over recorded answers (and, for the benchmark, mall coordinates via resolve). */
export const fixtureGeocoder =
  (extra: Record<string, GeoHit[]> = {}): Geocoder =>
  async (q) => {
    const k = q.toLowerCase().trim();
    return extra[k] ?? ONEMAP_FIXTURE[k] ?? [];
  };

const place = (
  id: string,
  name: string,
  address: string,
  lat: number,
  lng: number,
  types: string[],
  extra: Partial<GooglePlace> = {},
): GooglePlace => ({
  id,
  displayName: { text: name },
  formattedAddress: address,
  location: { latitude: lat, longitude: lng },
  types,
  primaryType: types[0],
  ...extra,
});

/** SYNTHETIC places, in Google's response shape, around Jem and Westgate (and decoys outside). */
export const GOOGLE_PLACES_FIXTURE: GooglePlace[] = [
  place(
    'FIXTUREjemKorean01',
    'FIXTURE Korean Kitchen A (test data)',
    '50 Jurong Gateway Rd, #03-10 Jem, Singapore 608549',
    1.33335,
    103.74331,
    ['korean_restaurant', 'restaurant'],
    { rating: 4.3, priceLevel: 'PRICE_LEVEL_MODERATE' },
  ),
  place(
    'FIXTUREwgKorean002',
    'FIXTURE Korean BBQ B (test data)',
    '3 Gateway Dr, #02-05 Westgate, Singapore 608532',
    1.33418,
    103.74272,
    ['korean_restaurant', 'restaurant'],
    { rating: 4.1, priceLevel: 'PRICE_LEVEL_MODERATE' },
  ),
  place(
    'FIXTUREyuhuaKor003',
    'FIXTURE Korean Stall C (test data)',
    '347 Jurong East Ave 1, Yuhua Hawker Centre, Singapore 600347',
    1.34372,
    103.73734,
    ['korean_restaurant', 'food_court'],
    { rating: 4.0, priceLevel: 'PRICE_LEVEL_INEXPENSIVE' },
  ),
  place(
    'FIXTUREjemWestrn04',
    'FIXTURE Western Grill D (test data)',
    '50 Jurong Gateway Rd, #B1-20 Jem, Singapore 608549',
    1.33322,
    103.74318,
    ['american_restaurant', 'restaurant'],
    { rating: 4.2, priceLevel: 'PRICE_LEVEL_MODERATE' },
  ),
  place(
    'FIXTUREwgItalian05',
    'FIXTURE Pasta House E (test data)',
    '3 Gateway Dr, #03-12 Westgate, Singapore 608532',
    1.33409,
    103.74288,
    ['italian_restaurant', 'restaurant'],
    { rating: 4.0, priceLevel: 'PRICE_LEVEL_INEXPENSIVE' },
  ),
  place(
    'FIXTUREjcubeWst06',
    'FIXTURE Steak Corner F (test data)',
    '2 Jurong East Central 1, Singapore 609731',
    1.33331,
    103.74013,
    ['steak_house', 'restaurant'],
    { rating: 4.4, priceLevel: 'PRICE_LEVEL_EXPENSIVE' },
  ),
  place(
    'FIXTUREjemJapan007',
    'FIXTURE Ramen Bar G (test data)',
    '50 Jurong Gateway Rd, #01-15 Jem, Singapore 608549',
    1.33331,
    103.74325,
    ['japanese_restaurant', 'ramen_restaurant', 'restaurant'],
    { rating: 4.5, priceLevel: 'PRICE_LEVEL_INEXPENSIVE' },
  ),
];

const CUISINE_TYPES: Record<string, string[]> = {
  korean: ['korean_restaurant'],
  western: ['american_restaurant', 'steak_house', 'italian_restaurant', 'french_restaurant'],
  japanese: ['japanese_restaurant', 'ramen_restaurant'],
  italian: ['italian_restaurant'],
};

/** A fetch that answers Places (New) requests from GOOGLE_PLACES_FIXTURE, like the real API would. */
export function googleFixtureFetch(places: GooglePlace[] = GOOGLE_PLACES_FIXTURE) {
  const calls: Array<{ url: string; fieldMask: string | null; body: unknown }> = [];
  const f = async (url: string, init?: RequestInit): Promise<Response> => {
    const headers = new Headers(init?.headers);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, fieldMask: headers.get('X-Goog-FieldMask'), body });
    if (url.endsWith(':searchText')) {
      const q = String(body.textQuery).toLowerCase();
      // Like the real API: a restriction shuts out everything else, a bias shuts out nothing.
      const r = body.locationRestriction?.rectangle;
      const wanted = Object.entries(CUISINE_TYPES)
        .filter(([k]) => q.includes(k))
        .flatMap(([, v]) => v);
      const hits = places.filter(
        (p) =>
          (!r ||
            (p.location!.latitude >= r.low.latitude &&
              p.location!.latitude <= r.high.latitude &&
              p.location!.longitude >= r.low.longitude &&
              p.location!.longitude <= r.high.longitude)) &&
          (wanted.length === 0 || p.types!.some((t) => wanted.includes(t))),
      );
      return new Response(JSON.stringify({ places: hits }), { status: 200 });
    }
    const id = url.split('/places/')[1];
    const p = places.find((x) => x.id === id);
    return new Response(JSON.stringify(p ?? {}), { status: p ? 200 : 404 });
  };
  return Object.assign(f, { calls });
}

/** An in-memory quota store with the same contract as api_usage_hit(). */
export function memoryQuota(
  start: Record<string, number> = {},
): QuotaStore & { counts: Record<string, number> } {
  const counts = { ...start };
  return {
    counts,
    async increment(provider, sku, month, limit) {
      const k = `${provider}|${sku}|${month}`;
      const n = counts[k] ?? 0;
      if (n >= limit) return false;
      counts[k] = n + 1;
      return true;
    },
  };
}

export function fixtureGoogle(
  now: Date,
  opts: { places?: GooglePlace[]; quota?: QuotaStore } = {},
) {
  const fetchFn = googleFixtureFetch(opts.places);
  const client = googleClient({
    apiKey: 'fixture-key',
    quota: opts.quota ?? memoryQuota(),
    budget: new GoogleBudget(),
    now,
    fetchFn,
  });
  return { client, fetchFn };
}

/** A catalogue source over given candidates (the demo passes the real catalogue snapshot). */
export const listCatalogue = (all: Candidate[]) => async (q: CandidateQuery) =>
  all.filter((c) => distanceKm(c, q) * 1000 <= q.radiusM);
