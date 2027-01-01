/**
 * Google finds the places (ADR-062). The venues below are SYNTHETIC answers in Google's shape,
 * named "TEST": a tiny city where our own lists are full of wrong answers on purpose.
 */
import { describe, expect, it } from 'vitest';
import { distinct, scoresFor, tasteFor } from './accuracy.ts';
import { cardsOf, orderDeck } from './deck.ts';
import { memoryQuota } from './fixtures.ts';
import { candidateFromGoogle, googleClient, GoogleBudget, type GooglePlace } from './google.ts';
import { usefulHints } from './hints.ts';
import { mockProvider } from './llm.ts';
import { parseRules } from './parse.ts';
import { buildPlan, parseRequest, type PlannerDeps } from './pipeline.ts';
import { EMPTY_SOCIAL } from './reasons.ts';
import type { Candidate, Slot } from './types.ts';
import { qualifiersMissing } from './what.ts';

const NOW = new Date('2026-12-24T06:00:00+08:00');
const all = (h: number, c: number) => ({
  periods: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    open: { day, hour: h, minute: 0 },
    close: { day, hour: c, minute: 0 },
  })),
});
const p = (
  id: string,
  name: string,
  address: string,
  lat: number,
  lng: number,
  types: string[],
  rating: number | undefined,
  n: number | undefined,
  extra: Partial<GooglePlace> = {},
): GooglePlace => ({
  id: `TESTplace${id}`,
  displayName: { text: name },
  formattedAddress: address,
  location: { latitude: lat, longitude: lng },
  types,
  primaryType: types[0]!,
  ...(rating ? { rating, userRatingCount: n! } : {}),
  regularOpeningHours: all(10, 22),
  ...extra,
});
/** What a search for each word brings back, right answers and Google's near misses together. */
const CITY: Array<[RegExp, GooglePlace[]]> = [
  [
    /\bvr\b|virtual reality/,
    [
      p('vr1', 'TEST Zero Gravity VR', '3 Temasek Blvd, Singapore 038983', 1.2951, 103.8585, ['amusement_center'], 4.8, 900),
      p('vr2', 'TEST Virtual Reality Lab', '1 Harbourfront Walk, Singapore 098585', 1.264, 103.822, ['amusement_center'], 5, 3),
      p('vr3', 'TEST Laser Quest', '1 Orchard Rd, Singapore 238823', 1.3, 103.84, ['amusement_center'], 4.9, 5000),
      p('vr4', 'TEST VR Closed', '2 Orchard Rd, Singapore 238824', 1.3, 103.84, ['amusement_center'], 4.9, 800, { businessStatus: 'CLOSED_PERMANENTLY' }),
      p('vr5', 'TEST VR Johor', 'Johor Bahru, Malaysia', 1.46, 103.76, ['amusement_center'], 4.9, 800),
    ],
  ],
  [
    /\bspa\b/,
    [
      p('sp1', 'TEST Lotus Spa', '10 Jurong West St 1, Singapore 640001', 1.34, 103.71, ['spa'], 4.6, 700),
      p('sp2', 'TEST Bali House Spa', '20 Jurong West St 2, Singapore 640002', 1.342, 103.712, ['spa'], 4.5, 600),
    ],
  ],
  [
    /astons/,
    [
      p('as1', 'TEST Astons Specialities', '3 Temasek Blvd, Singapore 038983', 1.2952, 103.8586, ['steak_house', 'restaurant'], 4.2, 1500),
      p('as2', 'TEST Steak Hut', '4 Temasek Blvd, Singapore 038984', 1.2952, 103.8586, ['steak_house', 'restaurant'], 4.9, 9000),
    ],
  ],
  [
    /ramen/,
    [
      p('ra1', 'TEST Ramen House', '5 Temasek Blvd, Singapore 038985', 1.2951, 103.8585, ['ramen_restaurant', 'restaurant'], 4.9, 12000),
      p('ra2', 'TEST Halal Ramen Ya', '8 Temasek Blvd, Singapore 038988', 1.296, 103.8592, ['ramen_restaurant', 'restaurant'], 4.1, 90),
      p('ra3', 'TEST Tonkotsu King', '6 Temasek Blvd, Singapore 038986', 1.2952, 103.8586, ['ramen_restaurant', 'restaurant'], 4.8, 5000),
    ],
  ],
  [
    /cocktail/,
    [p('bar', 'TEST Night Cocktail Bar', '9 Ann Siang Rd, Singapore 069690', 1.281, 103.846, ['bar'], 4.8, 900)],
  ],
]; // prettier-ignore

