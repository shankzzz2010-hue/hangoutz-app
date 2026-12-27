import {
  discoverLayers,
  discoverTab,
  EMPTY_EXPLORE_FILTERS,
  isCommon,
  isOuting,
  judge,
  searchCards,
  surprises,
  type DiscoverTab,
} from '@kaki/shared';

import { createDemoBackend } from '@/lib/backend/demo';

import {
  exploreCards,
  exploreContext,
  isHiddenCard,
  sharedLines,
  townPoint,
  worthLine,
  type Chosen,
} from './discoverCards';
import { find } from './find';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };

const TODAY = '2026-12-25';
// The open venues come from the website's own file.
const file = readFileSync('public/open-places.json', 'utf8');
globalThis.fetch = (async () => ({ ok: true, json: async () => JSON.parse(file) })) as never;
const NOBODY: Chosen = {
  profile: null,
  hearts: new Set(),
  visited: new Map(),
  hidden: new Set(),
  friends: new Map(),
  friendCount: 0,
  popular: new Set(),
  signals: new Map(),
  near: null,
};

async function explore(you: Partial<Chosen>, tab: DiscoverTab) {
  const b = createDemoBackend(() => null);
  const cards = exploreCards(await b.places.list(), await b.listings.list(), await b.explore.facts(), TODAY); // prettier-ignore
  const { ctx, picked, lookFor } = exploreContext(cards, { ...NOBODY, ...you }, TODAY);
  const all = cards.map((c) => judge(c, ctx));
  const { items, ...rest } = discoverTab(tab, all, ctx, { picked });
  // The last step of useExplore(): nothing hidden gets past it, whatever the tab.
  const hidden = you.hidden ?? NOBODY.hidden;
  return {
    all,
    ctx,
    lookFor,
    picked,
    ...rest,
    items: items.filter((j) => !isHiddenCard(j.card, hidden)),
  };
}
const likes = (interests: string[], customInterests: string[] = []) => ({
  profile: { interests, customInterests },
});

// v4 section 11, test 4, on the real catalogue: at most 2 everyday places, 6 types, 5 areas, nothing over.
describe.each([
  ['a visitor', {}],
  ['someone who likes studying', likes(['studying'])],
  ['someone with many interests', likes(['studying', 'museums', 'hiking', 'jazz', 'football'])],
] as const)('the first 20 cards for %s', (_who, you) => {
  it('are varied, special and still on', async () => {
    const { items } = await explore(you as Partial<Chosen>, 'you');
    const first = items.slice(0, 20);
    if (process.env.SHOW)
      // eslint-disable-next-line no-console
      console.log(first.map((j) => `${Math.round(j.score)} ${j.tier} ${j.card.name} | ${j.card.placeKind ?? j.card.topic} | ${j.card.area} | ${j.labels.map((l) => l.label)} | ${j.reason} | ${worthLine(j.card, sharedLines(items.map((x) => x.card)))}`).join('\n')); // prettier-ignore
    expect(first).toHaveLength(20);
    expect(first.filter((j) => j.tier === 2).length).toBeLessThanOrEqual(2);
    expect(new Set(first.map((j) => j.card.placeKind ?? `event ${j.card.topic}`)).size).toBeGreaterThanOrEqual(6); // prettier-ignore
    expect(new Set(first.flatMap((j) => j.card.area ?? [])).size).toBeGreaterThanOrEqual(5);
    expect(first.every((j) => (j.card.endsOn ?? j.card.startsOn ?? TODAY) >= TODAY)).toBe(true);
    expect(first.every((j) => j.reason)).toBe(true);
    // Never a school, a hospital or a site with nothing left on it.
    expect(first.every((j) => isOuting(j.card))).toBe(true);
  });
});

