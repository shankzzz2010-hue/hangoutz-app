import { officialForecast } from './forecast.ts';
import { tasteFrom } from './rank.ts';
import { describe, expect, it } from 'vitest';
import {
  candidateFromGoogle,
  GoogleBudget,
  googleClient,
  guardLimit,
  hoursOn,
  RATED_SEARCH_FIELDS,
} from './google.ts';
import {
  fixtureGoogle,
  googleFixtureFetch,
  GOOGLE_PLACES_FIXTURE,
  memoryQuota,
} from './fixtures.ts';
import { addressInMall, matchMall, resolveContainer } from './resolve.ts';
import { cuisineMatches, retrieveForSlot } from './retrieve.ts';
import {
  bookingUrl,
  candidateFromCatalogue,
  candidatesFromOverpass,
  catalogueFilterFor,
  overpassQuery,
  overpassSearch,
  showtimesFor,
  tenantCandidates,
} from './sources.ts';
import { MALLS } from './mallData.ts';
import { rank } from './rank.ts';
import { buildReasons, type SocialContext } from './reasons.ts';
import { straightLine, onemapRouter } from './travel.ts';
import { mealWindow, schedule } from './schedule.ts';
import { validatePlan } from './validate.ts';
import {
  generateStructured,
  LlmError,
  mockProvider,
  openaiProvider,
  providerFromEnv,
  workersAiProvider,
  runToolLoop,
} from './llm.ts';
import { requirementsSchema, type Candidate, type Requirements, type Slot } from './types.ts';
import { z } from 'zod';
import { PLACE_KIND_BY_KEY } from '../placeKinds.ts';

const NOW = new Date('2026-12-18T02:00:00Z');
const AT = NOW.toISOString();
const jem = MALLS.find((m) => m.id === 'jem')!;
const westgate = MALLS.find((m) => m.id === 'westgate')!;
const g = (id: string) =>
  candidateFromGoogle(
    GOOGLE_PLACES_FIXTURE.find((p) => p.id === id)!,
    AT,
  )!;
const req = (over: Partial<Requirements> = {}): Requirements =>
  requirementsSchema.parse({
    transport: 'public',
    slots: [],
    softPrefs: [],
    missing: [],
    openEnded: false,
    rainy: false,
    ...over,
  });
const slot = (over: Partial<Slot>): Slot => ({
  id: 's1',
  order: 0,
  kind: 'meal',
  containerHardness: 'hard',
  userRequested: true,
  ...over,
});

describe('mall directory', () => {
  it('has Jem, Westgate and at least 25 more malls, each from OneMap', () => {
    expect(MALLS.length).toBeGreaterThanOrEqual(27);
    expect(jem).toMatchObject({ street: '50 Jurong Gateway Road', postalCode: '608549' });
    expect(westgate).toMatchObject({ street: '3 Gateway Drive', postalCode: '608532' });
    expect(MALLS.every((m) => /^\d{6}$/.test(m.postalCode) && m.lat > 1.2 && m.lat < 1.5)).toBe(
      true,
    );
  });
  it('discovers cinemas as tenants (proven by postal code), never hardcoded', () => {
    expect(jem.tenants.map((t) => t.name)).toContain('Shaw Theatres Jem');
    const t = tenantCandidates(jem, AT).find((c) => c.category === 'cinema')!;
    expect(t.mallId).toBe('jem');
    expect(t.containmentProv?.status).toBe('verified');
    expect(t.prov.status).toBe('estimated'); // category read from the name
  });
});

describe('resolve', () => {
  it('matches malls by name and alias', () => {
    expect(matchMall('JEM')?.id).toBe('jem');
    expect(matchMall('the clementi mall')?.id).toBe('clementi-mall');
    expect(matchMall('PLQ')?.id).toBe('paya-lebar-quarter');
    expect(matchMall('Toh Guan')).toBeNull();
  });
  it('accepts an address only when it names the mall street, name or postal code', () => {
    expect(addressInMall('50 Jurong Gateway Rd, #03-10 Jem, Singapore 608549', jem)).toBe(true);
    expect(addressInMall('2 Jurong East Central 1, Singapore 609731', jem)).toBe(false);
  });
  it('resolves a venue set to mall containers and unknown names through the geocoder', async () => {
    const rc = await resolveContainer(
      { kind: 'venue_set', names: ['Jem', 'Nowhere Place'] },
      async () => [],
      AT,
    );
    expect(rc.malls.map((m) => m.id)).toEqual(['jem']);
    expect(rc.unresolved).toEqual(['Nowhere Place']);
  });
});

