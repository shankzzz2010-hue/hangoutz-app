import type { Listing, Place } from '@/lib/backend';

import { asCandidate, asStop, findItem, mapPin, sharedDays, whyNot } from './around';

const NOW = '2026-12-25T04:00:00Z';
const TODAY = '2026-12-25';
const pottery = {
  id: 'p1',
  name: 'Kiln Room',
  category: 'activity',
  address: '1 Test Road',
  lat: 1.31,
  lng: 103.76,
  priceBand: 2,
  indoor: true,
  description: '',
} as unknown as Place;
const show = (id: string, over: Partial<Listing>) =>
  ({
    id,
    title: `Show ${id}`,
    categoryKey: 'arts_culture',
    startsAt: '2026-12-28T00:00:00+08:00',
    endsAt: '2027-01-04T00:00:00+08:00',
    locationName: 'Clementi',
    address: null,
    lat: null,
    lng: null,
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    ...over,
  }) as unknown as Listing;
const pick = (l: Listing) => findItem({ kind: 'event', id: l.id }, [pottery], [l]);
const place = findItem({ kind: 'place', id: 'p1' }, [pottery], []);

describe('Plan my day around these', () => {
  it('hands the planner the exact place and event, each at its own pin', () => {
    expect(asCandidate(place, NOW)).toMatchObject({ providerId: 'p1', lat: 1.31, lng: 103.76 });
    const event = asCandidate(pick(show('a', {})), NOW);
    expect(event).toMatchObject({
      provider: 'event',
      providerId: 'a',
      event: { from: '2026-12-28', to: '2027-01-04', timeKnown: false },
    });
    // Nobody here has checked it, so it does not say so.
    expect(event!.prov.status).toBe('estimated');
  });

  it('says why something cannot be planned instead of guessing', () => {
    expect(whyNot(place, TODAY)).toBeNull();
    expect(whyNot(pick(show('a', { startsAt: null })), TODAY)).toMatch(/dates/);
    expect(whyNot(pick(show('a', { locationName: null })), TODAY)).toMatch(/map/);
    expect(
      whyNot(
        pick(
          show('a', {
            startsAt: '2026-12-01T00:00:00+08:00',
            endsAt: '2026-12-02T00:00:00+08:00',
          }),
        ),
        TODAY,
      ),
    ).toBe('It is over.');
    expect(whyNot(findItem({ kind: 'event', id: 'gone' }, [], []), TODAY)).toMatch(/any more/);
  });

  it('takes a map result only when it is really that place', () => {
    const hit = (name: string) => ({ placeId: null, name, address: null, lat: 1.3, lng: 103.8 });
    expect(mapPin('F1 Pit Building', [hit('PIT STOP CAFE'), hit('F1 PIT BUILDING')])).toEqual({
      lat: 1.3,
      lng: 103.8,
    });
    expect(mapPin('Chinatown and Gardens by the Bay', [hit('GARDENS BY THE BAY')])).toBeNull();
    // An event at one of our places uses our pin for it.
    expect(pick(show('a', { locationName: 'Kiln Room' })).pin).toEqual({ lat: 1.31, lng: 103.76 });
  });

  it('offers only days every event is on', () => {
    const a = pick(show('a', {}));
    const b = pick(show('b', { startsAt: '2027-01-02T00:00:00+08:00' }));
    const c = pick(show('c', { startsAt: '2027-02-01T00:00:00+08:00', endsAt: null }));
    expect(sharedDays([place], TODAY)).toEqual({ from: TODAY, to: null });
    expect(sharedDays([place, a, b], TODAY)).toEqual({ from: '2027-01-02', to: '2027-01-04' });
    expect(sharedDays([a, c], TODAY)).toBeNull();
  });

  it('goes to the end of a plan that exists, after the last stop', () => {
    const last = asStop(place, [])!;
    expect(last.startsAt).toBeNull();
    const next = asStop(pick(show('a', {})), [{ ...last, startsAt: '2026-12-28T06:00:00Z', durationMinutes: 90 }]); // prettier-ignore
    expect(next).toMatchObject({ startsAt: '2026-12-28T07:30:00.000Z', listingId: 'a' });
  });
});
