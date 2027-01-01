/**
 * Every activity people type, checked on the real list of places (ADR-072): the search must bring
 * different kinds of the right thing, and a plan must hold the thing asked for or say it has none.
 */
import {
  ACTIVITIES,
  activityOf,
  INTERESTS_WITHOUT_ACTIVITY,
  isSharp,
  judge,
  laneFor,
  manyActivities,
  discoverTab,
  nicheOf,
  searchCards,
  sharpOf,
} from '@kaki/shared';

import { createDemoBackend } from '@/lib/backend/demo';

import { exploreCards, exploreContext, type Chosen } from './discoverCards';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };
// It searches 13,000 places over a hundred times: five seconds a test is tight on a busy machine.
jest.setTimeout(30_000);
const TODAY = '2026-12-25';
const file = JSON.parse(readFileSync('public/open-places.json', 'utf8')) as unknown;
globalThis.fetch = (async () => ({ ok: true, json: async () => file })) as never;
const NOBODY: Chosen = { profile: null, hearts: new Set(), visited: new Map(), hidden: new Set(), friends: new Map(), friendCount: 0, popular: new Set(), signals: new Map(), near: null }; // prettier-ignore
const b = createDemoBackend(() => null);

async function search(words: string) {
  const ours = await b.places.list();
  const had = new Set(ours.map((p) => p.id));
  const more = (await b.places.searchOpen(words)).filter((p) => !had.has(p.id));
  const cards = exploreCards([...ours, ...more], await b.listings.list(), await b.explore.facts(), TODAY); // prettier-ignore
  const { ctx } = exploreContext(cards, NOBODY, TODAY);
  return searchCards(cards.map((c) => judge(c, ctx)), words, TODAY); // prettier-ignore
}
const names = (js: { card: { name: string } }[], n = 5) => js.slice(0, n).map((j) => j.card.name);

it('gives every interest an activity, and every activity its own name', () => {
  expect(INTERESTS_WITHOUT_ACTIVITY).toEqual([]);
  for (const a of ACTIVITIES) expect([a.label, activityOf(a.label)?.activity.key]).toEqual([a.label, a.key]); // prettier-ignore
});

/** How people really type it, and which activity that is. */
const TYPED: Record<string, string> = {
  running: 'runs|go for a run|morning run|jogging|running routes|run club|parkrun',
  gym: 'gym|gyming|working out|workout|a gym|crossfit',
  climbing: 'bouldering|rock climbing|go climbing',
  boxing: 'boxing|muay thai|kickboxing',
  skating: 'ice skating|skateboarding|rollerblading|skate',
  watersports: 'kayaking|sup|wakeboarding|water sports|dragon boat',
  hiking: 'hike|hikes|hiking|nature walk|go hiking with friends',
  walks: 'a walk|night walk|evening walk|park connector',
  cycling: 'cycling|cycling club|bike ride|night cycling|biking',
  beach: 'a beach|beach day|the beach|go to the beach',
  cafes: 'cafe hopping|cafe-hopping|cafes|nice cafes|aesthetic cafe|i want to go cafe hopping',
  desserts: 'dessert|ice cream|bingsu|gelato',
  supper: 'supper|late night food',
  hawker: 'hawker food|cheap eats|street food|local food',
  markets: 'night market|pasar malam|flea market|farmers market',
  pottery: 'pottery|pottery class|clay',
  art: 'art jamming|painting|calligraphy',
  photography: 'photo spots|photography|instagrammable places|photobooth',
  museums: 'museum|museums',
  galleries: 'art gallery|exhibitions',
  thrifting: 'thrifting|thrift shopping|vintage',
  exploring: 'hidden gems|something different|bored|explore',
  quiet: 'people watching|lepak|somewhere quiet|chill',
  live_music: 'gigs|live music|concerts',
  board_games: 'board games|board game night|jigsaw puzzles|uno',
  games: 'games|something to play|quiz night',
  video_games: 'gaming|video games|lan gaming|valorant|minecraft|mario kart',
  chess: 'chess|chess club|chess clubs|xiangqi|weiqi|go club',
  mahjong: 'mahjong|mah jong',
  pokemon: 'pokemon|pokémon|pokemon cards|pokemon tcg|pokemon go|pokemon center',
  trading_cards: 'trading cards|card games|tcg|magic the gathering|yu-gi-oh|one piece cards',
  dnd: 'dnd|d&d|dungeons and dragons|role playing games',
  book_clubs: 'book club|book clubs|silent book club|reading club',
  team_sports: 'netball|floorball|touch rugby|cricket|softball|dodgeball|hockey',
  gymnastics: 'gymnastics|cheerleading',
  meditation: 'meditation|sound bath|breathwork',
  movies: 'movie|watch a movie|cinema',
  studying: 'study|study spots|library|mugging',
  volunteering: 'volunteer|beach cleanup|clean up',
  meet_people: 'date ideas|first date|meet new people',
  wellness: 'spa|massage|onsen|sauna',
  karaoke: 'karaoke|ktv',
  fishing: 'prawning|fishing',
};
it('understands how people type it', () => {
  for (const [key, all] of Object.entries(TYPED))
    for (const w of all.split('|')) expect([w, activityOf(w)?.activity.key]).toEqual([w, key]);
  expect(activityOf('cafe hopping in tiong bahru')).toMatchObject({
    activity: { key: 'cafes' },
    where: 'tiong bahru',
  });
  for (const w of ['Maxwell Food Centre', 'Tiong Bahru', 'laksa', 'qwertyuiop'])
    expect([w, activityOf(w)?.activity.key]).toEqual([w, undefined]);
});