describe('google', () => {
  it('guards at 80% of each free cap', () => {
    expect(guardLimit('text_search_ids_only')).toBe(8000);
    expect(guardLimit('text_search_pro')).toBe(4000);
    expect(guardLimit('place_details_enterprise')).toBe(800);
  });
  it('allows at most 10 calls per plan and 3 per slot', () => {
    const b = new GoogleBudget();
    expect([1, 2, 3, 4].map(() => b.take('a'))).toEqual([true, true, true, false]);
    for (const s of ['b', 'c', 'd']) expect([b.take(s), b.take(s)]).toEqual([true, true]);
    expect(b.take('e')).toBe(true);
    expect(b.take('f')).toBe(false);
    expect(b.used).toBe(10);
  });
  it('asks for ratings while they are free, a Singapore region and a location restriction', async () => {
    const { client, fetchFn } = fixtureGoogle(NOW);
    await client.textSearch('korean restaurant Jem Singapore', jem, 150, 's1');
    expect(fetchFn.calls[0]!.fieldMask).toBe(RATED_SEARCH_FIELDS);
    expect(fetchFn.calls[0]!.body).toMatchObject({
      regionCode: 'SG',
      locationRestriction: { rectangle: {} },
    });
  });
  it('is off with no key, and records why', async () => {
    const f = googleFixtureFetch();
    const c = googleClient({
      apiKey: null,
      quota: memoryQuota(),
      budget: new GoogleBudget(),
      now: NOW,
      fetchFn: f,
    });
    expect(await c.textSearch('x', jem, 150, 's1')).toBeNull();
    expect(c.blocked).toBe('no_key');
    expect(f.calls).toHaveLength(0);
  });
  it('leaves hours unknown and spends nothing on them when they are switched off', async () => {
    const f = googleFixtureFetch();
    const c = googleClient({ apiKey: 'k', quota: memoryQuota(), budget: new GoogleBudget(), now: NOW, hours: false, fetchFn: f }); // prettier-ignore
    expect(await c.details('FIXTUREjemKorean01', 's1')).toBeNull();
    expect(f.calls).toHaveLength(0);
  });
  it('maps Google types to cuisine without guessing from names, and keeps attribution', () => {
    const k = g('FIXTUREjemKorean01');
    expect(k.cuisine).toEqual(['korean']);
    expect(k.attribution).toBe('Google Maps');
    expect(k.id).toBe('google_places:FIXTUREjemKorean01');
    expect(
      hoursOn(
        {
          id: 'x',
          regularOpeningHours: {
            periods: [
              { open: { day: 6, hour: 11, minute: 0 }, close: { day: 6, hour: 22, minute: 0 } },
            ],
          },
        },
        6,
      ),
    ).toEqual({ open: '11:00', close: '22:00' });
  });
  it('reads always open, and a day with a break, the way Google writes them', () => {
    const at = (periods: unknown) => ({ id: 'x', regularOpeningHours: { periods } }) as never;
    const always = at([{ open: { day: 0, hour: 0, minute: 0 } }]);
    for (const dow of [0, 3, 6])
      expect(hoursOn(always, dow)).toEqual({ open: '00:00', close: '23:59' });
    const period = (day: number, from: number, to: number) => ({
      open: { day, hour: from, minute: 0 },
      close: { day, hour: to, minute: 0 },
    });
    const split = at([period(6, 18, 22), period(6, 11, 14)]);
    expect(hoursOn(split, 6)).toEqual({
      open: '11:00',
      close: '14:00',
      more: [{ open: '18:00', close: '22:00' }],
    });
    expect(hoursOn(split, 1)).toBeNull();
    // Sessions a quarter of an hour apart are one opening.
    const half = (h: number, m: number) => ({ day: 6, hour: h, minute: m });
    const sessions = at([
      { open: half(9, 0), close: half(10, 45) },
      { open: half(11, 0), close: half(12, 45) },
      { open: half(14, 0), close: half(17, 45) },
    ]);
    expect(hoursOn(sessions, 6)).toEqual({
      open: '09:00',
      close: '12:45',
      more: [{ open: '14:00', close: '17:45' }],
    });
  });
});

