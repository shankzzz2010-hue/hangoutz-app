/**
 * Forty things people type, through the real matching (ADR-100): the first three have to be right.
 * `null` is a wish we hold nothing for, and the answer has to say so.
 */
import { ACTIVITY_BY_KEY, aiPlanner, judge, MRT_STATIONS, seededRandom, sidequestDeal } from '@kaki/shared'; // prettier-ignore

import { exploreCards, exploreContext, type Chosen } from '@/features/explore/discoverCards';
import { createDemoBackend } from '@/lib/backend/demo';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };
jest.setTimeout(400_000);
const TODAY = '2026-12-31';
globalThis.fetch = (async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) as unknown })) as never; // prettier-ignore
const NOBODY: Chosen = { profile: null, hearts: new Set(), visited: new Map(), hidden: new Set(), friends: new Map(), friendCount: 0, popular: new Set(), signals: new Map(), near: null }; // prettier-ignore

const FORTY: readonly (readonly [string, RegExp | null])[] = [
  ['pokemon', /pok[eé]mon/i], ['harry potter', /harry ?potter/i], ['studio ghibli', /comic|otaku|toy station|kinokuniya|aniplus/i], ['football jersey', /weston|sport|asics|ken pro|jersey|liverpool|football/i],
  ['bicycle', /bicycle|bike|cycle|krazbikes|industry/i], ['guitar shop', /guitar|luthier|music/i], ['steak', /steak|jack.s place/i], ['ramen', /ramen|ajisen/i],
  ['sanrio', /sanrio|hello kitty/i], ['lego', /lego|brick/i], ['something my girlfriend will like', /park|galler|pottery|ceramic|clay|dessert|aquarium|garden|sunset|view|flyer|cake|bay|barrage|swensen|ice cream|ching teng|minigolf|pasta|bistro|trattoria|italian|beach|promenade/i],
  ['cheap date', /park|garden|reservoir|barrage|bay|beach|mural|heritage|canning|library|promenade|boardwalk|nature|forest/i], ['fun animation', /animation|pixar|comic|toy|anim|hobby/i], ['anime', /comic|toy|hobby|anim|collect/i], ['kpop', /k-?pop/i],
  ['running shoes', /sport|asics|weston|decathlon|run|new balance|nike|hoka/i], ['camera', /camera|photo|leica|film|colou?r/i], ['crochet', /yarn|spotlight/i],
  ['sunset spot', /canning|flyer|merlion|sands|barrage|park|faber|bay/i], ['quiet place to study', /librar|study/i], ['thrift', /thrift|vintage|garms|ssvp|loop|retro|refash/i], ['retro games', /qisahn|game|pixels|arch|playstation|retro/i],
  ['pop mart', /pop ?mart/i], ['korean bbq', /korean/i], ['halal burger', null], ['dim sum', /swee choon|dim ?sum|点心|dian xin/i], ['cat cafe', /cat/i], ['star wars', /action city|toys|comic|marvel|collect/i],
  ['minecraft', /game|pixels|playstation|cyber|esports|qisahn/i], ['taylor swift', /vinyl|vault|record|music|disc|cd/i], ['birthday present', /gift|whimsy|barn|skp|toy|souvenir/i], ['basketball court', /basketball/i],
  ['swimming pool', /swimming|pool|water ?park/i], ['fountain pen', /smiggle|station|pen|typo|popular/i], ['comic books', /comic/i], ['badminton racket', /victor|racket|racquet|tennis|sport|weston|badminton|racket|ken pro|asics/i],
  ['plants', /plant|nursery|garden|succulent/i], ['mooncake', /bee cheng|bak ?kwa|moon ?cake|lim chee guan|traditional/i], ['horse riding', /gallop|theris|polo|riding/i], ['planetarium', null],
]; // prettier-ignore

it('gets the first three right for forty things people type', async () => {
  const b = createDemoBackend(() => null);
  const own = await b.places.list();
  const facts = await b.explore.facts();
  const from = MRT_STATIONS.filter((s) => /^Ang Mo Kio/.test(s.name)).slice(0, 1);
  const out: string[] = [];
  const wrong: string[] = [];
  for (const [what, must] of FORTY) {
    const at = aiPlanner.centreOf({ from })!;
    const read = aiPlanner.readVibe(what);
    const said = aiPlanner.nameIn(what, read);
    const wanted = read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []);
    const found = (await Promise.all([said, ...wanted.map((a) => a.label)].filter(Boolean).map((q) => b.places.searchOpen(q)))).flat(); // prettier-ignore
    const cards = exploreCards([...new Map([...own, ...found].map((p) => [p.id, p])).values()], [], facts, TODAY); // prettier-ignore
    const { ctx } = exploreContext(cards, NOBODY, TODAY);
    const js = cards.map((c) => judge(c, ctx));
    const d = sidequestDeal(js, { wanted, said, how: read.how, loose: read.loose, cheap: read.cheap, mine: false, today: TODAY, had: new Set<string>(), at, random: seededRandom(1) }); // prettier-ignore
    const top = d.spots
      .filter((x) => !x.similar)
      .slice(0, 3)
      .map((x) => x.judged.card.name);
    // Nothing of the sort: it says so, and still has the next best thing.
    if (must ? !top.length || top.some((n) => !must.test(n)) : !d.none || top.length || !d.spots.length) wrong.push(`${what}: ${top.join('; ') || 'nothing'}`); // prettier-ignore
    out.push(`${what} [${read.how} ${read.activities.slice(0, 5).join(',')}] total ${d.total}${d.none ? ' NONE' : ''}\n${d.spots.slice(0, 5).map((s) => `     ${s.similar ? '~' : ' '} ${s.judged.card.name} (${(aiPlanner.distanceKm(at, { lat: s.judged.card.lat!, lng: s.judged.card.lng! })).toFixed(1)}km) ${(s.judged.card.kinds ?? []).slice(-1)} ${process.env.WHY ? [s.judged.tier, s.judged.card.placeKind, s.why, s.judged.card.costBand].join('/') : ''}`).join('\n')}`); // prettier-ignore
  }
  if (process.env.WHY) console.warn(out.join('\n'));
  expect(wrong).toEqual([]);
});
