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
jest.setTimeout(60_000);
const TODAY = '2026-12-28';
const file = JSON.parse(readFileSync('public/open-places.json', 'utf8')) as unknown;
globalThis.fetch = (async () => ({ ok: true, json: async () => file })) as never;
const NOBODY: Chosen = { profile: null, hearts: new Set(), visited: new Map(), hidden: new Set(), friends: new Map(), friendCount: 0, popular: new Set(), signals: new Map(), near: null }; // prettier-ignore
const b = createDemoBackend(() => null);

async function deal(
  vibe: string,
  over: Partial<Parameters<typeof sidequestSpots>[1]> = {},
  interests: string[] = [],
) {
  const read = aiPlanner.readVibe(vibe);
  const wanted = read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []);
  const found = (await Promise.all(wanted.map((a) => b.places.searchOpen(a.label)))).flat();
  const places = [
    ...new Map([...(await b.places.list()), ...found].map((p) => [p.id, p])).values(),
  ];
  const cards = exploreCards(places, [], await b.explore.facts(), TODAY);
  const { ctx } = exploreContext(cards, { ...NOBODY, profile: { interests, customInterests: [] } }, TODAY); // prettier-ignore
  return sidequestSpots(cards.map((c) => judge(c, ctx)), { wanted, mine: false, cheap: read.cheap, today: TODAY, had: new Set(), near: null, random: seededRandom(1), ...over }); // prettier-ignore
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