function google(quota = memoryQuota()) {
  const calls: Array<{ text: string; body: Record<string, unknown> }> = [];
  const client = googleClient({
    apiKey: 'test',
    quota,
    budget: new GoogleBudget(),
    now: NOW,
    fetchFn: async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const text = String(body.textQuery ?? '').toLowerCase();
      calls.push({ text, body });
      const r = body.locationRestriction?.rectangle;
      const places = CITY.filter(([re]) => re.test(text))
        .flatMap(([, x]) => x)
        .filter(
          (x) =>
            !r ||
            (x.location!.latitude >= r.low.latitude &&
              x.location!.latitude <= r.high.latitude &&
              x.location!.longitude >= r.low.longitude &&
              x.location!.longitude <= r.high.longitude),
        );
      return new Response(JSON.stringify({ places }), { status: 200 });
    },
  });
  return { client, calls };
}
/** Our own list answers everything with a hawker centre and a park, as the old planner did. */
const wrong = (name: string, category: Candidate['category']): Candidate => ({
  id: `catalogue:${name}`,
  provider: 'catalogue',
  providerId: name,
  name,
  category,
  lat: 1.341,
  lng: 103.711,
  address: null,
  cuisine: ['western'],
  tags: [category, 'spa', 'amusement_center'],
  cuisineProv: null,
  mallId: null,
  containmentProv: null,
  cost: null,
  hours: null,
  rating: null,
  photoUrl: null,
  prov: { source: 'catalogue', sourceUrl: null, fetchedAt: null, status: 'verified' },
  attribution: null,
});
const deps = (g: ReturnType<typeof google>, more: Partial<PlannerDeps> = {}): PlannerDeps => {
  let n = 0;
  return {
    now: NOW,
    geocode: async () => [],
    google: g.client,
    catalogue: async () => [
      wrong('Boon Lay Hawker', 'food_court'),
      wrong('Fitness Corner', 'park'),
    ],
    osm: null,
    router: null,
    showtimes: null,
    llm: null,
    newId: () => `id${++n}`,
    ...more,
  };
};
const plan = async (text: string, g = google(), more: Partial<PlannerDeps> = {}) => {
  const d = deps(g, more);
  const { req } = await parseRequest(text, d);
  return { ...(await buildPlan(req, d)), g };
};
const names = (r: { plan: { stops: Array<{ candidate: Candidate }> } }) =>
  r.plan.stops.map((s) => s.candidate.name);