it('never shows what they marked Not for me: one card, or a whole kind', async () => {
  const { items } = await explore({}, 'you');
  const one = items.find((j) => j.card.key.startsWith('place'))!;
  const kind = items.find((j) => j.card.placeKind && j.card.placeKind !== one.card.placeKind)!;
  const hidden = new Set([one.card.key, `kind:${kind.card.placeKind}`]);
  for (const tab of ['you', 'new', 'popular'] as const) {
    const { items: after, picked } = await explore({ hidden }, tab);
    expect(picked).not.toContain(one.card.key);
    expect(after.some((j) => j.card.key === one.card.key)).toBe(false);
    expect(after.some((j) => j.card.placeKind === kind.card.placeKind)).toBe(false);
  }
});

it('opens with what they like, and says so', async () => {
  const { items, need } = await explore(likes(['studying']), 'you');
  expect(need).toBeNull();
  expect(items.slice(0, 5).map((j) => j.reason)).toEqual(
    Array(5).fill('Because you like studying'),
  );
  expect((await explore({}, 'you')).need).toBe('interest');
});

it('keeps everyday places at the bottom of every tab', async () => {
  const near = townPoint('Clementi')!;
  for (const tab of ['you', 'near', 'new', 'popular'] as const) {
    const { items } = await explore({ near }, tab);
    // In Near you that holds among what is near, and again among what is further (ADR-085).
    const sides = tab === 'near' ? [items.filter((j) => j.metres! <= 2_500), items.filter((j) => j.metres! > 2_500)] : [items]; // prettier-ignore
    for (const side of sides) {
      const tiers = side.map((j) => j.tier);
      expect(tiers).toEqual([...tiers].sort());
    }
    expect(items.every((j) => j.tier === 2 || !isCommon(j.card) || !!j.card.happening)).toBe(true);
  }
});

it('says "Our picks" until three people make something popular', async () => {
  expect((await explore({}, 'popular')).ours).toBe(true);
  const { all } = await explore({}, 'you');
  const key = all.find((j) => j.tier === 0)!.card.key;
  const now = await explore({ popular: new Set([key]) }, 'popular');
  expect(now.ours).toBeUndefined();
  expect(now.items.map((j) => j.card.key)).toEqual([key]);
  expect(now.items[0]!.labels.map((l) => l.label)).toContain('Popular');
});

it('asks for a town, or friends, when it has none', async () => {
  expect((await explore({}, 'near')).need).toBe('area');
  expect((await explore({}, 'friends')).need).toBe('friends');
});

it('understands when, rain, free and a slip of the finger', async () => {
  const { all } = await explore({}, 'you');
  const ask = (query: string) => find(all, { ...EMPTY_EXPLORE_FILTERS, query }, TODAY);
  const wet = ask('rainy day').items;
  expect(wet.length).toBeGreaterThan(20);
  const free = ask('free things to do').items;
  expect(free.length).toBeGreaterThan(20);
  expect(free.every((j) => j.card.costBand === 'free')).toBe(true);
  const on = ask("what's on this week").items;
  expect(on.length).toBeGreaterThan(0);
  expect(on.every((j) => j.card.kind === 'event')).toBe(true);
  expect(ask('badmintn')).toMatchObject({ mended: 'badminton' });
  expect(ask('badmintn').items.length).toBeGreaterThan(0);
  expect(ask('River Wonders').items[0]!.card.name).toBe('River Wonders');
  expect(ask('qwertyuiop')).toEqual({ items: [], mended: null });
});

it('finds parks when asked for them, and typed words we have nothing for', async () => {
  const { all } = await explore({}, 'you');
  expect(searchCards(all, 'park', TODAY)[0]!.card.name.toLowerCase()).toContain('park');
  expect(searchCards(all, 'qwertyuiop', TODAY)).toEqual([]);
  // "gym" is several kinds of gym at once, never a row of the same or a fitness corner.
  const gyms = searchCards(all, 'gym', TODAY).slice(0, 5);
  expect(new Set(gyms.map((g) => g.card.niche?.key)).size).toBeGreaterThanOrEqual(4);
  expect(gyms.map((g) => g.card.niche?.key)).toContain('crossfit');
  expect((await explore(likes([], ['mechanical keyboards']), 'you')).lookFor).toEqual([
    'mechanical keyboards',
  ]);
});

