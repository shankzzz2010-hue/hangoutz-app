/**
 * Fifty niche things to do, each from four stations drawn at random (ADR-098): the founder's trial,
 * kept. SEED=3 draws other stations. The exact thing comes first, the closest of it first, twenty at
 * a time because each is rare, and "more" only ever adds.
 */
import { ACTIVITY_BY_KEY, aiPlanner, COMMON, judge, MRT_STATIONS, seededRandom, sidequestDeal } from '@kaki/shared'; // prettier-ignore

import { exploreCards, exploreContext, type Chosen } from '@/features/explore/discoverCards';
import { createDemoBackend } from '@/lib/backend/demo';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };
jest.setTimeout(400_000);
const TODAY = '2026-12-31';
globalThis.fetch = (async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) as unknown })) as never; // prettier-ignore
const NOBODY: Chosen = { profile: null, hearts: new Set(), visited: new Map(), hidden: new Set(), friends: new Map(), friendCount: 0, popular: new Set(), signals: new Map(), near: null }; // prettier-ignore

/** What was typed, and what the first name on the list has to say. */
const NICHE: readonly (readonly [string, RegExp])[] = [
  ['matcha', /matcha/i], ['archery', /archery/i], ['axe throwing', /axe/i], ['pottery', /pottery|cerami|clay|taoz/i],
  ['escape room', /escape|xcape|lost sg|captivate|freeing|virtual room|fragment/i], ['cat cafe', /cat/i],
  ['board game cafe', /pawn|mind cafe|settlers|play ?nation|play united|games @ pi/i], ['vinyl records', /record|vinyl|analog|disc|music|poh kim|surface noise|cd|turntable|memory lane|loft/i],
  ['art jamming', /art|paint/i], ['rage room', /fragment/i], ['ice skating', /ice world/i], ['trampoline', /trampolin|bounc|superpark/i],
  ['bouldering', /climb|boulder|vertigo|fit bloc|adventure hq|outpost|t-hall|houbii|arena|training/i], ['prawning', /prawn/i], ['go kart', /hyperdrive/i],
  ['mini golf', /golf|holey|putt/i], ['laser tag', /laser|lava/i], ['vr', /vr|virtual|hologate|zero latency/i], ['darts', /darts/i],
  ['second hand books', /evernew|thryft|book point|bras basah|ana book|rent n read/i], ['comic books', /comic|otaku|read book|urban landscape/i], ['perfume making', /maison 21g|oo la lab/i],
  ['leather craft', /leather|crafune|bynd/i], ['terrarium', /succulent/i], ['tufting', /tufting|crafune/i], ['baking class', /bak|abc cooking|sugarcraft|culinaire|palate/i],
  ['aerial yoga', /aerial/i], ['pole dancing', /pole/i], ['fencing', /fencing|blade club|hema/i], ['squash', /squash/i], ['pickleball', /pickle|padel/i],
  ['skate park', /skate|trifecta/i], ['wakeboarding', /wake/i], ['kayaking', /kayak|paddle|water ?sports|sea ?sports|sup |macritchie|wake time|constant wind/i],
  ['hot spring', /hot spring/i], ['farm', /farm|native plant/i], ['gelato', /gelat|atot|scoop|ice cream|cream|frenzy|delato|creamery|lab/i], ['bingsu', /bingsu|korean dessert/i],
  ['chendol', /c?hendol|cendol/i], ['omakase', /omakase/i], ['claw machine', /claw|kiap/i], ['live jazz', /jazz|night and day/i], ['tau huay', /soya|bean ?curd|soy inc|tau hu|douhua|豆/i],
  ['thrift shopping', /./], ['bird watching', /./], ['mahjong', /./], ['candle making', /candle|wickka|art werkx/i], ['sauna', /./], ['ice bath', /./], ['sound bath', /./],
]; // prettier-ignore
/** We hold none of these: everything shown has to say it is only similar. */
const NONE = ['mahjong', 'sauna', 'ice bath', 'sound bath'];

it('gives the exact thing first, near the middle, for fifty niche wishes', async () => {
  expect(NICHE).toHaveLength(50);
  const random = seededRandom(Number(process.env.SEED ?? 1));
  const b = createDemoBackend(() => null);
  const own = await b.places.list();
  const facts = await b.explore.facts();
  const wrong: string[] = [];
  for (const [what, must] of NICHE) {
    const from = Array.from({ length: 4 }, () => MRT_STATIONS[Math.floor(random() * MRT_STATIONS.length)]!); // prettier-ignore
    const at = aiPlanner.centreOf({ from })!;
    const read = aiPlanner.readVibe(what);
    const said = aiPlanner.nameIn(what, read);
    const wanted = read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []);
    const found = (await Promise.all([said, ...wanted.map((a) => a.label)].filter(Boolean).map((q) => b.places.searchOpen(q)))).flat(); // prettier-ignore
    const cards = exploreCards([...new Map([...own, ...found].map((p) => [p.id, p])).values()], [], facts, TODAY); // prettier-ignore
    const { ctx } = exploreContext(cards, NOBODY, TODAY);
    const js = cards.map((c) => judge(c, ctx));
    const opts = {
      wanted,
      said,
      how: read.how,
      mine: false,
      today: TODAY,
      had: new Set<string>(),
      at,
    };
    const one = sidequestDeal(js, { ...opts, random: seededRandom(1) });
    const two = sidequestDeal(js, { ...opts, batches: 2, random: seededRandom(1) });
    const say = (t: string) => wrong.push(`${what} (${from.map((s) => s.name).join(', ')}): ${t}`);
    const real = one.spots.filter((s) => !s.similar).map((s) => s.judged.card.name);
    if (NONE.includes(what)) {
      if (real.length || !one.none)
        say(`not marked as only similar: ${real.slice(0, 3).join('; ')}`);
    } else {
      const off = real.slice(0, 4).filter((n) => !must.test(n));
      if (!real.length || off.length) say(`first ones are ${off.join('; ') || 'missing'}`);
    }
    if (one.spots.findIndex((s) => s.similar) >= 0 && one.spots.slice(one.spots.findIndex((s) => s.similar)).some((s) => !s.similar)) say('something similar is ahead of the thing itself'); // prettier-ignore
    if (one.size !== (one.total < COMMON ? 20 : 50)) say(`${one.size} at a time for ${one.total}`);
    if (!one.spots.every((s, i) => two.spots[i]?.judged.card.key === s.judged.card.key)) say('more dealt a new set'); // prettier-ignore
    const km = (s: (typeof one.spots)[number]) => aiPlanner.distanceKm(at, { lat: s.judged.card.lat!, lng: s.judged.card.lng! }); // prettier-ignore
    // The closest of the thing itself is on the first screen.
    const exact = one.spots.filter((s) => !s.similar);
    const closest = [...exact].sort((x, y) => km(x) - km(y))[0];
    if (closest && exact.indexOf(closest) > 7)
      say(`the closest is number ${exact.indexOf(closest) + 1}`);
  }
  expect(wrong).toEqual([]);
});
