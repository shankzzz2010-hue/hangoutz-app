/**
 * The hard rule, WHAT + WHERE, on requests all over Singapore. For each pair the test city holds one
 * venue that meets both, the right WHAT somewhere else, and the wrong WHAT in the right place. Only
 * the first may be chosen; when it is taken away, nothing may be swapped in and the other two must be
 * offered with what differs. Synthetic FIXTURE venues; coordinates are of real places.
 */
import { describe, expect, it } from 'vitest';
import type { GooglePlace } from './google.ts';
import { fixtureGeocoder, memoryQuota } from './fixtures.ts';
import { googleClient, GoogleBudget } from './google.ts';
import { generate, type PlannerDeps } from './pipeline.ts';
import { MALLS } from './mallData.ts';

const NOW = new Date('2026-12-18T02:00:00Z');
const FAR = { lat: 1.4491, lng: 103.8185, address: '1 Sembawang Rd, Singapore 779077' };

type Pair = {
  text: string;
  /** Google types of the right WHAT, or a name when type cannot show it. */
  types: string[];
  name?: string;
  at: { lat: number; lng: number; address: string };
};
const mall = (id: string) => {
  const m = MALLS.find((x) => x.id === id)!;
  return { lat: m.lat, lng: m.lng, address: `${m.street}, #02-11, Singapore ${m.postalCode}` };
};
const at = (lat: number, lng: number, address: string) => ({ lat, lng, address });

const PAIRS: Pair[] = [
  { text: 'korean lunch in Jem or Westgate', types: ['korean_restaurant'], at: mall('westgate') },
  { text: 'thai dinner at VivoCity', types: ['thai_restaurant'], at: mall('vivocity') },
  {
    text: 'japanese dinner in Bugis',
    types: ['japanese_restaurant'],
    at: at(1.3003, 103.8559, '200 Victoria St, Singapore 188021'),
  },
  {
    text: 'indian lunch in Little India',
    types: ['indian_restaurant'],
    at: at(1.3068, 103.8518, '48 Serangoon Rd, Singapore 217959'),
  },
  {
    text: 'find laksa in Katong',
    types: ['restaurant'],
    name: 'FIXTURE Laksa House',
    at: at(1.3052, 103.9046, '216 East Coast Rd, Singapore 428914'),
  },
  {
    text: 'bowling in Tampines',
    types: ['bowling_alley'],
    at: at(1.3536, 103.9447, '4 Tampines Central 5, Singapore 529510'),
  },
  {
    text: 'karaoke in Orchard',
    types: ['karaoke'],
    at: at(1.3021, 103.8383, '181 Orchard Rd, Singapore 238896'),
  },
  {
    text: 'board games near Bugis MRT',
    types: ['store'],
    name: 'FIXTURE Board Game Cafe',
    at: at(1.2989, 103.8571, '12 Liang Seah St, Singapore 189034'),
  },
  {
    text: 'italian dinner near Novena MRT',
    types: ['italian_restaurant'],
    at: at(1.3205, 103.8447, '238 Thomson Rd, Singapore 307683'),
  },
  {
    text: 'vintage shop along Haji Lane',
    types: ['clothing_store'],
    name: 'FIXTURE Vintage Shop',
    at: at(1.3009, 103.8588, '35 Haji Ln, Singapore 189226'),
  },
  {
    text: 'climbing in Kallang',
    types: ['rock_climbing_gym'],
    at: at(1.3083, 103.8713, '5 Kallang Way, Singapore 349029'),
  },
  {
    text: 'escape room in Clarke Quay',
    types: ['escape_game'],
    name: 'FIXTURE Escape Room',
    at: at(1.2895, 103.8462, '3 River Valley Rd, Singapore 179024'),
  },
  {
    text: 'vietnamese lunch in Joo Chiat',
    types: ['vietnamese_restaurant'],
    at: at(1.3125, 103.9005, '178 Joo Chiat Rd, Singapore 427449'),
  },
  {
    text: 'french dinner in Tanjong Pagar',
    types: ['french_restaurant'],
    at: at(1.2767, 103.8446, '25 Duxton Hill, Singapore 089608'),
  },
  {
    text: 'mexican dinner in Holland Village',
    types: ['mexican_restaurant'],
    at: at(1.3112, 103.7949, '17 Lorong Liput, Singapore 277731'),
  },
  {
    text: 'ice skating at JCube or in Jurong East',
    types: ['ice_skating_rink'],
    at: at(1.3331, 103.7421, '2 Jurong East Central 1, Singapore 609731'),
  },
  {
    text: 'museum in the city',
    types: ['museum'],
    at: at(1.2968, 103.8487, '93 Stamford Rd, Singapore 178897'),
  },
  {
    text: 'thai or japanese dinner at Causeway Point',
    types: ['japanese_restaurant'],
    at: mall('causeway-point'),
  },
  {
    text: 'pottery in Ang Mo Kio',
    types: ['art_studio'],
    name: 'FIXTURE Pottery Studio',
    at: at(1.3696, 103.8483, '53 Ang Mo Kio Ave 3, Singapore 569933'),
  },
  {
    text: 'library in Punggol',
    types: ['library'],
    at: at(1.4084, 103.9052, '1 Punggol Dr, Singapore 828629'),
  },
];