describe('retrieve', () => {
  it('keeps only venues inside the named malls; the rest are relax options', async () => {
    const { client } = fixtureGoogle(NOW);
    const rc = await resolveContainer(
      { kind: 'venue_set', names: ['Jem', 'Westgate'] },
      async () => [],
      AT,
    );
    const got = await retrieveForSlot(slot({ cuisine: ['korean'] }), rc, jem, {
      google: client,
      catalogue: null,
      osm: null,
      fetchedAt: AT,
    });
    expect(got.inside.map((c) => c.name).sort()).toEqual([
      'FIXTURE Korean BBQ B (test data)',
      'FIXTURE Korean Kitchen A (test data)',
    ]);
    expect(got.inside.every((c) => ['jem', 'westgate'].includes(c.mallId!))).toBe(true);
  });
  it('treats western as a family (american, italian, french) and hawker as a food court', () => {
    expect(cuisineMatches(g('FIXTUREwgItalian05'), ['western'])).toBe(true);
    expect(cuisineMatches(g('FIXTUREjemJapan007'), ['western'])).toBe(false);
    expect(cuisineMatches(g('FIXTUREyuhuaKor003'), ['hawker'])).toBe(true);
  });
  it('offers the nearest proven cinemas when the container has none', async () => {
    const rc = await resolveContainer({ kind: 'venue_set', names: ['IMM'] }, async () => [], AT);
    const got = await retrieveForSlot(
      slot({ kind: 'movie', title: 'X' }),
      rc,
      MALLS.find((m) => m.id === 'imm')!,
      { google: null, catalogue: null, osm: null, fetchedAt: AT },
    );
    expect(got.inside).toEqual([]);
    expect(got.relaxed[0]!.name).toBe('Shaw Theatres Jem');
  });
});

