/** The same place in Explore's search, a sidequest and on the map, for places picked at random (ADR-095). */
import { ACTIVITY_BY_KEY, aiPlanner, haversineMetres, judge, seededRandom, sidequestDeal } from '@kaki/shared'; // prettier-ignore

import { huddle, squares } from '@/features/map/thin';
import { createDemoBackend } from '@/lib/backend/demo';

import { exploreCards, exploreContext, type Chosen } from './discoverCards';
import { mayShow } from './openOnMap';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };
jest.setTimeout(400_000);
globalThis.fetch = (async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) as unknown })) as never; // prettier-ignore
const NOBODY: Chosen = { profile: null, hearts: new Set(), visited: new Map(), hidden: new Set(), friends: new Map(), friendCount: 0, popular: new Set(), signals: new Map(), near: null }; // prettier-ignore
const TODAY = '2026-12-30';
const b = createDemoBackend(() => null);

it('finds 300 random places by name in all three, in the right spot', async () => {
  const file = ['open-places', 'open-places-rest'].flatMap((n) => aiPlanner.rowsFromFile(JSON.parse(readFileSync(`public/${n}.json`, 'utf8')) as aiPlanner.OpenPlacesFile)); // prettier-ignore
  const random = seededRandom(Number(process.env.SEED ?? 7));
  const ours = await b.places.list();
  const sample = Array.from({ length: 300 }, () => file[Math.floor(random() * file.length)]!);
  const lost = { explore: [] as string[], sidequest: [] as string[], map: [] as string[] };
  let tried = 0;
  for (const row of sample) {
    const found = mayShow(await b.places.searchOpen(row.name), []);
    // Never for adults only, and a name with nothing to type in it ("酒") cannot be typed.
    if (!mayShow([{ ...found[0]!, id: row.id, name: row.name, openKinds: row.kinds, lat: row.lat, lng: row.lng }], []).length) continue; // prettier-ignore
    tried++;
    const is = (p: { name: string; lat: number; lng: number }) => p.name === row.name && haversineMetres(p, row) < 60; // prettier-ignore
    if (!found.some(is)) lost.explore.push(row.name);
    const read = aiPlanner.readVibe(row.name);
    const said = aiPlanner.nameIn(row.name, read);
    if (said) {
      const cards = exploreCards(mayShow(found, ours).concat(ours), [], new Map(), TODAY);
      const { ctx } = exploreContext(cards, NOBODY, TODAY);
      const wanted = read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []);
      const dealt = sidequestDeal(cards.map((c) => judge(c, ctx)), { wanted, said, how: read.how, mine: false, today: TODAY, had: new Set(), at: row, random }).spots; // prettier-ignore
      if (!dealt.some((s) => s.judged.card.name.toLowerCase() === row.name.toLowerCase())) lost.sidequest.push(row.name); // prettier-ignore
    }
    const at = 0.0002;
    const near = squares({ south: row.lat, north: row.lat + at / 1e6, west: row.lng, east: row.lng + at / 1e6 }, 18); // prettier-ignore
    const pins = huddle(
      mayShow((await Promise.all(near.map((q) => b.places.openIn(q)))).flat(), ours),
      18,
      { w: 26, h: 26 },
    );
    const drawn = pins.some((h) => [h.spot, ...h.others].some(is));
    const held = ours.some((p) => haversineMetres(p, row) < 500 && p.name.toLowerCase().slice(0, 5) === row.name.toLowerCase().slice(0, 5)); // prettier-ignore
    if (!drawn && !held) lost.map.push(row.name);
  }
  console.warn(tried, 'tried', JSON.stringify(lost));
  expect(lost.map).toEqual([]);
  expect(lost.explore.length / tried).toBeLessThan(0.03);
  expect(lost.sidequest.length / tried).toBeLessThan(0.05);
});
