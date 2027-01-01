/**
 * Every button on "Give me a sidequest", from four ends of Singapore, through the real matching
 * (ADR-103): fifty places that give the feeling, or all there are, and never one sort over and over.
 */
import { ACTIVITY_BY_KEY, aiPlanner, judge, MRT_STATIONS, seededRandom, sidequestDeal } from '@kaki/shared'; // prettier-ignore

import { moodRows } from '@/features/ask/moodRows';
import { exploreCards, exploreContext, type Chosen } from '@/features/explore/discoverCards';
import { mayShow } from '@/features/explore/openOnMap';
import { createDemoBackend } from '@/lib/backend/demo';
import { openToPlace } from '@/lib/backend/openPlaces';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };
jest.setTimeout(400_000);
const TODAY = '2027-01-01';
const NOBODY: Chosen = { profile: null, hearts: new Set(), visited: new Map(), hidden: new Set(), friends: new Map(), friendCount: 0, popular: new Set(), signals: new Map(), near: null }; // prettier-ignore
/** What the founder saw under "Spooky", and what else has no business under a feeling. */
const NEVER: Record<string, RegExp> = {
  Spooky: /kitchen|tapa king|ethnobotany|heritage trail|records?$|market|food|temple|book|church|mosque|gallery/i, // prettier-ignore
  Bored: /cemetery|book ?store|copy|wet market|temple/i,
  Stressed: /cemetery|karaoke|arcade/i,
  Chaotic: /cemetery|library|book ?store|museum of art/i,
  Romantic: /cemetery|kopitiam|food centre|mcdonald/i,
};

it('gives every button fifty places that fit, of many sorts, wherever they are', async () => {
  const b = createDemoBackend(() => null);
  const own = await b.places.list();
  const facts = await b.explore.facts();
  const rows = ['open-places', 'open-places-rest'].flatMap((n) => aiPlanner.rowsFromFile(JSON.parse(readFileSync(`public/${n}.json`, 'utf8')) as aiPlanner.OpenPlacesFile)); // prettier-ignore
  const wrong: string[] = [];
  for (const vibe of aiPlanner.VIBE_CHIPS) {
    const read = aiPlanner.readVibe(vibe);
    const cards = exploreCards([...own, ...mayShow(moodRows(rows, read).map(openToPlace), own)], [], facts, TODAY); // prettier-ignore
    const { ctx } = exploreContext(cards, NOBODY, TODAY);
    const js = cards.map((c) => judge(c, ctx));
    for (const town of ['Woodlands', 'Tampines', 'Jurong East', 'Outram Park']) {
      const s = MRT_STATIONS.find((x) => x.name.startsWith(town))!;
      const d = sidequestDeal(js, { wanted: read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []), said: aiPlanner.nameIn(vibe, read), how: read.how, feels: read.feels, cheap: read.cheap, mine: false, today: TODAY, had: new Set<string>(), at: s, random: seededRandom(3) }); // prettier-ignore
      const say = (t: string) => wrong.push(`${vibe}, ${town}: ${t}`);
      const names = d.spots.map((x) => x.judged.card.name);
      if (d.spots.length < Math.min(50, d.total)) say(`only ${d.spots.length} of ${d.total}`);
      // Without cemeteries and war memorials there are fewer scary places, and we say so.
      if (d.total < (/spook/i.test(vibe) ? 30 : 45)) say(`only ${d.total} in all`);
      if (d.spots.some((x) => x.similar || !x.label)) say('one that is only similar');
      if (new Set(d.spots.slice(0, 10).map((x) => x.label)).size < 3) say(`the same sorts first: ${d.spots.slice(0, 10).map((x) => x.label).join()}`); // prettier-ignore
      // Near them, where there are plenty: at least thirty of the fifty.
      const near = d.spots.filter((x) => aiPlanner.distanceKm(s, { lat: x.judged.card.lat!, lng: x.judged.card.lng! }) < 6).length; // prettier-ignore
      if (/^(Chill|Hungry|Need cheering up|Romantic|Rainy day)$/.test(vibe) && near < 30)
        say(`only ${near} near`);
      const bad = names.filter((n) => NEVER[vibe]?.test(n));
      if (bad.length) say(bad.join('; '));
      // "50 more" only ever adds.
      const more = sidequestDeal(js, { wanted: [], said: '', how: 'feeling', feels: read.feels, cheap: read.cheap, mine: false, today: TODAY, had: new Set<string>(), at: s, batches: 2, random: seededRandom(3) }); // prettier-ignore
      if (names.some((n, i) => more.spots[i]?.judged.card.name !== n)) say('50 more moved them');
    }
  }
  expect(wrong).toEqual([]);
});
