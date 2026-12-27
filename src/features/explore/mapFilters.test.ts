import type { ExploreJudged } from './find';
import {
  countOf,
  isKind,
  KINDS,
  NO_FILTERS,
  openNames,
  passes,
  type MapFilters,
} from './mapFilters';

const you = { today: '2026-12-28', near: { lat: 1.3331, lng: 103.7422 }, friends: new Map(), hearts: new Set<string>() }; // prettier-ignore
const at = (o: Record<string, unknown>) =>
  ({
    tier: 1,
    card: { key: `place:${String(o.name)}`, kind: 'place', placeKind: null, kinds: [], lat: 1.3331, lng: 103.7422, photo: 0, link: null, costBand: null, startsOn: null, endsOn: null, openData: true, item: { kind: 'place', place: { id: 'x', category: 'restaurant', indoor: true } }, ...o },
  }) as unknown as ExploreJudged; // prettier-ignore
const f = (p: Partial<MapFilters>): MapFilters => ({ ...NO_FILTERS, ...p });

const korean = at({ name: 'Seoul Yummy', kinds: ['restaurant', 'korean_restaurant'] });
const park = at({ name: 'East Park', placeKind: 'park', lat: 1.3526, lng: 103.9447, openData: false, item: { kind: 'place', place: { id: 'p', category: 'outdoor', indoor: false } } }); // prettier-ignore

test('any of the kinds will do, and every group has to hold', () => {
  expect(passes(korean, f({ kinds: ['korean', 'park'] }), you)).toBe(true);
  expect(passes(park, f({ kinds: ['korean', 'park'] }), you)).toBe(true);
  expect(passes(park, f({ kinds: ['korean', 'park'], within: '3' }), you)).toBe(false);
  expect(passes(korean, f({ regions: ['west'], walk: '5' }), you)).toBe(true);
  expect(passes(korean, f({ towns: ['Tampines'] }), you)).toBe(false);
  expect(passes(park, f({ extras: ['outdoors'] }), you)).toBe(true);
  expect(passes(korean, f({ extras: ['outdoors'] }), you)).toBe(false);
});

test('what nobody recorded is left out, never guessed', () => {
  expect(passes(korean, f({ extras: ['free'] }), you)).toBe(false);
  expect(passes(korean, f({ within: '1' }), { ...you, near: null })).toBe(false);
  expect(passes(korean, f({ when: 'today' }), you)).toBe(false);
});

test('events by day, Sunday being the weekend', () => {
  const e = at({ kind: 'event', name: 'Fair', startsOn: '2027-01-02', endsOn: '2027-01-03' });
  expect(passes(e, f({ when: 'weekend' }), you)).toBe(true);
  expect(passes(e, f({ when: 'today' }), you)).toBe(false);
  expect(passes(e, f({ when: 'weekend' }), { ...you, today: '2027-01-03' })).toBe(true);
  expect(passes(e, f({ when: 'weekend' }), { ...you, today: '2027-01-04' })).toBe(false);
});

test('there are many, each with a name of its own', () => {
  const keys = KINDS.flatMap((g) => g.list.map((x) => x.key));
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys.length).toBeGreaterThan(55);
  expect(isKind(korean.card, 'restaurant')).toBe(true);
  expect(countOf(f({ kinds: ['a', 'b'], walk: '5' }))).toBe(3);
});

test('a kind asks the database for names it really uses', () => {
  expect(openNames(['korean'])).toEqual(['korean_restaurant']);
  const none = KINDS.flatMap((g) => g.list).filter((x) => x.open && !openNames([x.key]).length);
  expect(none.map((x) => x.key)).toEqual([]);
});
