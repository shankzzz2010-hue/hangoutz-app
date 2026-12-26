import { suggestKind } from '@kaki/shared';

import type { Person, Place } from '@/lib/backend';

import { friendDiscoveries, networkStage, sharedInterests } from './matching';

// Like placeFromRow: the kind is suggested from the record when none is stored.
const place = (id: string, over: Partial<Place>): Place => {
  const p = {
    id,
    name: id,
    description: '',
    category: 'other',
    priceBand: 1,
    tags: [],
    indoor: false,
    photoUrl: null,
    ...over,
  } as unknown as Place;
  return { ...p, kind: over.kind ?? suggestKind(p) };
};

const ben: Person = { id: 'ben', displayName: 'Ben', username: 'ben' };
const aisha: Person = { id: 'aisha', displayName: 'Aisha', username: 'aisha' };

const PLACES = [
  place('Boulder A', { category: 'sport', description: 'Bouldering gym with climbing walls.' }),
  place('Boulder B', { category: 'sport', description: 'Indoor climbing and bouldering.' }),
  place('Pool', { category: 'sport', description: 'Public swimming pool.' }),
  place('Lau Pa Sat', { category: 'hawker', description: 'Hawker centre.' }),
  place('Pottery', { category: 'workshop', description: 'Pottery workshop.' }),
  place('Crafts', { category: 'workshop', description: 'Leather craft studio.' }),
  place('Bishan Park', { category: 'outdoor', description: 'Neighbourhood park.' }),
  place('Changi Beach', { category: 'outdoor', description: 'Beach park.' }),
];

describe('sharedInterests', () => {
  it('level 2: different climbing gyms are still a shared interest in climbing', () => {
    const out = sharedInterests({
      places: PLACES,
      myHearts: new Set(['Boulder A']),
      friendHearts: new Map([['Boulder B', [ben]]]),
    });
    const active = out.find((t) => t.theme === 'active')!;
    expect(active.level).toBe(2);
    expect(active.reason).toBe('You and Ben both like climbing.');
    expect(active.ideas.map((p) => p.id)).toContain('Boulder B');
    expect(active.friends.map((f) => f.id)).toEqual(['ben']);
  });

  it('level 1 comes first and names the place', () => {
    const out = sharedInterests({
      places: PLACES,
      myHearts: new Set(['Boulder A', 'Lau Pa Sat']),
      friendHearts: new Map([
        ['Boulder B', [ben]],
        ['Lau Pa Sat', [aisha, ben]],
      ]),
    });
    expect(out[0]!.theme).toBe('food');
    expect(out[0]!.level).toBe(1);
    expect(out[0]!.reason).toBe('You, Aisha and Ben all saved Lau Pa Sat.');
  });

  it('level 3: same broad theme only, worded as a hint', () => {
    const out = sharedInterests({
      places: PLACES,
      myHearts: new Set(['Bishan Park']),
      friendHearts: new Map([['Changi Beach', [aisha]]]),
    });
    const nature = out.find((t) => t.theme === 'nature');
    expect(nature?.level).toBe(3);
    expect(nature?.reason).toMatch(/Aisha/);
    // Two workshops are the same kind, so that is a level-2 match.
    const make = sharedInterests({
      places: PLACES,
      myHearts: new Set(['Pottery']),
      friendHearts: new Map([['Crafts', [aisha]]]),
    }).find((t) => t.theme === 'make');
    expect(make?.level).toBe(2);
  });

  it('nothing in common, nothing shown', () => {
    expect(
      sharedInterests({
        places: PLACES,
        myHearts: new Set(['Pool']),
        friendHearts: new Map([['Lau Pa Sat', [ben]]]),
      }).filter((t) => t.theme === 'food'),
    ).toEqual([]);
  });
});

it('friend discoveries skip your own saves and say who saved them', () => {
  const d = friendDiscoveries(
    PLACES,
    new Set(['Pool']),
    new Map([
      ['Pool', [ben]],
      ['Pottery', [ben, aisha]],
      ['Crafts', [aisha]],
    ]),
  );
  expect(d.map((x) => x.place.id)).toEqual(['Pottery', 'Crafts']);
  expect(d[0]!.reason).toBe('Saved by 2 friends');
  expect(d[1]!.reason).toBe('Saved by Aisha');
});

it('network stage', () => {
  expect([0, 1, 2, 3].map(networkStage)).toEqual(['none', 'small', 'small', 'group']);
});