const GEO = {
  katong: [{ name: 'Katong', address: 'Katong', lat: 1.3052, lng: 103.9046, postalCode: null }],
  'joo chiat': [
    { name: 'Joo Chiat', address: 'Joo Chiat Road', lat: 1.3128, lng: 103.9009, postalCode: null },
  ],
  'holland village': [
    {
      name: 'Holland Village',
      address: 'Holland Village',
      lat: 1.3115,
      lng: 103.7959,
      postalCode: null,
    },
  ],
  'haji lane': [
    { name: 'Haji Lane', address: 'Haji Lane', lat: 1.3009, lng: 103.8588, postalCode: null },
  ],
  jcube: [
    {
      name: 'JCube',
      address: '2 Jurong East Central 1 Singapore 609731',
      lat: 1.3332,
      lng: 103.7401,
      postalCode: '609731',
    },
  ],
};

const place = (id: string, name: string, types: string[], p: Pair['at'], d = 0): GooglePlace => ({
  id: `${id}_fixture_place`,
  displayName: { text: name },
  formattedAddress: p.address,
  location: { latitude: p.lat + d, longitude: p.lng + d },
  types,
});

function deps(places: GooglePlace[]): PlannerDeps {
  let n = 0;
  return {
    now: NOW,
    geocode: fixtureGeocoder(GEO),
    google: googleClient({
      apiKey: 'fixture-key',
      quota: memoryQuota(),
      budget: new GoogleBudget(),
      now: NOW,
      // A careless search engine: any kind of place, whatever was asked. It keeps only the one
      // promise Google makes: nothing outside a restricted rectangle. The rule must hold anyway.
      fetchFn: async (url, init) => {
        const r = JSON.parse(String(init?.body ?? '{}')).locationRestriction?.rectangle;
        const found = places.filter(
          ({ location: l }) =>
            !r ||
            (l!.latitude >= r.low.latitude &&
              l!.latitude <= r.high.latitude &&
              l!.longitude >= r.low.longitude &&
              l!.longitude <= r.high.longitude),
        );
        return new Response(JSON.stringify(url.endsWith(':searchText') ? { places: found } : {}), {
          status: 200,
        });
      },
    }),
    catalogue: null,
    osm: null,
    router: null,
    showtimes: null,
    llm: null,
    newId: () => `id${++n}`,
  };
}

/** Something that is never what any pair asks for. */
const WRONG = { types: ['car_repair', 'bank'], name: 'FIXTURE Something Else' };