describe('sources', () => {
  it('matches a named activity only to its own kind, and offers nothing for one we do not hold', () => {
    expect(catalogueFilterFor('activity', 'Library')?.values).toEqual(['library']);
    expect(catalogueFilterFor('activity', 'Museum')?.values).toEqual(['museum']);
    expect(catalogueFilterFor('activity', 'Swimming')?.values).toEqual(['pool']);
    // Kinds we do not hold are looked up by name only, and the name must contain every word.
    expect(catalogueFilterFor('activity', 'Karaoke')).toEqual({
      column: 'name',
      values: ['karaoke'],
    });
    expect(catalogueFilterFor('activity', 'Board games')).toEqual({
      column: 'name',
      values: ['board', 'games'],
    });
    expect(catalogueFilterFor('movie')).toBeNull();
    const zoo = catalogueFilterFor('activity', 'Zoo')!;
    expect(zoo.name!.test('Singapore Zoo')).toBe(true);
    expect(zoo.name!.test('Singapore Flyer')).toBe(false);
    const any = catalogueFilterFor('activity')!.values;
    expect(any).not.toContain('casino');
    expect(any).not.toContain('bar');
  });
  it('uses only real place kinds', () => {
    for (const t of [
      'museum',
      'library',
      'study',
      'playground',
      'beach',
      'picnic',
      'hike',
      'garden',
      'park',
      'temple',
      'heritage',
      'swim',
      'climb',
      'bowling',
      'arcade',
      'ice skating',
      'tennis',
      'gym',
      'kayak',
      'golf',
      'escape room',
      'zoo',
      'aquarium',
      'workshop',
      'shopping',
      'cafe',
    ])
      for (const k of catalogueFilterFor('activity', t)!.values)
        expect(PLACE_KIND_BY_KEY.has(k as never), `${t}: ${k}`).toBe(true);
  });
  it('answers words it does not know with the closest thing it does, and says so', async () => {
    const got = await retrieveForSlot(slot({ kind: 'activity', title: 'Abseiling' }), null, jem, {
      google: null,
      osm: null,
      fetchedAt: AT,
      catalogue: async () => [
        candidateFromCatalogue(
          {
            id: 'wall',
            name: 'Boulder Fixture',
            category: 'activities',
            kind: 'climbing',
            description: 'Indoor climbing gym',
            address: null,
            lat: jem.lat,
            lng: jem.lng,
            cost_band: 'under_30',
            photo_path: null,
            photo_representative: null,
          } as never,
          AT,
          (p) => p,
        )!,
      ],
    });
    expect(got.reading?.activity).toBe('climbing');
    expect(got.notes[0]).toMatch(/nothing for “Abseiling”.*Climbing/);
    expect(got.inside.map((c) => c.name)).toEqual(['Boulder Fixture']);
  });

  it('looks wider for an activity when nothing of that kind is near; past a named area it is only offered', async () => {
    const radii: number[] = [];
    const src = {
      google: null,
      osm: null,
      fetchedAt: AT,
      catalogue: async (q: { radiusM: number }) => {
        radii.push(q.radiusM);
        return [];
      },
    };
    await retrieveForSlot(slot({ kind: 'activity', title: 'Library' }), null, jem, src);
    expect(radii).toEqual([3000, 8000, 25_000]);
    radii.length = 0;
    const rc = await resolveContainer({ kind: 'venue_set', names: ['Jem'] }, async () => [], AT);
    const elsewhere = candidateFromCatalogue(
      {
        id: 'lib',
        name: 'Clementi Public Library',
        category: 'other',
        address: null,
        lat: 1.3148,
        lng: 103.7643,
        cost_band: 'free',
        photo_path: null,
        photo_representative: null,
      },
      AT,
      (p) => p,
    )!;
    const got = await retrieveForSlot(slot({ kind: 'activity', title: 'Library' }), rc, jem, {
      ...src,
      catalogue: async (q) => (q.radiusM === 8000 ? [elsewhere] : []),
    });
    expect(got.inside).toEqual([]);
    expect(got.relaxed.map((c) => c.name)).toEqual(['Clementi Public Library']);
  });
  it('builds an Overpass query and reads OSM tags as estimated facts', () => {
    expect(overpassQuery({ lat: 1.3, lng: 103.7, radiusM: 200 })).toContain('"amenity"~');
    // A person's words can never change the query.
    const evil = overpassQuery({
      lat: 1.3,
      lng: 103.7,
      radiusM: 200,
      kind: 'activity',
      text: 'thrift"];(node(1);>;);out;//',
    });
    expect(evil).toContain('thrift.*node.*1.*out');
    expect(evil).not.toContain('node(1)');
    const cs = candidatesFromOverpass(
      {
        elements: [
          {
            type: 'node',
            id: 1,
            lat: 1.3,
            lon: 103.7,
            tags: { name: 'A', amenity: 'restaurant', cuisine: 'korean;bbq' },
          },
          { type: 'node', id: 2, lat: 1.3, lon: 103.7, tags: { amenity: 'cafe' } },
        ],
      },
      AT,
    );
    expect(cs).toHaveLength(1);
    expect(cs[0]).toMatchObject({
      cuisine: ['korean', 'bbq'],
      prov: { source: 'osm', status: 'estimated' },
    });
  });
  it('keeps Overpass answers for a week, never an empty one, and stops at the daily allowance', async () => {
    const store = new Map<string, unknown>();
    const cache = {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: unknown, ttl: number) =>
        void (expect(ttl).toBe(7 * 86400), store.set(k, v)),
    };
    let calls = 0;
    const fetchFn = (async () => (
      calls++,
      new Response(JSON.stringify({ elements: calls === 1 ? [] : [{ type: 'node', id: 1 }] }))
    )) as unknown as typeof fetch;
    const ask = (allow = async () => true) =>
      overpassSearch(
        { lat: 1.3, lng: 103.7, radiusM: 200 },
        { fetchFn, cache, fetchedAt: AT, allow },
      );
    await ask(async () => false);
    expect(calls).toBe(0);
    await ask();
    await ask();
    await ask();
    expect(calls).toBe(2);
  });
  it('never invents a showtime: no source means unverified with a booking link', async () => {
    const cinema = tenantCandidates(jem, AT).find((c) => c.category === 'cinema')!;
    const s = await showtimesFor(cinema, 'Avengers: Doomsday', '2026-12-19', null);
    expect(s).toEqual({
      status: 'unverified',
      times: [],
      sourceUrl: 'https://shaw.sg/showtimes?date=2026-12-19',
      fetchedAt: null,
      runtimeMinutes: null,
    });
    expect(bookingUrl('Golden Village (GV Jurong Point)')).toBe('https://www.gv.com.sg');
  });
});

