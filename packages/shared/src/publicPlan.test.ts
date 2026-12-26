import { describe, expect, it } from 'vitest';

import { generate } from './aiplanner/pipeline.ts';
import type { Candidate } from './aiplanner/types.ts';
import { halfHoursText, publicCopy, publicFacts, publicTitle, publicWordsProblem, sameDay, type RealStop } from './publicPlan.ts'; // prettier-ignore

const stop = (x: Partial<RealStop>): RealStop => ({
  name: 'SECRET',
  placeId: null,
  placePublic: false,
  placeFood: false,
  listingId: null,
  listingLong: false,
  googlePlaceId: null,
  stopKind: null,
  startsAt: null,
  minutes: null,
  cost: null,
  ...x,
});

describe('the public copy', () => {
  it('keeps public places, says what was left out, and holds nothing private', () => {
    const { copy, left_out } = publicCopy([
      stop({ placeId: 'a', placePublic: true, startsAt: '2026-01-10T02:07:00Z', minutes: 97, cost: 8 }), // prettier-ignore
      stop({ placeId: 'b', placePublic: true, placeFood: true, startsAt: '2026-01-10T04:30:00Z', cost: 6 }), // prettier-ignore
      stop({ name: 'My home' }),
      stop({ name: 'Added', placeId: 'c' }),
      stop({ name: 'Concert', listingId: 'd' }),
    ]);
    expect(copy).toEqual({
      stops: [
        { place_id: 'a', kind: 'activity', minutes: 90 },
        { place_id: 'b', kind: 'lunch', minutes: 60 },
      ],
      time_of_day: 'morning',
      half_hours: 7,
      budget: 'under_20',
    });
    expect(left_out.map((x) => x.why)).toEqual(['private', 'added', 'one_day']);
    expect(JSON.stringify(copy)).not.toMatch(/SECRET|2026|home/);
  });
  it('never guesses a budget', () => {
    const { copy } = publicCopy([
      stop({ placeId: 'a', placePublic: true, cost: 5 }),
      stop({ googlePlaceId: 'ChIJabcdefghij' }),
    ]);
    expect(copy.budget).toBeNull();
    expect(publicFacts({ ...copy, title: null, note: null, vibe: null })).toBe('About 2 hours');
  });
  it('reads like a person', () => {
    expect(halfHoursText(1)).toBe('About half an hour');
    expect(halfHoursText(2)).toBe('About 1 hour');
    expect(halfHoursText(3)).toBe('About 1 and a half hours');
    expect(publicTitle({ title: null }, ['A', 'B', 'C'])).toBe('A, B and 1 more');
  });
  it('knows when the copy changed after it was shown', () => {
    const day = { title: null, note: null, vibe: null, time_of_day: 'any', half_hours: 2, budget: null, stops: [{ place_id: 'a', kind: 'food', minutes: 60 }] } as const; // prettier-ignore
    const copy = { ...day, stops: [...day.stops] };
    expect(sameDay(copy, { ...copy, stops: [{ minutes: 60, kind: 'food', place_id: 'a' }] })).toBe(true); // prettier-ignore
    expect(sameDay(copy, { ...copy, stops: [{ place_id: 'b', kind: 'food', minutes: 60 }] })).toBe(false); // prettier-ignore
  });
  it('refuses names and contacts in the words', () => {
    expect(publicWordsProblem('Lunch with Mei', ['Mei Ling'])).toMatch(/names/);
    expect(publicWordsProblem('Meiji shrine vibes', ['Mei Ling'])).toBeNull();
    expect(publicWordsProblem('call 9123 4567', [])).toMatch(/phone/);
  });
});

describe('using a shared plan', () => {
  const place = (id: string, name: string, category: Candidate['category'], lat: number) =>
    ({
      id,
      provider: 'catalogue',
      providerId: id,
      name,
      category,
      lat,
      lng: 103.85,
      address: 'x',
      cuisine: [],
      tags: [],
      cuisineProv: null,
      mallId: null,
      containmentProv: null,
      cost: null,
      hours: null,
      rating: null,
      photoUrl: null,
      prov: { source: 'catalogue', sourceUrl: null, fetchedAt: '2026-01-01T00:00:00Z', status: 'verified' }, // prettier-ignore
    }) as unknown as Candidate;
  const deps = (google: unknown) =>
    ({
      now: new Date('2026-12-25T02:00:00Z'),
      google,
      catalogue: null,
      osm: null,
      llm: null,
      router: null,
      geocode: async () => [],
      showtimes: null,
    }) as never;
  const far = place('p1', 'Far Museum', 'museum', 1.4);
  const near = place('p2', 'Near Park', 'park', 1.3);
  const home = { id: 'ChIJhomehomehome', displayName: { text: 'Blk 1' }, location: { latitude: 1.3, longitude: 103.8 }, formattedAddress: 'Blk 1, Singapore 123456', types: ['premise', 'street_address'] }; // prettier-ignore

  it('keeps their stops and order, adds nothing, and says what it could not find', async () => {
    const r = await generate(
      '',
      deps({ blocked: null, details: async () => home, textSearch: async () => { throw new Error('no search is needed'); } }), // prettier-ignore
      {
        date: '2026-12-28',
        shared: {
          timeOfDay: 'afternoon',
          stops: [
            { kind: 'activity', minutes: 45, candidate: far },
            { kind: 'activity', minutes: 90, candidate: near },
            { kind: 'dinner', minutes: 60, google: 'ChIJhomehomehome' },
          ],
        },
      },
    );
    if (r.kind !== 'plan') throw new Error('expected a plan');
    expect(r.plan.stops.map((s) => s.candidate.name)).toEqual(['Far Museum', 'Near Park']);
    expect(r.plan.stops[0]!.start >= '14:00').toBe(true);
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    expect(mins(r.plan.stops[0]!.end) - mins(r.plan.stops[0]!.start)).toBe(45);
    expect(r.plan.notes.join(' ')).toMatch(/One stop could not be looked up/);
    expect(r.plan.unfilled).toEqual([]);
  });
});
