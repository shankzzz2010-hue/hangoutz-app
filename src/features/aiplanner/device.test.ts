import { deviceDeps, generateOnDevice, editOnDevice, DEMO_NOTE } from './device';

const TEST_ONE =
  'design me a day out from Toh Guan to a Korean place in Jem/Westgate and find avengers doomsday showing after 1 and then early dinner at Jem/Westgate with western';
const NOW = new Date('2026-12-18T02:00:00Z');

const noSearch = () => Promise.reject(new Error('this edit must not search'));

describe('AI planner on the device', () => {
  it('asks "Which date?" first, then builds test one in demo mode with labelled test data', async () => {
    const deps = deviceDeps({ places: [], search: async () => [], demo: true, now: NOW });
    const q = await generateOnDevice(deps, { text: TEST_ONE }, true);
    expect(q.kind).toBe('question');
    if (q.kind === 'question') expect(q.question.text).toBe('Which date?');

    const r = await generateOnDevice(deps, { text: TEST_ONE, date: '2026-12-19' }, true);
    expect(r.kind).toBe('plan');
    if (r.kind !== 'plan') return;
    expect(r.plan.notes[0]).toBe(DEMO_NOTE);
    expect(r.plan.stops).toHaveLength(3);
    const [korean, movie, dinner] = r.plan.stops;
    expect(korean!.candidate.name).toMatch(/^FIXTURE/);
    expect(movie!.candidate.name).toBe('Shaw Theatres Jem');
    expect(movie!.start >= '13:00').toBe(true);
    expect(dinner!.start >= '16:30' && dinner!.start <= '18:30').toBe(true);

    // Entering a session time re-schedules and keeps the stop.
    const next = await editOnDevice(
      r,
      { op: 'set_showtime', stopId: movie!.id, time: '14:10' },
      noSearch,
    );
    expect(next.plan.stops.find((s) => s.id === movie!.id)?.movie?.enteredTime).toBe('14:10');
    await expect(
      editOnDevice(r, { op: 'set_showtime', stopId: movie!.id, time: '12:00' }, noSearch),
    ).rejects.toThrow(/13:00/);
  });

  it('live mode with no server: free sources only, unfilled meal cards, no substitution', async () => {
    const deps = deviceDeps({ places: [], search: async () => [], demo: false, now: NOW });
    const r = await generateOnDevice(deps, { text: TEST_ONE, date: '2026-12-19' }, false);
    if (r.kind !== 'plan') throw new Error('expected a plan');
    expect(r.plan.stops.map((s) => s.kind)).toEqual(['movie']);
    expect(r.plan.unfilled).toHaveLength(2);
    expect(r.verdict.status).toBe('partial');
    expect(r.plan.notes.join(' ')).toMatch(/Google Maps search is off/);
  });
});

describe('real venues on the device', () => {
  const venue = (id: string, name: string, kind: string) => ({
    id,
    name,
    category: 'restaurant' as const,
    kinds: ['restaurant', kind],
    confidence: 0.95,
    address: `50 Jurong Gateway Rd, #B1-10 Jem, Singapore 608549`,
    lat: 1.3331,
    lng: 103.7432,
    website: null,
    checked_on: '2026-11-01',
  });
  it('uses them in the demo too, with no made-up test restaurants', async () => {
    const deps = deviceDeps({
      places: [],
      open: [
        venue('open-0001', 'Seorae', 'korean_restaurant'),
        venue('open-0002', 'Jacks Place', 'steakhouse'),
      ],
      search: async () => [],
      demo: true,
      now: NOW,
    });
    const r = await generateOnDevice(deps, { text: TEST_ONE, date: '2026-12-19' }, true);
    if (r.kind !== 'plan') throw new Error('expected a plan');
    expect(r.plan.stops.map((s) => s.candidate.name)).toEqual([
      'Seorae',
      'Shaw Theatres Jem',
      'Jacks Place',
    ]);
    expect(r.plan.notes.join()).not.toMatch(/FIXTURE/);
  });
});

describe('places in our own catalogue', () => {
  const place = (id: string, name: string, category: string, kind: string, lat: number) =>
    ({ id, name, category, kind, lat, lng: 103.8448, address: name, priceBand: 1 }) as never;

  it('finds one by name, fills a library with a library, and never swaps karaoke', async () => {
    const deps = deviceDeps({
      places: [
        place('1', 'Maxwell Food Centre', 'hawker', 'hawker', 1.2803),
        place('2', 'Some Temple', 'other', 'worship', 1.281),
        place('3', 'Some Library', 'other', 'library', 1.292),
      ],
      search: async () => [],
      demo: false,
      now: NOW,
    });
    expect((await deps.geocode('maxwell food centre'))[0]?.name).toBe('Maxwell Food Centre');
    const r = await generateOnDevice(
      deps,
      { text: 'Lunch at Maxwell Food Centre, then a library, then karaoke', date: '2026-12-19' },
      true,
    );
    if (r.kind !== 'plan') throw new Error('expected a plan');
    expect(r.plan.stops.map((s) => s.candidate.name)).toEqual([
      'Maxwell Food Centre',
      'Some Library',
    ]);
    expect(r.plan.unfilled).toHaveLength(1);
  });
});

describe('demo labelling', () => {
  it('never shows the synthetic places as Google data or as verified', async () => {
    const deps = deviceDeps({ places: [], search: async () => [], demo: true, now: NOW });
    const r = await generateOnDevice(deps, { text: TEST_ONE, date: '2026-12-19' }, true);
    if (r.kind !== 'plan') throw new Error('expected a plan');
    for (const s of r.plan.stops.filter((x) => x.candidate.name.startsWith('FIXTURE'))) {
      expect(s.candidate.prov.source).toBe('fixture');
      expect(s.candidate.prov.status).toBe('unverified');
      expect(s.candidate.attribution).toBeNull();
    }
  });

  it('adds a stop in place, still labelled as test data, and explains an unreadable one', async () => {
    const deps = deviceDeps({ places: [], search: async () => [], demo: true, now: NOW });
    const r = await generateOnDevice(deps, { text: TEST_ONE, date: '2026-12-19' }, true);
    if (r.kind !== 'plan') throw new Error('expected a plan');
    const search = () => Promise.resolve(deps);
    const next = await editOnDevice(r, { op: 'add', text: 'japanese at Jem at 4pm' }, search);
    const added = next.plan.stops.find((s) => !r.plan.stops.some((x) => x.id === s.id));
    expect(next.plan.stops).toHaveLength(4);
    expect(added?.candidate.prov).toMatchObject({ source: 'fixture', status: 'unverified' });
    // Something nobody has is said to be missing, never swapped for something else.
    const odd = await editOnDevice(r, { op: 'add', text: 'zorbing' }, search);
    expect(odd.plan.stops).toHaveLength(3);
    expect(odd.plan.unfilled.at(-1)?.title).toMatch(/Zorbing/);
    await expect(editOnDevice(r, { op: 'add', text: 'hello' }, search)).rejects.toThrow(/dessert/);
  });
});