describe('rank and reasons', () => {
  it('ranks a friend-hearted venue higher, but only among venues that passed the rules', () => {
    const a = g('FIXTUREjemKorean01');
    const b = g('FIXTUREwgKorean002');
    const social: SocialContext = {
      hearts: [
        {
          friendId: 'f1',
          friendName: 'Zara',
          candidateId: b.id,
          tags: ['korean'],
          inGroup: false,
          placeName: b.name,
        },
      ],
      groupInterests: [],
      ownInterests: [],
    };
    const r = rank([a, b], slot({ cuisine: ['korean'] }), req(), {
      people: [],
      near: jem,
      placeAsked: false,
      isInside: () => false,
      social,
    });
    expect(r[0]!.candidate.id).toBe(b.id);
    expect(buildReasons(b, slot({ cuisine: ['korean'] }), req(), social)[0]).toEqual({
      type: 'friend_hearted',
      text: 'Zara hearted this',
      friendIds: ['f1'],
    });
  });
  it('never names a friend who hid their hearts, and reasons match stored hearts exactly', () => {
    const b = g('FIXTUREwgKorean002');
    const social: SocialContext = {
      hearts: [
        {
          friendId: 'f1',
          friendName: null,
          candidateId: b.id,
          tags: ['korean'],
          inGroup: false,
          placeName: b.name,
        },
        {
          friendId: 'f2',
          friendName: 'Ben',
          candidateId: b.id,
          tags: ['korean'],
          inGroup: true,
          placeName: b.name,
        },
      ],
      groupInterests: [],
      ownInterests: [],
    };
    const rs = buildReasons(b, null, req(), social);
    expect(rs[0]!.text).toBe('Ben and 1 more friend hearted this');
    expect(rs[0]!.friendIds).toEqual(['f2']);
    expect(
      buildReasons(g('FIXTUREjemKorean01'), null, req(), {
        ...social,
        hearts: [social.hearts[0]!],
      }),
    ).toEqual([]);
    const similar = buildReasons(g('FIXTUREjemKorean01'), null, req(), {
      ...social,
      hearts: [social.hearts[1]!],
    });
    expect(similar[0]!.type).toBe('friend_hearted_similar');
    expect(
      buildReasons(b, null, req(), { hearts: [], groupInterests: [], ownInterests: ['korean'] })[0]!
        .type,
    ).toBe('own_interest');
  });
});