/** Hobbies people name (2026-12-25): none may fall through to a plain name search. */
const HOBBIES =
  'cycling|bike|biking|cycling club|night cycling|gyming|gym|working out|lifting|calisthenics|street workout|gaming|video games|pc gaming|lan|lan gaming|valorant|league of legends|mobile legends|minecraft|roblox|fifa|smash bros|mario kart|console games|retro games|esports|book club|book clubs|silent book club|reading club|chess|chess club|chess clubs|xiangqi|chinese chess|go club|weiqi|mahjong|uno|pokemon|pokemon cards|pokemon go|pokemon tcg|tcg|trading cards|card games|magic the gathering|yugioh|yu-gi-oh|one piece cards|dnd|dungeons and dragons|warhammer|board games|jigsaw puzzles|rubiks cube|run club|running club|parkrun|walking club|hiking club|bird watching|birding|gardening|community gardening|plants|terrarium|astronomy|stargazing|coding|hackathon|programming|robotics|3d printing|electronics|debate|toastmasters|public speaking|language exchange|learn korean|learn spanish|sign language|investing|entrepreneurship|networking|ultimate frisbee|frisbee|floorball|netball|futsal|football|soccer|basketball|touch rugby|softball|baseball|cricket|squash|padel|pickleball|badminton|table tennis|tennis|volleyball|beach volleyball|captains ball|dodgeball|spikeball|gymnastics|cheerleading|fencing|archery|shooting|paintball|airsoft|bowling|billiards|pool|snooker|darts|golf|skateboarding|roller skating|ice skating|ice hockey|parkour|surfing|sailing|kayaking|dragon boating|rowing|swimming|diving|freediving|snorkelling|fishing|prawning|camping|kite flying|drones|rc cars|model trains|lego|gunpla|figurines|cosplay|anime|manga|drawing|sketching|urban sketching|painting|calligraphy|pottery|sewing|crochet|knitting|embroidery|jewellery making|candle making|leathercraft|woodworking|origami|scrapbooking|journaling|photography|film photography|videography|film making|singing|choir|karaoke|busking|guitar|piano|drums|jamming|jam session|dj|music production|concerts|gigs|jazz|dance|kpop dance|salsa|ballet|street dance|line dancing|zumba|yoga|pilates|meditation|sound bath|breathwork|ice bath|sauna|spa|massage|baking|cooking|coffee brewing|latte art|tea appreciation|bubble tea|matcha|cafe hopping|food hunting|ice cream|picnic|bbq|barbecue|movies|movie marathon|theatre|musicals|stand up comedy|improv|magic show|museums|art jamming|galleries|thrifting|sneakers|shopping|window shopping|nail art|makeup|haircut|cats|dogs|dog walking|horse riding|zoo|aquarium|farm visit|volunteering|beach cleanup|tutoring kids|elderly visits|temple visits|church|studying|study with me|coworking|people watching|train rides|bus rides|plane spotting|abandoned places|ghost hunting|escape room|murder mystery|werewolf|quiz night|pub quiz|trivia|speed friending|make friends|arcade|claw machines|bumper cars|go kart|sim racing|laser tag|vr|bouncy castle|trampoline|water park|theme park|roller coasters|bungee|skydiving|zipline|rock climbing|muay thai|boxing|bjj|judo|taekwondo|silat|wushu|kendo|capoeira|self defence|tai chi|qigong|tchoukball|lawn bowls|petanque|triathlon|marathon|obstacle course|spartan race|crossfit|hyrox|spin class|water polo|synchronised swimming|canoe polo|wakeboarding|vinyl|record digging|stamp collecting|coin collecting|antiques|flea market|pasar malam|night market|poetry|creative writing|podcasting|content creation|tiktok dance|history tours|heritage trails|ghost tours|architecture|street art|murals|science|physics|maths|philosophy|mun|model un|politics|current affairs|religion|bible study';