describe('the request that failed on 24 December 2026', () => {
  const WORDINGS = [
    'VR arenas, traditional Balinese spa and an astons dinner on Thursday 3pm for 5 people',
    'i want to do VR, then a balinese spa, and dinner at astons specifically',
    'vr arena then balinese spa then astons for dinner',
    'find a vr arena, a balinese spa and have dinner at Astons',
    'VR arena, then a Balinese spa, then dinner at Astons. From Toh Guan',
  ];
  it.each(WORDINGS)('%s', async (text) => {
    const r = await plan(text);
    const got = names(r).join(' | ');
    expect(got).toMatch(/VR|Virtual Reality/);
    expect(got).toMatch(/Bali House Spa/);
    expect(got).toMatch(/Astons/);
    expect(r.plan.stops).toHaveLength(3);
    expect(r.plan.unfilled).toEqual([]);
    expect(r.plan.notes.join()).not.toMatch(/Couldn't place/);
    expect(got).not.toMatch(/Hawker|Fitness|Laser|Steak Hut|Closed|Johor/);
  });
  it('never fills from our own list while Google answers', async () => {
    const r = await plan('axe throwing then a balinese spa');
    expect(names(r)).toEqual(['TEST Bali House Spa']);
    expect(r.plan.unfilled).toHaveLength(1);
    expect(r.plan.unfilled[0]!.relaxOptions).toEqual([]);
  });
  it('offers the right thing elsewhere when the place asked for has none', async () => {
    const r = await plan('vr arena in Jurong West');
    expect(r.plan.stops).toHaveLength(0);
    expect(r.plan.unfilled[0]!.relaxOptions[0]!.name).toMatch(/VR|Virtual/);
  });
  it('gives several scored choices, best first, with ratings read in one call per stop', async () => {
    const r = await plan('a spa');
    const s = r.plan.stops[0]!;
    expect(s.alternatives.length).toBeGreaterThanOrEqual(1);
    // Google's answers lead; places only our open data knows come after them, with no stars.
    expect(s.candidate.provider).toBe('google_places');
    for (const c of [s.candidate, ...s.alternatives]) {
      if (c.provider !== 'google_places') continue;
      expect(c.scores!.accuracy).toBeGreaterThanOrEqual(75);
      // Google's stars are shown, and never become our score.
      expect(c.scores!.desirability).toBeNull();
      expect(c.rating).toBeGreaterThan(0);
      expect(c.reviews).toBeGreaterThan(0);
      expect(c.hours).toMatchObject({ open: '10:00', close: '22:00' });
    }
    expect(r.g.calls.length).toBeLessThanOrEqual(2);
  });
  it('shows bars only to people known to be adults', async () => {
    expect(names(await plan('cocktail bar'))).toEqual([]);
    expect(names(await plan('cocktail bar', google(), { adult: async () => true }))).toEqual([
      'TEST Night Cocktail Bar',
    ]);
  });
  it('falls back to our own data, and says so, only when Google cannot be asked', async () => {
    const g = google(
      memoryQuota({
        'google_places|text_search_pro|2026-12': 4000,
        'google_places|text_search_enterprise|2026-12': 800,
      }),
    );
    const r = await plan('a spa', g);
    expect(g.calls).toHaveLength(0);
    expect(r.plan.coverage).toBe('limited');
    expect(r.plan.notes.join(' ')).toMatch(/used up/);
  });
  it('without Google, "dinner at Astons" is Astons or nothing, never its neighbours', async () => {
    const spent = () =>
      google(
        memoryQuota({
          'google_places|text_search_pro|2026-12': 4000,
          'google_places|text_search_enterprise|2026-12': 800,
        }),
      );
    // The address search knows one outlet, in a building full of other restaurants.
    const at = { lat: 1.3018, lng: 103.8396, address: '176 Orchard Rd, Singapore 238843' };
    const geocode = async (q: string) =>
      /astons/i.test(q) ? [{ ...at, name: 'ASTONS (THE CENTREPOINT)', postalCode: '238843' }] : [];
    const venue = (name: string): Candidate => ({
      ...wrong(name, 'restaurant'),
      ...at,
      tags: ['restaurant'],
    });
    const open = (list: Candidate[]) => async () => list;
    const none = await plan('dinner at astons', spent(), {
      geocode,
      open: open([venue('TEST Korean Buffet')]),
    });
    expect(names(none)).toEqual([]);
    expect(none.plan.unfilled).toHaveLength(1);
    const some = await plan('dinner at astons', spent(), {
      geocode,
      open: open([venue('TEST Korean Buffet'), venue('Astons Specialities')]),
    });
    expect(names(some)).toEqual(['Astons Specialities']);
    expect(some.plan.stops[0]!.alternatives).toEqual([]);
  });
  it('says what it could not confirm about a place from open data', async () => {
    const r = await plan(
      'a traditional balinese spa',
      google(
        memoryQuota({
          'google_places|text_search_pro|2026-12': 4000,
          'google_places|text_search_enterprise|2026-12': 800,
        }),
      ),
      { open: async () => [{ ...wrong('TEST Plain Spa', 'activity'), tags: ['spa'] }] },
    );
    expect(r.plan.stops[0]!.candidate.scores!.note).toBe('Not confirmed as balinese');
  });
  it('keeps searching without ratings when only the rated searches are used up', async () => {
    const g = google(memoryQuota({ 'google_places|text_search_enterprise|2026-12': 800 }));
    expect(names(await plan('a spa', g))).toHaveLength(1);
  });
});

describe('hints', () => {
  it('keeps names and synonyms, drops words that fit anything', () => {
    expect(usefulHints(['Virtual Reality', 'VR', 'games', 'fun place', 'Zero Latency'])).toEqual([
      'virtual reality',
      'vr',
      'zero latency',
    ]);
  });
  it('lets a venue count by another name for the same thing', async () => {
    const llm = mockProvider([
      { when: 'headset', text: '{"items":[{"n":1,"search":"vr arena","also":["virtual reality","vr"]}]}' },
    ]); // prettier-ignore
    const r = await plan('headset gaming', google(), { llm });
    expect(names(r)[0]).toMatch(/VR|Virtual Reality/);
  });
});

describe('scores', () => {
  const c = (over: Partial<GooglePlace> = {}) =>
    candidateFromGoogle({ ...CITY[1]![1][0]!, ...over }, NOW.toISOString(), 'google_places', 4)!;
  const slot: Slot = {
    id: 's1',
    order: 0,
    kind: 'activity',
    title: 'Balinese Spa',
    query: 'balinese spa',
    containerHardness: 'soft',
    userRequested: true,
  };
  const req = parseRules('a spa', NOW);
  const ctx = { people: [], near: null, inside: false, placeAsked: false, social: EMPTY_SOCIAL };

  it('leaves out what nobody told us instead of guessing', () => {
    const s = scoresFor(c(), slot, req, ctx);
    expect(s.accuracyParts.access).toBeNull();
    expect(s.accuracyParts.geography).toBeNull();
    expect(s.basis).toEqual([]);
    expect(s.desirability).toBeNull();
  });
  it('says when the exact kind is not confirmed', () => {
    expect(qualifiersMissing(c(), slot)).toEqual(['balinese']);
    expect(scoresFor(c(), slot, req, ctx).note).toBe('Not confirmed as balinese');
    expect(qualifiersMissing(c({ displayName: { text: 'Bali House Spa' } }), slot)).toEqual([]);
  });
  it('never reads Google’s stars or review counts', () => {
    const score = (rating: number, userRatingCount: number) =>
      scoresFor(c({ rating, userRatingCount }), slot, req, ctx);
    expect(score(5, 9000)).toEqual(score(1.2, 3));
    expect(scoresFor({ ...c(), rating: null, reviews: null }, slot, req, ctx)).toEqual(score(5, 1));
  });
  it('uses the match alone while nobody on Hangoutz has rated a place', () => {
    const s = scoresFor(c(), slot, req, ctx);
    expect(Math.abs(s.final - s.accuracy)).toBeLessThanOrEqual(0.5);
    const liked = new Map([[c().id, { hangoutz: { average: 4.8, count: 40 }, community: 60 }]]);
    const rated = scoresFor(c(), slot, req, { ...ctx, social: { ...EMPTY_SOCIAL, liked } });
    expect(rated.desirability).toBeGreaterThan(80);
  });
  it('lets hearts move a place by at most 15 points, and in a group only for people going', () => {
    const heart = (friendId: string, inGroup: boolean) => ({
      friendId,
      friendName: 'A',
      candidateId: c().id,
      tags: [],
      inGroup,
      placeName: 'x',
    });
    const all = tasteFor(c(), slot, {
      ...EMPTY_SOCIAL,
      hearts: [heart('a', false), heart('b', true)],
      ownHearts: [{ candidateId: c().id, tags: [], placeName: 'x' }],
      ownInterests: [],
    });
    expect(all.bonus).toBe(15);
    expect(all.basis).toEqual(['you', 'friends']);
    const group = (going: number) =>
      tasteFor(c(), slot, {
        ...EMPTY_SOCIAL,
        hearts: [heart('a', false), heart('b', true)],
        going,
      }).bonus;
    expect(group(1)).toBe(5);
    // One of two going likes it, and nobody knows about the other: halfway.
    expect(group(2)).toBe(2.5);
  });
  it('limits the area with Google’s own search and never tests its coordinates', async () => {
    const r = await plan('a spa in Jurong West');
    const search = r.g.calls[0]!.body as { locationRestriction?: unknown };
    expect(search.locationRestriction).toBeTruthy();
    const s = r.plan.stops[0]!.candidate;
    expect(s.whereProof).toBe('found by Google Maps around Jurong West');
    // The same venue claimed to be anywhere else still rests on the search alone.
    const { resolveContainer } = await import('./resolve.ts');
    const rc = await resolveContainer({ kind: 'area', name: 'Jurong West' }, async () => [], '');
    const { searchedIn: _, ...unsearched } = s;
    expect(rc.proves(unsearched)).toBeNull();
    expect(rc.proves({ ...s, lat: 1.45, lng: 103.82 })).toBeTruthy();
    expect(rc.proves({ lat: s.lat, lng: s.lng, address: null })).toBe('inside Jurong West');
  });
  it('puts everyone’s journey into the score, not only the average', () => {
    const at = (people: Array<{ lat: number; lng: number; people: number }>) =>
      scoresFor(c(), slot, req, { ...ctx, people }).accuracyParts.access!;
    const near = { lat: 1.34, lng: 103.71, people: 1 };
    const far = { lat: 1.37, lng: 103.95, people: 1 };
    expect(at([near])).toBeGreaterThan(at([near, far]));
  });
  it('offers five different places, not five outlets of one', () => {
    const x = (name: string) => ({ candidate: { ...c(), name } });
    expect(distinct([x('Koi @ Jem'), x('Koi (Westgate)'), x('Gong Cha')])).toHaveLength(2);
  });
});

it('asks for later stops and every route together, not one after the other (ADR-075)', async () => {
  const g = google();
  let now = 0;
  let most = 0;
  const wait = async () => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 15));
    now--;
  };
  const slow = {
    ...g.client,
    blocked: null,
    textSearch: async (...a: Parameters<typeof g.client.textSearch>) => {
      await wait();
      return g.client.textSearch(...a);
    },
  };
  let routes = 0;
  let together = 0;
  const router: PlannerDeps['router'] = async (from, to, mode) => {
    together = Math.max(together, ++routes);
    await new Promise((r) => setTimeout(r, 15));
    routes--;
    return { fromId: '', toId: '', mode, minutes: 9, km: 1, note: 'route', prov: { source: 'onemap', sourceUrl: null, fetchedAt: '', status: 'verified' } };
  }; // prettier-ignore
  const d = { ...deps(g), google: slow, router };
  const { req } = await parseRequest('vr arena, then a spa, then pottery', d);
  const r = await buildPlan(req, d);
  expect(r.plan.stops).toHaveLength(2);
  // Two stops and no start or home: one route here, so only that it was asked for.
  expect(together).toBeGreaterThanOrEqual(1);
  expect(most).toBeGreaterThanOrEqual(2);
});