describe('travel, schedule and validate', () => {
  it('same mall is a 5 minute walk; far legs are labelled straight-line estimates', () => {
    expect(
      straightLine({ ...jem, mallId: 'jem' }, { ...jem, mallId: 'jem' }, 'public', AT),
    ).toMatchObject({ minutes: 5, mode: 'walk' });
    expect(straightLine(jem, westgate, 'public', AT).minutes).toBe(10);
    const far = straightLine(
      jem,
      MALLS.find((m) => m.id === 'vivocity')!,
      'public',
      AT,
    );
    expect(far.mode).toBe('public');
    expect(far.prov.status).toBe('estimated');
    expect(far.note).toMatch(/straight-line estimate/);
  });
  it('uses OneMap routing when a token is available', async () => {
    const fetchFn = (async (url: string) => {
      expect(url).toContain('routeType=pt');
      expect(url).toContain('date=12-19-2026');
      return new Response(JSON.stringify({ plan: { itineraries: [{ duration: 1500 }] } }));
    }) as unknown as typeof fetch;
    const leg = await onemapRouter(async () => 'tok', AT, fetchFn)(
      jem,
      MALLS.find((m) => m.id === 'vivocity')!,
      'public',
      '2026-12-19',
      '10:00',
    );
    expect(leg).toMatchObject({ minutes: 25, prov: { source: 'onemap', status: 'verified' } });
  });
  it('early dinner is 17:00 to 18:30 and meals last 60 to 75 minutes', () => {
    expect(mealWindow('dinner', 'early')).toMatchObject({
      earliest: '17:00',
      latest: '18:30',
      minutes: 75,
    });
    expect(mealWindow('lunch').minutes).toBe(60);
  });
  it('flags two meals within 3 hours and a meal at the wrong time of day', async () => {
    const r = {
      ...req({
        slots: [
          slot({ id: 'a', mealType: 'lunch', containerHardness: 'soft' }),
          slot({
            id: 'b',
            order: 1,
            mealType: 'dinner',
            containerHardness: 'soft',
            time: { target: '14:00' },
          }),
        ],
      }),
      date: '2026-12-19',
    };
    const a = g('FIXTUREjemKorean01');
    const b = g('FIXTUREjemWestrn04');
    const s = await schedule(
      r,
      null,
      [
        { slot: r.slots[0]!, candidate: a, why: '', reasons: [] },
        { slot: r.slots[1]!, candidate: b, why: '', reasons: [] },
      ],
      { router: null, fetchedAt: AT, mallName: () => null, idFor: (_x, i) => `x${i}` },
    );
    expect(s.stops[1]!.start).toBe('17:30'); // the scheduler keeps dinner in its window
    const stops = [s.stops[0]!, { ...s.stops[1]!, start: '14:00', end: '15:15' }];
    const v = validatePlan(
      {
        id: 'p',
        date: r.date,
        dateAssumed: false,
        start: null,
        stops,
        legs: s.legs,
        unfilled: [],
        notes: [],
        coverage: 'full',
      },
      r,
    );
    expect(v.status).toBe('fail');
    expect(v.checks.find((c) => c.id.startsWith('mealgap'))?.ok).toBe(false);
    expect(v.checks.find((c) => c.id === 'mealtime:b')?.ok).toBe(false);
  });
  it('fails a stop nobody asked for and a venue used twice', () => {
    const a = g('FIXTUREjemKorean01');
    const stop = {
      id: 'x',
      slotId: null,
      kind: 'activity' as const,
      suggestion: false,
      candidate: a,
      start: '10:00',
      end: '11:00',
      durationMinutes: 60,
      durationProv: {
        source: 'planner' as const,
        sourceUrl: null,
        fetchedAt: AT,
        status: 'estimated' as const,
      },
      where: '',
      why: '',
      reasons: [],
      voteIds: [],
      alternatives: [],
    };
    const v = validatePlan(
      {
        id: 'p',
        date: '2026-12-19',
        dateAssumed: false,
        start: null,
        stops: [stop, { ...stop, id: 'y' }],
        legs: [],
        unfilled: [],
        notes: [],
        coverage: 'full',
      },
      req(),
    );
    expect(v.status).toBe('fail');
    expect(v.checks.find((c) => c.id === 'no_unrequested_stop')?.ok).toBe(false);
    expect(v.checks.find((c) => c.id === 'no_duplicate_venue')?.ok).toBe(false);
  });
});