it('knows every hobby on the list', () => {
  expect(HOBBIES.split('|').filter((w) => !activityOf(w))).toEqual([]);
});
it.each([
  ['chess clubs', /chess|Kreta Ayer/i, 4],
  ['book clubs', /book club/i, 3],
  ['pokemon', /pok[eé]mon/i, 2],
  ['magic the gathering', /ogre|games haven|dueller|agora|tcg|hobby point/i, 3],
  ['dnd', /dragons|dungeon/i, 1],
  ['gaming', /gaming|esport|cyber/i, 1],
  ['cycling', /park|ubin|brompton|bike|bicycle|cycl|gardens|barrage/i, 3],
] as const)('brings real %s first', async (words, right, n) => {
  const top = names(await search(words), n);
  expect(top.length).toBe(n);
  for (const name of top) expect(name).toMatch(right);
});

it('never takes a cash machine for a hangout', () => {
  const atm = { kind: 'place' as const, name: 'UOB ATM - Katong Shopping Centre', kinds: ['internet_cafe'], openData: true, placeKind: null, niche: null }; // prettier-ignore
  expect(ACTIVITIES.filter((a) => laneFor(a, atm)).map((a) => a.key)).toEqual([]);
});

const CORNER = /starbucks|toast box|ya kun|breadtalk|anytime fitness|fitness corner|fairprice/i;
it.each(ACTIVITIES.map((a) => [a.label, a] as const))('Explore: %s', async (label, a) => {
  const found = await search(label);
  expect(found.length).toBeGreaterThanOrEqual(2);
  const top = found.slice(0, 8);
  // The first row is the thing itself, each a different place, and none on every corner.
  const real = found.filter((j) => laneFor(a, j.card)?.also === false).length;
  expect(real).toBeGreaterThan(0);
  expect(new Set(top.map((j) => j.card.name)).size).toBe(top.length);
  expect(names(found, 8).filter((n) => CORNER.test(n))).toEqual([]);
  // Different kinds of it, wherever we hold different kinds.
  // What was asked for itself comes first; variety is for the rest of the list (ADR-097).
  for (const j of top.slice(0, Math.min(4, real))) expect([j.card.name, laneFor(a, j.card)?.also]).toEqual([j.card.name, false]); // prettier-ignore
});

it('puts the exact thing first when the words name one', async () => {
  expect(names(await search('ice skating'), 2).join()).toMatch(/Ice World|Skating rink/);
  expect(names(await search('archery'), 3).join()).toMatch(/Archery.*Archery/);
  expect(names(await search('muay thai'), 3).join()).toMatch(/Muay Thai.*Muay Thai/);
  expect(names(await search('tai chi'), 6).join()).not.toMatch(/Chicken|Kitchen|Huo Guo/);
  const area = await search('cafe hopping in tiong bahru');
  expect(area.length).toBeGreaterThan(3);
  expect(area[0]!.card.name).toBe('BookBar at Tiong Bahru');
});

