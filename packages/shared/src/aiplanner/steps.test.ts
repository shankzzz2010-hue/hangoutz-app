/**
 * A day written as rows (ADR-071). Venues are SYNTHETIC answers in Google's shape, named "TEST".
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { memoryQuota } from './fixtures.ts';
import { googleClient, GoogleBudget, type GooglePlace } from './google.ts';
import { openPlacesFrom, rowsFromFile, type OpenPlacesFile } from './open.ts';
import { generate, type PlannerDeps } from './pipeline.ts';
import { requirementsFromSteps, type DayFrame, type Step } from './steps.ts';
import { distanceKm } from './time.ts';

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

/** Every search has a right answer in the west and another across the island. */
const WEST = [1.34, 103.727] as const;
const EAST = [1.353, 103.944] as const;
const both = (id: string, name: string, types: string[]): GooglePlace[] => [
  p(
    `${id}e`,
    `TEST ${name} East`,
    '1 Tampines St, Singapore 520001',
    EAST[0],
    EAST[1],
    types,
    4.6,
    900,
  ),
  p(
    `${id}w`,
    `TEST ${name} West`,
    '1 Jurong West St, Singapore 640001',
    WEST[0],
    WEST[1],
    types,
    4.5,
    900,
  ),
];
const CITY: Array<[RegExp, GooglePlace[]]> = [
  [
    /jurong lake/,
    [
      p(
        'jlg',
        'Jurong Lake Gardens',
        '104 Yuan Ching Rd, Singapore 618665',
        1.3385,
        103.7265,
        ['park'],
        4.7,
        9000,
        { regularOpeningHours: undefined },
      ),
    ],
  ],
  [/mcdonald/, both('mc', "McDonald's", ['fast_food_restaurant', 'restaurant'])],
  [
    /cinema|movie/,
    [
      p(
        'cozy',
        'CozyPlace @ TEST',
        '1 Jurong West St, Singapore 640001',
        1.339,
        103.727,
        ['movie_theater'],
        4.9,
        2000,
      ),
      ...both('ci', 'Cinema', ['movie_theater']),
    ],
  ],
  [/korean/, both('kr', 'Korean Kitchen', ['korean_restaurant', 'restaurant'])],
];

/** `famous`: an open search answers with outlets across the island only, as Google really did. */
function google(quota = memoryQuota(), famous = false) {
  const calls: Array<{ text: string; body: Record<string, unknown> }> = [];
  const masks: string[] = [];
  const client = googleClient({
    apiKey: 'test',
    quota,
    budget: new GoogleBudget(),
    now: NOW,
    fetchFn: async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const text = String(body.textQuery ?? '').toLowerCase();
      calls.push({ text, body });
      masks.push((init?.headers as Record<string, string>)['X-Goog-FieldMask'] ?? '');
      const r = body.locationRestriction?.rectangle;
      const places = CITY.filter(([re]) => re.test(text))
        .flatMap(([, x]) => x)
        .filter(
          (x) =>
            (!r && (!famous || !/ West$/.test(x.displayName!.text!))) ||
            (!!r &&
              x.location!.latitude >= r.low.latitude &&
              x.location!.latitude <= r.high.latitude &&
              x.location!.longitude >= r.low.longitude &&
              x.location!.longitude <= r.high.longitude),
        );
      return new Response(JSON.stringify({ places }), { status: 200 });
    },
  });
  return { client, calls, masks };
}

const deps = (): PlannerDeps => {
  let n = 0;
  return {
    now: NOW,
    geocode: async (q) =>
      /jurong lake/i.test(q)
        ? [
            {
              name: 'JURONG LAKE GARDENS',
              address: '104 Yuan Ching Rd',
              lat: 1.3385,
              lng: 103.7265,
              postalCode: '618665',
            },
          ]
        : [],
    google: google().client,
    catalogue: null,
    osm: null,
    router: null,
    showtimes: null,
    llm: null,
    newId: () => `id${++n}`,
  };
};
const day = (steps: Step[], frame: DayFrame = {}) =>
  requirementsFromSteps(steps, NOW, frame).slots.map(
    (s) => `${s.kind}:${s.mealType ?? s.venue ?? s.title ?? ''}`,
  );