it('never loses the first activity because Google answered with something else (ADR-082)', async () => {
  const g = google();
  const beside = {
    ...g.client,
    blocked: null,
    // Google answers every search, with a place nobody runs in.
    textSearch: () =>
      Promise.resolve([
        p('sh', 'TEST Shoe Shop', '1 Jurong West St 1, Singapore 640001', 1.34, 103.71, ['shoe_store'], 4.6, 700),
      ]),
  }; // prettier-ignore
  const park = { ...wrong('Jurong Lake Gardens', 'park'), lat: 1.3387, lng: 103.7256 };
  const d: PlannerDeps = { ...deps(g), google: beside, catalogue: () => Promise.resolve([park]) };
  const { req } = await parseRequest('run', d);
  const r = await buildPlan(req, d);
  expect(r.plan.unfilled).toEqual([]);
  expect(r.plan.stops[0]!.candidate.name).toBe('Jurong Lake Gardens');
});

it('halal ramen: who says so comes first, the rest say nobody knows, pork is never there (ADR-105)', async () => {
  const g = google();
  const r = await buildPlan(parseRules('halal ramen', NOW), deps(g));
  if (r.kind !== 'plan') throw new Error('no plan');
  const shown = r.plan.stops.flatMap((s) => orderDeck(cardsOf(s), { slot: null, from: [], after: null } as never)); // prettier-ignore
  const names = shown.map((c) => c.name);
  expect(names[0]).toBe('TEST Halal Ramen Ya');
  expect(names).not.toContain('TEST Tonkotsu King');
  const other = shown.find((c) => c.name === 'TEST Ramen House');
  expect(other?.similar).toBe('not known to be halal');
});
