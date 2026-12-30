/** Sidequests on the real list of places (ADR-087). */
import {
  ACTIVITY_BY_KEY,
  aiPlanner,
  haversineMetres,
  judge,
  seededRandom,
  sidequestSpots,
  SPOTS,
} from '@kaki/shared';

import { exploreCards, exploreContext, type Chosen } from '@/features/explore/discoverCards';
import { createDemoBackend } from '@/lib/backend/demo';

import { asDay, setOffAt, spotCandidate } from './spots';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };
jest.setTimeout(240_000);
const TODAY = '2026-12-28';
globalThis.fetch = (async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) as unknown })) as never; // prettier-ignore
const NOBODY: Chosen = { profile: null, hearts: new Set(), visited: new Map(), hidden: new Set(), friends: new Map(), friendCount: 0, popular: new Set(), signals: new Map(), near: null }; // prettier-ignore
const b = createDemoBackend(() => null);

async function deal(
  vibe: string,
  over: Partial<Parameters<typeof sidequestSpots>[1]> = {},
  interests: string[] = [],
) {
  const read = aiPlanner.readVibe(vibe);
  const wanted = read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []);
  const found = (
    await Promise.all(
      [aiPlanner.nameIn(vibe, read), ...wanted.map((a) => a.label)]
        .filter(Boolean)
        .map((q) => b.places.searchOpen(q)),
    )
  ).flat();
  const places = [
    ...new Map([...(await b.places.list()), ...found].map((p) => [p.id, p])).values(),
  ];
  const cards = exploreCards(places, [], await b.explore.facts(), TODAY);
  const { ctx } = exploreContext(cards, { ...NOBODY, profile: { interests, customInterests: [] } }, TODAY); // prettier-ignore
  return sidequestSpots(cards.map((c) => judge(c, ctx)), { wanted, said: aiPlanner.nameIn(vibe, read), mine: false, cheap: read.cheap, today: TODAY, had: new Set(), near: null, random: seededRandom(1), ...over }); // prettier-ignore
}
const keys = (s: Awaited<ReturnType<typeof deal>>) => s.map((x) => x.judged.card.key);

it('gives twenty different places for every vibe on the page', async () => {
  for (const v of aiPlanner.VIBE_CHIPS) {
    const s = await deal(v);
    expect([v, s.length]).toEqual([v, SPOTS]);
    expect(new Set(keys(s)).size).toBe(SPOTS);
    const kinds = new Set(s.map((x) => x.judged.lane));
    expect([v, kinds.size >= 5]).toEqual([v, true]);
  }
});
it('keeps to free and cheap places for someone who is broke', async () => {
  for (const { judged } of await deal('im broke'))
    expect(['free', 'under_10']).toContain(judged.card.costBand);
});
it('deals others the second time, and never what was shown or picked', async () => {
  const one = await deal('chill');
  const two = await deal('chill', { had: new Set(keys(one)), random: seededRandom(2) });
  expect(two.length).toBe(SPOTS);
  expect(keys(two).filter((k) => keys(one).includes(k))).toEqual([]);
});
it('leans on interests and says so, or looks at nothing about them', async () => {
  const mine = await deal('', { mine: true }, ['bouldering', 'cat_cafes', 'pottery']);
  expect(mine.length).toBe(SPOTS);
  expect(mine.filter((s) => /which you like|Because you like/.test(s.why ?? '')).length).toBeGreaterThan(9); // prettier-ignore
  const blind = await deal('', {}, ['bouldering', 'cat_cafes', 'pottery']);
  expect(blind.length).toBe(SPOTS);
  expect(blind.filter((s) => /you like|hearted/.test(s.why ?? ''))).toEqual([]);
  expect(blind.every((s) => s.why)).toBe(true);
});
it('keeps the next sidequest within reach of the last pick', async () => {
  const near = { lat: 1.3526, lng: 103.9447 };
  for (const { judged } of await deal('hungry', { near }))
    expect(aiPlanner.distanceKm(near, { lat: judged.card.lat!, lng: judged.card.lng! })).toBeLessThan(9.1); // prettier-ignore
});
it('becomes a day in that order, from home and back', async () => {
  const at = '2026-12-28T00:00:00Z';
  const picks = [...(await deal('chaotic')).slice(0, 2), ...(await deal('hungry')).slice(0, 1)];
  const cs = picks.flatMap(({ judged: { card } }) => card.item.kind === 'place' ? (spotCandidate(card.item.place, at) ?? []) : []); // prettier-ignore
  const r = await b.aiPlanner.generate({ text: '', shared: asDay(cs), frame: { startTime: '11:00' }, start: 'Tampines', date: '2026-12-29' }); // prettier-ignore
  if (r.kind !== 'plan') throw new Error('no plan');
  expect(r.plan.stops.map((s) => s.candidate.name)).toEqual(cs.map((c) => c.name));
  expect(r.plan.start?.label).toContain('Tampines');
  // One thing follows another: no hours spent waiting for a mealtime.
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  r.plan.stops.slice(1).forEach((s, i) => expect(min(s.start) - min(r.plan.stops[i]!.end)).toBeLessThan(120)); // prettier-ignore
  expect(r.plan.legs.length).toBe(cs.length + 1);
});
it('sets off soon today, at ten on another day', () => {
  const now = Date.parse('2026-12-28T06:03:00Z'); // 2:03 pm here
  expect(setOffAt('2026-12-28', now)).toBe('14:30');
  expect(setOffAt('2026-12-29', now)).toBe('10:00');
});
it('stays close when "Near me" is ticked, even if that means fewer', async () => {
  for (const [name, at] of [
    ['Bugis', { lat: 1.3009, lng: 103.8559 }],
    ['Woodlands', { lat: 1.4361, lng: 103.7863 }],
    ['Tuas', { lat: 1.3404, lng: 103.6367 }],
  ] as const)
    for (const vibe of ['', 'chill', 'im broke']) {
      const s = await deal(vibe, { around: at });
      const far = s.filter(({ judged: { card } }) => haversineMetres(at, { lat: card.lat!, lng: card.lng! }) > 5_000); // prettier-ignore
      expect([name, vibe, far.length]).toEqual([name, vibe, 0]);
      if (name === 'Bugis' && vibe !== 'im broke') expect(s.length).toBe(SPOTS);
    }
});