/** These meet on set dates, and no plan day is promised one. */
const NEEDS_A_DATE = ['festivals', 'food_festivals', 'book_clubs', 'dnd'];
it('plans the thing asked for, or says it has none', async () => {
  const wrong: string[] = [];
  for (const a of ACTIVITIES) {
    const r = await b.aiPlanner.generate({ text: '', steps: [{ what: a.label }], date: '2026-12-26' }); // prettier-ignore
    if (r.kind !== 'plan') throw new Error(a.label);
    const stop = r.plan.stops[0];
    if (!stop) {
      if (!NEEDS_A_DATE.includes(a.key)) wrong.push(`${a.label}: nothing`);
      continue;
    }
    const c = stop.candidate;
    // None of it known: the nearest thing, each one labelled, and the plan says so.
    if (c.similar && r.plan.notes?.some((n) => /don.t know any place/i.test(n))) continue;
    if (c.event || stop.kind !== 'activity') continue;
    const card = { kind: 'place' as const, name: c.name, kinds: c.tags ?? [], openData: c.provider !== 'catalogue', placeKind: c.provider === 'catalogue' ? (c.tags?.[0] ?? null) : null, niche: nicheOf({ name: c.name, kinds: c.tags ?? [], category: c.category }) }; // prettier-ignore
    const m = laneFor(a, card);
    if (!m || m.also) wrong.push(`${a.label}: ${c.name}`);
  }
  expect(wrong).toEqual([]);
  for (const what of ['archery', 'ice skating', 'laser tag', 'muay thai', 'squash', 'prawning']) {
    const r = await b.aiPlanner.generate({ text: '', steps: [{ what }], date: '2026-12-26' });
    const c = r.kind === 'plan' ? r.plan.stops[0]?.candidate : null;
    const sharp = sharpOf(what);
    expect([what, !!c && (!sharp || isSharp({ kind: 'place', name: c.name, kinds: c.tags ?? [], openData: true, placeKind: null, niche: null }, null, sharp))]).toEqual([what, true]); // prettier-ignore
  }
}, 120_000);

it('answers several activities at once, taking turns, with nothing twice', async () => {
  const wanted = ['Bowling', 'Pool'].map((w) => activityOf(w)!.activity);
  expect(new Set(wanted.map((a) => a.key)).size).toBe(2);
  const found = (await Promise.all(wanted.map((a) => b.places.searchOpen(a.label)))).flat();
  const all = [...(await b.places.list()), ...found];
  const cards = exploreCards([...new Map(all.map((p) => [p.id, p])).values()], [], new Map(), TODAY); // prettier-ignore
  const { ctx } = exploreContext(cards, NOBODY, TODAY);
  const judged = cards.map((c) => judge(c, ctx));
  const both = manyActivities(judged, wanted, TODAY);
  for (const a of wanted) {
    const one = manyActivities(judged, [a], TODAY);
    expect(one.length).toBeGreaterThan(2);
    expect(both.slice(0, 6).filter((j) => laneFor(a, j.card)).length).toBeGreaterThan(1);
    const keys = new Set(both.map((j) => j.card.key));
    expect(one.every((j) => keys.has(j.card.key))).toBe(true);
  }
  expect(new Set(both.map((j) => j.card.key)).size).toBe(both.length);
  const here = exploreContext(cards, { ...NOBODY, near: { lat: 1.3526, lng: 103.9447, name: 'Tampines' } }, TODAY).ctx; // prettier-ignore
  const close = manyActivities(cards.map((c) => judge(c, here)), wanted, TODAY, true).slice(0, 8).map((j) => j.metres!); // prettier-ignore
  expect(close).toEqual([...close].sort((x, y) => x - y));
});

it('puts what is near first in Near you, everyday places included', async () => {
  const near = { lat: 1.3526, lng: 103.9447, name: 'Tampines' };
  const cafes = (await b.places.searchOpen('cafe')).filter((p) => p.area === 'Tampines');
  expect(cafes.length).toBeGreaterThan(3);
  const cards = exploreCards([...(await b.places.list()), ...cafes], [], new Map(), TODAY);
  const { ctx } = exploreContext(cards, { ...NOBODY, near }, TODAY);
  const far = discoverTab('near', cards.map((c) => judge(c, ctx)), ctx).items.map((j) => j.metres! > 2_500); // prettier-ignore
  expect(far.indexOf(true)).toBeGreaterThan(20);
  expect(far.lastIndexOf(false)).toBeLessThan(far.indexOf(true));
});