describe('llm adapter', () => {
  const schema = z.object({ a: z.number() });
  it('validates, retries once, then errors', async () => {
    const ok = mockProvider([{ when: 'x', text: '{"a":1}' }]);
    expect(
      (await generateStructured(ok, schema, { system: '', user: 'x', maxOutputTokens: 50 })).value,
    ).toEqual({ a: 1 });
    const bad = mockProvider([], 'not json');
    await expect(
      generateStructured(bad, schema, { system: '', user: 'x', maxOutputTokens: 50 }),
    ).rejects.toBeInstanceOf(LlmError);
    expect(bad.calls).toBe(2);
  });
  it('keeps OpenAI and Gemini off, and Workers AI on only when switched on with its secret', async () => {
    await expect(
      openaiProvider().complete({ system: '', user: '', maxOutputTokens: 1 }, {}),
    ).rejects.toThrow(/switched off/);
    expect(providerFromEnv(() => undefined)).toBeNull();
    const env = (o: Record<string, string>) => providerFromEnv((k) => o[k]);
    expect(env({ PLANNER_LLM_PROVIDER: 'gemini', PLANNER_LLM_KEY: 'k' })).toBeNull();
    expect(env({ PLANNER_LLM_PROVIDER: 'workers_ai' })).toBeNull();
    const on = { PLANNER_AI_URL: 'https://x.test/api', PLANNER_AI_SECRET: 's' };
    expect(env(on)).toBeNull();
    expect(env({ ...on, PLANNER_LLM_PROVIDER: 'workers_ai' })?.name).toBe('workers_ai');
  });
  it('takes the day\u2019s free neurons before calling, and does not call without them', async () => {
    let calls = 0;
    const fetchFn = async () => {
      calls++;
      return new Response(JSON.stringify({ text: '{}', tokensIn: 5, tokensOut: 2 }));
    };
    const make = (ok: boolean) =>
      workersAiProvider(
        { url: 'https://x.test', secret: 's', allow: async (n) => n > 0 && ok },
        fetchFn,
      );
    const prompt = { system: 'a', user: 'b', maxOutputTokens: 100 };
    await expect(make(false).complete(prompt, {})).rejects.toThrow(/allowance/);
    expect(calls).toBe(0);
    expect((await make(true).complete(prompt, {})).tokensIn).toBe(5);
  });
  it('runs a tool loop until the model returns its choices', async () => {
    let step = 0;
    const p = {
      name: 'mock' as const,
      model: 'm',
      async complete() {
        step++;
        const text =
          step === 1
            ? JSON.stringify({
                action: 'tool',
                tool: 'search_places',
                args: { query: 'korean jem' },
              })
            : JSON.stringify({
                action: 'final',
                choices: [{ slotId: 's1', candidateId: 'google_places:A', why: 'Korean, in Jem' }],
              });
        return { text, tokensIn: 10, tokensOut: 5 };
      },
    };
    const seen: string[] = [];
    const r = await runToolLoop(p, 'sys', 'task', async (t) => (seen.push(t.tool), { places: [] }));
    expect(seen).toEqual(['search_places']);
    expect(r.choices[0]!.candidateId).toBe('google_places:A');
    expect(r.tokensIn).toBe(20);
  });
});

export type { Candidate };

describe('forecast', () => {
  const reply = (body: unknown) => async () => new Response(JSON.stringify(body));
  it('reads the day asked about, and says nothing past the official outlook', async () => {
    const body = {
      data: {
        records: [
          {
            forecasts: [
              {
                timestamp: '2026-12-19T00:00:00+08:00',
                forecast: { text: 'Thundery Showers', summary: 'Afternoon thundery showers' },
              },
            ],
          },
        ],
      },
    };
    const now = new Date('2026-12-18T02:00:00Z');
    expect(await officialForecast('2026-12-19', now, reply(body))).toMatchObject({
      text: 'Afternoon thundery showers',
      wet: true,
    });
    expect(await officialForecast('2026-12-30', now, reply(body))).toBeNull();
    expect(await officialForecast('2026-12-20', now, reply(body))).toBeNull();
  });
});

describe('learning from kept and swapped stops', () => {
  it('waits for three, then leans, and never past the request', () => {
    const rows = (a: string, n: number) =>
      Array.from({ length: n }, () => ({ action: a, tags: ['korean'] }));
    expect(tasteFrom(rows('swapped', 2)).size).toBe(0);
    expect(tasteFrom(rows('swapped', 3)).get('korean')).toBe(-1);
    expect(tasteFrom(rows('kept', 4)).get('korean')).toBe(1);
  });
});
