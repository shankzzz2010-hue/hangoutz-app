/** Sidequests on the real list of places (ADR-087, ADR-098). */
import {
  ACTIVITY_BY_KEY,
  aiPlanner,
  BATCH,
  judge,
  seededRandom,
  sidequestDeal,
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

async function dealt(
  vibe: string,
  over: Partial<Parameters<typeof sidequestDeal>[1]> = {},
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
  return sidequestDeal(cards.map((c) => judge(c, ctx)), { wanted, said: aiPlanner.nameIn(vibe, read), how: read.how, mine: false, cheap: read.cheap, today: TODAY, had: new Set(), at: null, random: seededRandom(1), ...over }); // prettier-ignore
}
const deal = async (...a: Parameters<typeof dealt>) => (await dealt(...a)).spots;
const km = (at: { lat: number; lng: number }, s: Awaited<ReturnType<typeof deal>>[number]) =>
  aiPlanner.distanceKm(at, { lat: s.judged.card.lat!, lng: s.judged.card.lng! });
const keys = (s: Awaited<ReturnType<typeof deal>>) => s.map((x) => x.judged.card.key);

it('gives fifty different places for every vibe on the page', async () => {
  for (const v of aiPlanner.VIBE_CHIPS) {
    const s = await deal(v);
    expect([v, s.length]).toEqual([v, BATCH]);
    expect(new Set(keys(s)).size).toBe(BATCH);
    const kinds = new Set(
      s.map(
        ({ judged: { card } }) =>
          card.niche?.key ?? card.placeKind ?? card.kinds?.at(-1) ?? card.topic,
      ),
    );
    expect([v, kinds.size >= 5]).toEqual([v, true]);
  }
});
it('keeps to free and cheap places for someone who is broke', async () => {
  // One nobody recorded a price for counts only when its sort is free by nature: a park, a library.
  for (const { judged, label } of await deal('im broke'))
    expect([judged.card.name, ['free', 'under_10'].includes(judged.card.costBand ?? '') || (!judged.card.costBand && !!label)]).toEqual([judged.card.name, true]); // prettier-ignore
});
it('adds fifty more under the ones already there, and never deals a new set', async () => {
  const at = { lat: 1.3691, lng: 103.8454 }; // Ang Mo Kio
  for (const v of ['chill', 'cafes', 'matcha', '']) {
    const one = await dealt(v, { at });
    const three = await dealt(v, { at, batches: 3 });
    expect([v, keys(three.spots).slice(0, one.spots.length)]).toEqual([v, keys(one.spots)]);
    expect(new Set(keys(three.spots)).size).toBe(three.spots.length);
    expect([v, three.spots.length > one.spots.length]).toEqual([v, true]);
  }
});
it('gives twenty at a time of something there is little of, and fifty of the rest', async () => {
  const at = { lat: 1.3691, lng: 103.8454 };
  for (const [v, n] of [
    ['matcha', 20],
    ['archery', 20],
    ['cafes', 50],
    ['hawker', 50],
  ] as const)
    expect([v, (await dealt(v, { at })).size]).toEqual([v, n]);
});
it('leans on interests and says so, or looks at nothing about them', async () => {
  const mine = await deal('', { mine: true }, ['bouldering', 'cat_cafes', 'pottery']);
  expect(mine.length).toBe(BATCH);
  expect(mine.filter((s) => /which you like|Because you like/.test(s.why ?? '')).length).toBeGreaterThan(9); // prettier-ignore
  const blind = await deal('', {}, ['bouldering', 'cat_cafes', 'pottery']);
  expect(blind.length).toBe(BATCH);
  expect(blind.filter((s) => /you like|hearted/.test(s.why ?? ''))).toEqual([]);
});
it('keeps at least thirty of the fifty round where they are', async () => {
  for (const [name, at] of [
    ['Yio Chu Kang', { lat: 1.3818, lng: 103.8449 }],
    ['Woodlands', { lat: 1.4361, lng: 103.7863 }],
    ['Tampines', { lat: 1.3526, lng: 103.9447 }],
  ] as const)
    for (const v of ['cafes', 'chill', 'hungry', '']) {
      const s = await deal(v, { at });
      const near = s.filter((x) => km(at, x) < 7).length;
      expect([name, v, near >= 30, s.length, near]).toEqual([name, v, true, s.length, near]);
    }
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
    const near = await deal('trampoline', { at: amped });
    expect(near[0]!.judged.card.name).toMatch(/amped/i);
    const here = { lat: 1.4, lng: 103.99 };
    const far = await dealt('trampoline', { at: here });
    expect(far.total).toBeGreaterThan(4);
    const m = far.spots.slice(0, 2).map((x) => km(here, x));
    expect(m).toEqual([...m].sort((a, c) => a - c));
  });
  it('never looks up a feeling, a number or words that need care', () => {
    const name = (t: string) => aiPlanner.nameIn(t, aiPlanner.readVibe(t));
    for (const t of ['chill', 'im bored', 'near 428769', 'i want to die', '']) expect(name(t)).toBe(''); // prettier-ignore
  });
});