/** ADR-095: what Explore finds, a sidequest shows. */
describe('something they named', () => {
  const at = async (name: string) => (await b.places.searchOpen(name))[0]!;
  const names = (s: Awaited<ReturnType<typeof deal>>) => s.map((x) => x.judged.card.name);
  it('shows every trampoline park, before anything that is only close to one', async () => {
    const all = (await b.places.searchOpen('trampoline')).filter((p) => /trampolin|bounc|superpark/i.test(p.name) && !/noodle/i.test(p.name)); // prettier-ignore
    expect(all.length).toBeGreaterThan(4);
    for (const seed of [1, 2, 3]) {
      const got = names(await deal('trampoline', { random: seededRandom(seed), mine: true }, ['cafes', 'climbing'])); // prettier-ignore
      for (const p of all) expect(got).toContain(p.name);
      const last = Math.max(...all.map((p) => got.lastIndexOf(p.name)));
      expect(got.slice(0, last).filter((n) => /boulder|climb/i.test(n))).toEqual([]);
    }
  });
  it('knows a place by its name', async () => {
    for (const said of ['amped', 'amped trampoline park', 'gardens by the bay'])
      expect([said, names(await deal(said))[0]!.toLowerCase()]).toEqual([said, expect.stringContaining(said.split(' ')[0]!)]); // prettier-ignore
  });
  it('puts the nearest first near them, and says what there is when none is close', async () => {
    const amped = await at('amped');
    const near = await deal('trampoline', { around: amped });
    expect(near[0]!.judged.card.name).toMatch(/amped/i);
    const far = await deal('trampoline', { around: { lat: 1.4, lng: 103.99 } });
    const m = far.map((x) => haversineMetres({ lat: 1.4, lng: 103.99 }, { lat: x.judged.card.lat!, lng: x.judged.card.lng! })); // prettier-ignore
    expect(far.length).toBeGreaterThan(0);
    expect(m.slice(0, 3)).toEqual([...m.slice(0, 3)].sort((a, c) => a - c));
  });
  it('never looks up a feeling, a number or words that need care', () => {
    const name = (t: string) => aiPlanner.nameIn(t, aiPlanner.readVibe(t));
    for (const t of ['chill', 'im bored', 'near 428769', 'i want to die', '']) expect(name(t)).toBe(''); // prettier-ignore
  });
});