describe('WHAT + WHERE', () => {
  it('has at least 15 different pairs', () => expect(PAIRS.length).toBeGreaterThanOrEqual(15));

  for (const pair of PAIRS)
    it(pair.text, async () => {
      const good = place('good', pair.name ?? 'FIXTURE Right Place', pair.types, pair.at);
      const elsewhere = place('away', pair.name ?? 'FIXTURE Elsewhere', pair.types, FAR);
      const other = place('other', WRONG.name, WRONG.types, pair.at, 0.0001);

      const r = await generate(pair.text, deps([elsewhere, other, good]), { date: '2026-12-19' });
      if (r.kind !== 'plan') throw new Error('asked a question');
      expect(r.plan.stops.map((s) => s.candidate.providerId)).toEqual(['good_fixture_place']);
      expect(r.plan.unfilled).toEqual([]);
      expect(r.verdict.status).not.toBe('fail');
      expect(r.verdict.checks.some((c) => c.id.startsWith('container:') && c.ok)).toBe(true);

      const none = await generate(pair.text, deps([elsewhere, other]), { date: '2026-12-19' });
      if (none.kind !== 'plan') throw new Error('asked a question');
      expect(none.plan.stops).toEqual([]);
      const card = none.plan.unfilled[0]!;
      const away = card.relaxOptions.find((c) => c.providerId === 'away_fixture_place');
      expect(away, 'offers the right WHAT elsewhere').toBeTruthy();
      expect(card.differs?.[away!.id]).toMatch(/not (at|in|near|on) /);
    });

  it('a venue the search returned for a dish counts, but is marked as an estimate', async () => {
    const p = PAIRS.find((x) => x.text.includes('laksa'))!;
    const vague = place('vague', 'FIXTURE Auntie Stall', ['restaurant'], p.at);
    const r = await generate(p.text, deps([vague]), { date: '2026-12-19' });
    if (r.kind !== 'plan') throw new Error('asked a question');
    expect(r.verdict.checks.find((c) => c.id.startsWith('what:'))).toMatchObject({
      ok: true,
      status: 'estimated',
    });
  });

  it('halal is hard: an unmarked place in the right area is refused', async () => {
    const spot = at(1.3536, 103.9447, '4 Tampines Central 5, Singapore 529510');
    const d = deps([]);
    d.catalogue = async () => [];
    d.osm = async () => [
      {
        id: 'osm:node/1',
        provider: 'osm',
        providerId: 'node/1',
        name: 'FIXTURE Pork House',
        category: 'restaurant',
        ...spot,
        cuisine: [],
        cuisineProv: null,
        mallId: null,
        containmentProv: null,
        cost: null,
        hours: null,
        rating: null,
        photoUrl: null,
        prov: { source: 'osm', sourceUrl: null, fetchedAt: null, status: 'estimated' },
        attribution: null,
      },
    ];
    const r = await generate('halal lunch in Tampines', d, { date: '2026-12-19' });
    if (r.kind !== 'plan') throw new Error('asked a question');
    expect(r.plan.stops).toEqual([]);
    expect(r.plan.unfilled[0]!.message).toContain('halal');
  });

  it('"the search returned it" is not enough when nothing about the venue fits', async () => {
    const { matchWhat } = await import('./what.ts');
    const { candidateFromGoogle } = await import('./google.ts');
    const venue = (name: string, types: string[], foundFor: string) => ({
      ...candidateFromGoogle(
        {
          id: name,
          displayName: { text: name },
          formattedAddress: '1 FIXTURE Rd, Singapore 123456',
          location: { latitude: 1.35, longitude: 103.84 },
          types,
        } as GooglePlace,
        '2026-12-18T02:00:00Z',
      )!,
      foundFor,
    });
    const slot = (x: object) =>
      ({ id: 's', order: 0, containerHardness: 'hard', userRequested: true, ...x }) as never;
    const doing = (title: string) => slot({ kind: 'activity', title });
    const eating = (dish: string) => slot({ kind: 'meal', mealType: 'dessert', dish });
    // A dish we know may come from the search; "ethiopian" needs the venue's own name or type.
    const plainPlace = venue('FIXTURE Green Delights', ['restaurant'], '');
    for (const w of ['ethiopian', 'michelin star', 'peruvian', 'surfing'])
      expect(matchWhat({ ...plainPlace, foundFor: w }, eating(w)).ok, w).toBe(false);
    expect(matchWhat({ ...plainPlace, foundFor: 'fish soup' }, eating('fish soup')).ok).toBe(true);
    const park = venue('FIXTURE Water Playground', ['park'], 'whale watching');
    expect(matchWhat(park, doing('whale watching')).ok).toBe(false);
    const any = venue('FIXTURE Town Park', ['park'], 'trampoline park');
    for (const kind of ['trampoline park', 'theme park', 'water park', 'skate park'])
      expect(matchWhat({ ...any, foundFor: kind }, doing(kind)).ok, kind).toBe(false);
    expect(matchWhat({ ...any, foundFor: 'park' }, doing('park')).ok).toBe(true);
    const nails = venue('FIXTURE Beauty', ['nail_salon'], 'nail art');
    expect(matchWhat(nails, doing('nail art')).ok).toBe(true);
    const yoghurt = venue('FIXTURE Froyo', ['dessert_shop', 'cafe'], 'bubble tea');
    expect(matchWhat(yoghurt, eating('bubble tea')).ok).toBe(false);
    const tea = venue('FIXTURE Cup', ['tea_house', 'cafe'], 'bubble tea');
    expect(matchWhat(tea, eating('bubble tea')).ok).toBe(true);
    const laksa = venue('FIXTURE Kitchen', ['restaurant'], 'laksa');
    expect(matchWhat(laksa, eating('laksa'))).toMatchObject({ ok: true, status: 'estimated' });
  });
});