describe('a day as rows', () => {
  const FOUNDER: Step[] = [
    { what: 'run', where: 'Jurong Lake Gardens' },
    { what: 'mcdonalds' },
    { what: 'watch a movie' },
    { what: 'Korean food' },
  ];
  it('keeps the order they were typed in: activity 1 is always first', () => {
    expect(day(FOUNDER)).toEqual([
      'activity:Jurong Lake Gardens',
      'meal:lunch',
      'movie:',
      'meal:dinner',
    ]);
    expect(day([FOUNDER[2]!, FOUNDER[1]!, FOUNDER[0]!, FOUNDER[3]!])).toEqual([
      'movie:',
      'meal:lunch',
      'activity:Jurong Lake Gardens',
      'meal:dinner',
    ]);
    // A film before a run used to come out the other way round.
    expect(day([{ what: 'karaoke' }, { what: 'a run' }])[0]).toBe('activity:Karaoke');
    expect(day([{ what: 'mcdonalds' }, { what: 'a run' }])[0]).toBe('meal:lunch');
    expect(requirementsFromSteps(FOUNDER, NOW).ordered).toBe(true);
  });
  it('lets times they named themselves settle it', () => {
    expect(day([{ what: 'run' }, { what: 'sushi dinner' }, { what: 'thai lunch' }])).toEqual([
      'activity:Run in a park',
      'meal:lunch',
      'meal:dinner',
    ]);
  });
  it('carries a note to the stop it belongs to', () => {
    const [run, eat] = requirementsFromSteps(
      [{ what: 'run', note: 'outdoors, want showers, quiet' }, { what: 'Korean food' }],
      NOW,
    ).slots;
    expect(run).toMatchObject({ needs: ['outdoor', 'shower'], extra: ['quiet'] });
    expect(eat!.needs).toBeUndefined();
  });
  it('keeps halal, said in the row or in its note', () => {
    for (const step of [
      { what: 'halal Korean food' },
      { what: 'Korean food', note: 'halal pls' },
    ]) {
      const r = requirementsFromSteps([{ what: 'run' }, step], NOW);
      expect(r.dietary).toEqual(['halal']);
      expect(r.slots[1]!.extra).toBeUndefined();
    }
    expect(requirementsFromSteps([{ what: 'run' }], NOW).dietary).toBeUndefined();
  });
  it('reads a place typed straight after the verb, and keeps unknown things', () => {
    expect(day([{ what: 'run jurong lake gardens' }])).toEqual(['activity:Jurong Lake Gardens']);
    expect(day([{ what: 'zorbing' }, { what: 'dessert' }])).toEqual([
      'activity:Zorbing',
      'meal:dessert',
    ]);
  });
  it('fits meals to the hours they have', () => {
    expect(day([{ what: 'Korean food' }], { startTime: '10:00', endTime: '15:00' })).toEqual([
      'meal:lunch',
    ]);
    expect(day([{ what: 'Korean food' }], { startTime: '16:00' })).toEqual(['meal:dinner']);
    expect(day([{ what: 'karaoke' }, { what: 'sushi dinner' }])[1]).toBe('meal:dinner');
  });
  it.each([false, true])(
    'builds the founder’s day in one part of the island, whatever is rated higher elsewhere (far answers only: %s)',
    async (famous) => {
      const r = await generate(
        '',
        { ...deps(), google: google(memoryQuota(), famous).client },
        {
          steps: FOUNDER,
          frame: { budget: 60 },
          date: '2026-12-26',
          start: null,
        },
      );
      if (r.kind !== 'plan') throw new Error('expected a plan');
      expect(r.plan.stops.map((s) => s.candidate.name)).toEqual([
        'Jurong Lake Gardens',
        "TEST McDonald's West",
        'TEST Cinema West',
        'TEST Korean Kitchen West',
      ]);
      expect(r.plan.unfilled).toEqual([]);
      expect(r.requirements.budgetPerPerson).toEqual({ max: 60, hard: true });
    },
  );
  it('keeps the founder’s day close together on the real open data, also with friends far away', async () => {
    const file = JSON.parse(
      readFileSync(new URL('../../../../public/open-places.json', import.meta.url), 'utf8'),
    ) as OpenPlacesFile;
    const open = openPlacesFrom(rowsFromFile(file), NOW.toISOString());
    for (const others of [[], ['Tampines MRT', 'Woodlands MRT']]) {
      const r = await generate(
        '',
        { ...deps(), google: null, open },
        { steps: FOUNDER, others, date: '2026-12-26' },
      );
      if (r.kind !== 'plan') throw new Error('expected a plan');
      const at = r.plan.stops.map((s) => s.candidate);
      expect(at).toHaveLength(4);
      for (const [i, c] of at.slice(1).entries()) expect(distanceKm(at[i]!, c)).toBeLessThan(4);
    }
  });
  it('keeps a chain near where they said, and any park for a plain run', async () => {
    const r = await generate('', deps(), {
      steps: [{ what: 'mcdonalds', where: 'Tampines' }],
      date: '2026-12-26',
    });
    expect(r.kind === 'plan' && r.plan.stops.map((s) => s.candidate.name)).toEqual([
      "TEST McDonald's East",
    ]);
    expect(day([{ what: 'run' }, { what: 'a walk in a park' }])).toEqual([
      'activity:Run in a park',
      'activity:Walk in a park',
    ]);
  });
  it('meets the others in the middle', async () => {
    const r = await generate('', deps(), {
      steps: [{ what: 'mcdonalds' }],
      others: ['Tampines MRT', 'Simei MRT'],
      date: '2026-12-26',
    });
    expect(r.kind === 'plan' && r.plan.stops[0]?.candidate.name).toBe("TEST McDonald's East");
    expect(JSON.stringify(r)).not.toMatch(/Simei/);
  });
  it('searches with the note, asks Google what is there only then, and says what is known', async () => {
    const plain = google();
    await generate('', { ...deps(), google: plain.client }, { steps: [{ what: 'Korean food' }], date: '2026-12-26' }); // prettier-ignore
    expect(plain.masks.join()).not.toMatch(/allowsDogs/);
    const g = google();
    const r = await generate(
      '',
      { ...deps(), google: g.client },
      { steps: [{ what: 'Korean food', note: 'dog friendly, quiet' }], date: '2026-12-26' },
    );
    expect(g.calls[0]!.text).toMatch(/^dog friendly korean restaurant quiet/);
    expect(g.masks[0]).toMatch(/places\.allowsDogs/);
    if (r.kind !== 'plan') throw new Error('expected a plan');
    expect(r.plan.stops[0]!.candidate.met).toMatchObject([{ key: 'dogs', state: 'unknown' }]);
  });
  it('still answers when that search has used its free amount', async () => {
    const g = google(memoryQuota({ 'google_places|text_search_atmosphere|2026-12': 800 }));
    const r = await generate(
      '',
      { ...deps(), google: g.client },
      { steps: [{ what: 'Korean food', note: 'dog friendly' }], date: '2026-12-26' },
    );
    expect(g.masks.join()).not.toMatch(/allowsDogs/);
    expect(r.kind === 'plan' && r.plan.stops).toHaveLength(1);
  });
  it('says when it runs past the time they wanted', async () => {
    const r = await generate('', deps(), {
      steps: FOUNDER,
      frame: { endTime: '16:00' },
      date: '2026-12-26',
    });
    expect(r.kind === 'plan' && r.plan.notes.join(' ')).toMatch(/past the 4 pm you wanted/i);
  });
});
