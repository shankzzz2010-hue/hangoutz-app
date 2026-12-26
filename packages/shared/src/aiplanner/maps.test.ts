import { describe, expect, it } from 'vitest';

import { areaCentre, fairMeetingPoint, HOME_AREAS } from './areas.ts';
import { decodePath, googleDayUrl, googleLegUrl, linesFor, segmentText } from './maps.ts';
import { mergeSamePlace } from './retrieve.ts';
import type { Candidate } from './types.ts';
import { googleRouter, ROUTES_FIELDS } from './travel.ts';
import { openPlacesArgs, searchOpenPlaces, type OpenPlaceRow } from './open.ts';

// Google's own documentation example for the encoded polyline format.
const PATH = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

describe('route map', () => {
  it('decodes a path and draws only what the routing service sent', () => {
    expect(decodePath(PATH)).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ]);
    const seg = { line: null, from: null, to: null, minutes: 3 };
    const lines = linesFor([
      {
        segments: [
          { ...seg, mode: 'walk', path: PATH },
          { ...seg, mode: 'mrt', line: 'EW', path: PATH },
        ],
      },
      { segments: [{ ...seg, mode: 'bus', path: null }] },
      {},
    ]);
    expect(lines.map((l) => l.dotted)).toEqual([true, false]);
    expect(lines[1]!.color).toBe('#009645');
    expect(
      segmentText({ ...seg, mode: 'bus', line: '98', from: 'Blk 266', to: 'Jurong East Int' }),
    ).toBe('Bus 98, Blk 266 to Jurong East Int · 3 min');
  });

  it('links each journey and the day to Google Maps', () => {
    const a = { lat: 1.34, lng: 103.74 };
    const b = { lat: 1.33, lng: 103.75 };
    expect(googleLegUrl(a, b, 'public')).toContain('travelmode=transit');
    expect(googleDayUrl([a, b, a])).toContain('waypoints=1.33%2C103.75');
    expect(googleDayUrl([])).toBeNull();
  });

  it('reads a Google route, and calls nothing when the free amount is used up', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchFn = async (url: string, init?: RequestInit) => {
      calls.push({ url, ...(init ? { init } : {}) });
      return new Response(
        JSON.stringify({
          routes: [
            {
              duration: '1140s',
              distanceMeters: 2500,
              legs: [
                {
                  steps: [
                    {
                      travelMode: 'WALK',
                      staticDuration: '240s',
                      polyline: { encodedPolyline: PATH },
                    },
                    {
                      travelMode: 'TRANSIT',
                      staticDuration: '600s',
                      polyline: { encodedPolyline: PATH },
                      transitDetails: {
                        stopDetails: { departureStop: { name: 'A' }, arrivalStop: { name: 'B' } },
                        transitLine: { nameShort: '98', vehicle: { type: 'BUS' } },
                      },
                    },
                  ],
                },
              ],
            },
          ],
        }),
      );
    };
    const from = { lat: 1.3438, lng: 103.7468 };
    const to = { lat: 1.33, lng: 103.72 };
    const ok = await googleRouter('k', async () => true, 'now', fetchFn)(
      from,
      to,
      'public',
      '2026-12-26',
      '11:30',
    );
    expect(ok).toMatchObject({ minutes: 19, mode: 'public', prov: { source: 'google_routes' } });
    expect(ok!.segments!.map((s) => [s.mode, s.line, s.from])).toEqual([
      ['walk', null, null],
      ['bus', '98', 'A'],
    ]);
    const sent = calls[0]!.init!;
    expect((sent.headers as Record<string, string>)['X-Goog-FieldMask']).toBe(ROUTES_FIELDS);
    expect(JSON.parse(sent.body as string).departureTime).toBe('2026-12-26T03:30:00.000Z');
    expect(
      await googleRouter('k', async () => false, 'now', fetchFn)(
        from,
        to,
        'public',
        '2026-12-26',
        '11:30',
      ),
    ).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

describe('fair meeting point', () => {
  it('is an interchange between the areas shared, and needs two people', () => {
    expect(HOME_AREAS.filter((a) => !areaCentre(a))).toEqual([]);
    expect(fairMeetingPoint([{ area: 'Bedok', people: 1 }])).toBeNull();
    const p = fairMeetingPoint([
      { area: 'Tampines', people: 1 },
      { area: 'Jurong West', people: 1 },
    ])!;
    expect(p.lng).toBeGreaterThan(103.79);
    expect(p.lng).toBeLessThan(103.89);
  });
});

describe('one venue from two sources', () => {
  it('keeps our own entry, so hearts follow the place, and adds what the open data knows', () => {
    const prov = { source: 'catalogue', status: 'verified', fetchedAt: 'now' } as const;
    const at = { lat: 1.2966, lng: 103.8485, cuisine: [], address: null, prov };
    const list = [
      {
        ...at,
        id: 'overture:1',
        provider: 'overture',
        name: 'National Museum of Singapore',
        category: 'museum',
        tags: ['history_museum'],
      },
      {
        ...at,
        id: 'catalogue:1',
        provider: 'catalogue',
        name: 'The National Museum of Singapore',
        category: 'museum',
        tags: ['museum'],
      },
      {
        ...at,
        id: 'overture:2',
        provider: 'overture',
        name: 'National Museum Cafe',
        category: 'cafe',
        tags: [],
      },
    ] as unknown as Candidate[];
    const out = mergeSamePlace(list);
    expect(out.map((c) => c.id)).toEqual(['catalogue:1', 'overture:2']);
    expect(out[0]!.tags).toEqual(['museum', 'history_museum']);
  });
});

describe('a Google place we also hold', () => {
  const at = { lat: 1.3331, lng: 103.7432, cuisine: [], address: null };
  const g = {
    ...at,
    id: 'google_places:g',
    provider: 'google_places',
    providerId: 'g',
    name: 'Seorae',
    address: 'Google address',
  };
  it('keeps the live Google entry and carries our storable copy, once', () => {
    const o = {
      ...at,
      prov: { sourceUrl: 'https://seorae.sg' },
      id: 'overture:o',
      provider: 'overture',
      providerId: 'o',
      name: 'SEORAE',
      address: 'Our address',
    };
    const out = mergeSamePlace([g, o] as unknown as Candidate[]);
    expect(out.map((c) => c.id)).toEqual(['google_places:g']);
    expect(out[0]!.ours).toMatchObject({
      providerId: 'o',
      name: 'SEORAE',
      address: 'Our address',
      website: 'https://seorae.sg',
    });
  });
  it('gives way to our own catalogue, where hearts live', () => {
    const c = { ...at, id: 'catalogue:c', provider: 'catalogue', providerId: 'c', name: 'Seorae' };
    expect(mergeSamePlace([g, c] as unknown as Candidate[]).map((x) => x.id)).toEqual([
      'catalogue:c',
    ]);
  });
  it('has no storable copy when only Google knows it', () => {
    expect(mergeSamePlace([g] as unknown as Candidate[])[0]!.ours).toBeUndefined();
  });
});

describe('open places search', () => {
  const row = (
    id: string,
    name: string,
    kinds: string[],
    extra: Partial<OpenPlaceRow> = {},
  ): OpenPlaceRow => ({
    id,
    name,
    kinds,
    category: 'restaurant',
    address: null,
    lat: 1.3,
    lng: 103.85,
    website: null,
    confidence: 0.95,
    checked_on: null,
    ...extra,
  });
  it('asks for each cuisine separately and puts the asked-for building first', () => {
    const q = { lat: 1.3, lng: 103.85, radiusM: 800, kind: 'meal' as const };
    expect(openPlacesArgs({ ...q, cuisine: ['thai', 'japanese'] })).toHaveLength(2);
    const [a] = openPlacesArgs({
      ...q,
      cuisine: ['korean'],
      malls: [{ postalCode: '608549' } as never],
    });
    const found = searchOpenPlaces(
      [
        row('1', 'Near', ['korean_restaurant']),
        row('2', 'Inside', ['korean_restaurant'], { address: 'X, Singapore 608549', lat: 1.301 }),
        row('3', 'Sushi', ['japanese_restaurant']),
      ],
      a!,
    );
    expect(found.map((r) => r.name)).toEqual(['Inside', 'Near']);
  });
});
