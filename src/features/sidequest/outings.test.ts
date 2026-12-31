/** Twenty vibes, from four towns: three outings that hang together (ADR-100). */
import { ACTIVITY_BY_KEY, aiPlanner, brandKey, haversineMetres, judge, makeOutings, seededRandom, sidequestDeal, stopsFor, swapStop } from '@kaki/shared'; // prettier-ignore

import {
  exploreCards,
  exploreContext,
  type Chosen,
  type ExploreCardData,
} from '@/features/explore/discoverCards';
import { mayShow } from '@/features/explore/openOnMap';
import { createDemoBackend } from '@/lib/backend/demo';
import { openToPlace } from '@/lib/backend/openPlaces';

import { nearRows } from './around';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };
jest.setTimeout(400_000);
const TODAY = '2026-12-31';
globalThis.fetch = (async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) as unknown })) as never; // prettier-ignore
const NOBODY: Chosen = { profile: null, hearts: new Set(), visited: new Map(), hidden: new Set(), friends: new Map(), friendCount: 0, popular: new Set(), signals: new Map(), near: null }; // prettier-ignore
const VIBES = ['bored', 'chill', 'something weird', 'cheap date', 'adventurous', 'dramatic', 'hungry', 'stressed', 'touch grass', 'nostalgic', 'with friends', 'creative', 'rainy day', 'spooky', 'nerdy', 'romantic', 'steak', 'pokemon', 'thrift', 'cultural']; // prettier-ignore
const TOWNS = [['Bishan', 1.351, 103.8485], ['Jurong East', 1.3331, 103.7422], ['Tampines', 1.3546, 103.9437], ['Bugis', 1.3009, 103.8559]] as const; // prettier-ignore

it('always has an outing for twenty vibes, close together and never two of a kind', async () => {
  const b = createDemoBackend(() => null);
  const own = await b.places.list();
  const facts = await b.explore.facts();
  const rows = ['open-places', 'open-places-rest'].flatMap((n) => aiPlanner.rowsFromFile(JSON.parse(readFileSync(`public/${n}.json`, 'utf8')) as aiPlanner.OpenPlacesFile)); // prettier-ignore
  const wrong: string[] = [];
  const out: string[] = [];
  for (const [i, vibe] of VIBES.entries()) {
    const [town, lat, lng] = TOWNS[i % 4]!;
    const at = { lat, lng };
    const read = aiPlanner.readVibe(vibe);
    const said = aiPlanner.nameIn(vibe, read);
    const wanted = read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []);
    const found = (await Promise.all([said, ...wanted.map((a) => a.label)].filter(Boolean).map((q) => b.places.searchOpen(q)))).flat(); // prettier-ignore
    const judgeAll = (ps: typeof own) => {
      const cards = exploreCards(ps, [], facts, TODAY);
      const { ctx } = exploreContext(cards, NOBODY, TODAY);
      return cards.map((c) => judge<ExploreCardData>(c, ctx));
    };
    const js = judgeAll([...new Map([...own, ...found].map((p) => [p.id, p])).values()]);
    const deal = sidequestDeal(js, { wanted, said, how: read.how, loose: read.loose, cheap: read.cheap, mine: false, today: TODAY, had: new Set<string>(), at, random: seededRandom(1) }); // prettier-ignore
    const hours = [2, 3, 5][i % 3]!;
    const made = makeOutings(deal.spots, {
      minutes: hours * 60,
      trip: null,
      wanted,
      today: TODAY,
      had: new Set(),
      random: seededRandom(2),
      fits: () => true,
      around: (j) => {
        const p = { lat: j.card.lat!, lng: j.card.lng! };
        return [...js.filter((x) => x.card.lat != null && !x.card.openData && haversineMetres(p, { lat: x.card.lat!, lng: x.card.lng! }) < 2200), ...judgeAll(mayShow(nearRows(rows, p).map(openToPlace), own))]; // prettier-ignore
      },
    });
    out.push(`\n${vibe}, ${hours}h, ${town}`);
    for (const o of made) out.push(`   ${o.stops.map((s) => `${s.judged.card.name} [${s.what}, ${s.minutes}m${s.walk ? `, ${s.walk}m walk` : ''}]`).join(' > ')}`); // prettier-ignore
    if (made.length < 1) wrong.push(`${vibe}: ${made.length}`);
    const names = made.flatMap((o) => o.stops.map((s) => brandKey(s.judged.card.name)));
    if (new Set(names).size !== names.length) wrong.push(`${vibe}: one twice`);
    for (const o of made) {
      if (o.stops.length < 2 || o.stops.length > stopsFor(hours * 60)) wrong.push(`${vibe}: ${o.stops.length} stops`); // prettier-ignore
      if (o.stops.some((s) => s.walk > 3000)) wrong.push(`${vibe}: too far apart`);
      const total = o.stops.reduce((n, s) => n + s.minutes + s.walk / 70, 0);
      if (total > hours * 60 + 45) wrong.push(`${vibe}: ${total} minutes for ${hours} hours`);
      const at2 = o.stops.findIndex((s) => s.others.length);
      if (at2 > 0 && swapStop(o, at2, { minutes: hours * 60, trip: null }).stops[at2]!.judged === o.stops[at2]!.judged) wrong.push(`${vibe}: swap does nothing`); // prettier-ignore
    }
  }
  if (process.env.WHY) console.warn(out.join('\n'));
  expect(wrong).toEqual([]);
});

it('counts the way there and home when it knows where they set off', async () => {
  const b = createDemoBackend(() => null);
  const own = await b.places.list();
  const cards = exploreCards(own, [], await b.explore.facts(), TODAY);
  const { ctx } = exploreContext(cards, NOBODY, TODAY);
  const js = cards.map((c) => judge<ExploreCardData>(c, ctx));
  const home = { lat: 1.4361, lng: 103.7863 }; // Woodlands
  const trip = (j: (typeof js)[number]) => aiPlanner.tripMinutes(home, { lat: j.card.lat!, lng: j.card.lng! }); // prettier-ignore
  for (const minutes of [60, 120, 180, 300, 480]) {
    const made = makeOutings(js.map((judged) => ({ judged, why: null, similar: false })).sort((x, y) => trip(x.judged) - trip(y.judged)), { minutes, trip, wanted: [], today: TODAY, had: new Set(), random: seededRandom(3), fits: () => true, around: () => js }); // prettier-ignore
    expect([minutes, made.length > 0]).toEqual([minutes, true]);
    for (const o of made) {
      const total = o.there! + o.back! + o.stops.reduce((n, s) => n + s.minutes + s.walk / 70, 0);
      expect(total).toBeLessThanOrEqual(minutes + 20);
    }
  }
});