it('shows the place itself before shops in it and copies of it (ADR-076)', async () => {
  const { all } = await explore({}, 'you');
  const mould = all.find((j) => j.card.kind === 'place' && !j.card.openData)!;
  const card = (key: string, name: string, over: Partial<(typeof mould)['card']> = {}) => ({
    ...mould,
    score: 0,
    card: { ...mould.card, key, name, niche: null, facts: null, topic: null, placeKind: null, kinds: [], description: '', area: 'Changi', lat: 1.3603, lng: 103.9891, openData: true, ...over }, // prettier-ignore
  });
  const pool = [
    card('place:1', 'Jewel Coffee'),
    card('place:2', 'Jewel Changi Airport', { lat: 1.3601 }),
    card('place:3', 'KFC Jewel Changi Airport'),
    card('place:4', 'Jewel Changi Airport', { openData: false, lat: 1.3604 }),
    card('place:5', 'Siloso Beach , Sentosa'),
    card('place:6', 'Palawan Beach', { openData: false, address: 'Palawan Beach, Sentosa' }), // prettier-ignore
    card('place:7', 'Peranakan Museum', { openData: false, description: 'Beadwork and jewellery.' }), // prettier-ignore
  ];
  const keys = (q: string) => searchCards(pool, q, TODAY).map((j) => j.card.key);
  for (const q of ['jewel', 'jewel changi', 'Jewel Changi Airport']) {
    expect(keys(q)[0]).toBe('place:4');
    expect(keys(q)).not.toContain('place:2');
  }
  expect(keys('sentosa beach')[0]).toBe('place:6');
});

describe('the front page (ADR-071)', () => {
  const layers = async (you: Partial<Chosen>) => {
    const { all, ctx, picked } = await explore(you, 'you');
    return discoverLayers(all, ctx, { picked });
  };
  it('shows interests, new, popular and near, with nothing twice and nothing everyday', async () => {
    const ls = await layers({
      ...likes(['gym', 'vinyl', 'pottery']),
      near: townPoint('Clementi')!,
    });
    expect(ls.map((l) => l.tab)).toEqual(['you', 'new', 'popular', 'near']);
    for (const l of ls) expect(l.items.length).toBeGreaterThanOrEqual(4);
    const keys = ls.flatMap((l) => l.items.map((j) => j.card.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect(ls.flatMap((l) => l.items).every((j) => j.tier < 2)).toBe(true);
  });
  it('someone who likes the gym sees CrossFit, boxing or climbing, never a fitness corner', async () => {
    const [you] = await layers(likes(['gym']));
    expect(you!.items.length).toBeGreaterThanOrEqual(8);
    const gym = you!.items.filter(
      (j) => j.reason === 'Because you like the gym' || /gym/i.test(j.reason ?? ''),
    );
    expect(gym.length).toBeGreaterThanOrEqual(6);
    expect(gym.filter((j) => (j.card.niche?.cool ?? 0) < 2).map((j) => j.card.name)).toEqual([]);
    expect(you!.items.some((j) => /fitness corner/i.test(j.card.name))).toBe(false);
  });
  it('credits no other guide', async () => {
    const { all } = await explore({}, 'you');
    expect(
      all.filter((j) =>
        /smartlocal|tripadvisor|eatbook/i.test(`${j.card.description} ${j.card.source}`),
      ),
    ).toEqual([]);
    expect(all.some((j) => j.card.name === 'Raffles Institution')).toBe(false);
  });
});

describe('Surprise me', () => {
  it('holds only unusual things with a reason, never two of the same and few of one kind', async () => {
    const { all, ctx } = await explore({}, 'you');
    const got = surprises(all, ctx);
    expect(got.length).toBeGreaterThan(16);
    expect(got.every((s) => s.why.length > 5 && !isCommon(s.judged.card))).toBe(true);
    expect(new Set(got.map((s) => s.judged.card.key)).size).toBe(got.length);
    const skip = new Set([got[0]!.judged.card.key]);
    expect(surprises(all, ctx, skip).some((s) => skip.has(s.judged.card.key))).toBe(false);
    if (process.env.SHOW) console.log(got.map((s) => `${s.judged.card.name}: ${s.why}`).join('\n'));
  });
});
