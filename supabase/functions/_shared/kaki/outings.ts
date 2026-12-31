// GENERATED from packages/shared/src/outings.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * outings: a sidequest ready to go (ADR-100). Explore hands back places; this hands back two to four
 * stops that go together: the thing itself first, then something different and somewhere to eat, all a
 * short walk from each other. Every stop is a place we hold, picked by rules, with others behind it to
 * swap in. Nothing is made up when nothing is near: the outing is shorter, or it is not offered.
 */
import { ACTIVITY_BY_KEY, laneFor, mayLead, type Activity } from './activities.ts';
import { brandKey, isCommon, isOver, type Judged, type Spot } from './discover.ts';
import { haversineMetres } from './geo.ts';
import { isOdd } from './wish.ts';

export type Role = 'main' | 'then' | 'bite' | 'sweet';
export type OutingStop<J> = {
  judged: J;
  role: Role;
  /** What it is, in a word or two: "Record shop". */
  what: string;
  minutes: number;
  /** Metres from the stop before it. */
  walk: number;
  /** Others that would do as well here, best first. */
  others: { judged: J; what: string }[];
};
export type Outing<J> = {
  key: string;
  stops: OutingStop<J>[];
  /** Minutes to the first stop and home from the last. Null when nobody said where they set off. */
  there: number | null;
  back: number | null;
};

/**
 * "1h", "90 min", "2 and a half hours", "half day", "till 6pm": minutes, or null. `from` is when they
 * set off, in minutes past midnight, for "till".
 */
export function readHowLong(text: string, from: number): number | null {
  const t = text.toLowerCase().replace(/[’']/g, '').replace(/,/g, '.').replace(/\s+/g, ' ').trim();
  const cap = (n: number) => (n >= 20 && n <= 16 * 60 ? Math.round(n) : null);
  if (/^(?:a |the )?(?:full|whole|entire|all) ?day$|^all day( long)?$|^a day$/.test(t)) return 480;
  if (/half (?:a |of the )?day|^(?:an? |the )?(?:morning|afternoon|evening)$/.test(t)) return 300;
  const till =
    /^(?:un)?till? (\d{1,2})(?:[:.]?(\d{2}))? ?(am|pm)?$|^(?:un)?till? (noon|midnight)$/.exec(t);
  if (till) {
    let h = till[4] ? (till[4] === 'noon' ? 12 : 24) : Number(till[1]);
    if (till[3] === 'pm' && h < 12) h += 12;
    if (till[3] === 'am' && h === 12) h = 24;
    let end = h * 60 + Number(till[2] ?? 0);
    // "Till 6" said at 2pm is 6pm; "till 1am" is tonight.
    if (!till[3] && !till[4] && end <= from && end + 720 > from) end += 720;
    if (end <= from) end += 1440;
    return cap(end - from);
  }
  const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 }; // prettier-ignore
  if (/^half an? (?:hour|hr)$/.test(t)) return 30;
  const m = /^(?:about |around |like |maybe |~ ?)?(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight) ?(?:h|hrs?|hours?)?( and a half| half)?(?: ?(?:h|hrs?|hours?))?(?: ?(?:and )?(\d{1,2}) ?(?:m|mins?|minutes?)?)?$/.exec(t); // prettier-ignore
  const mins = /^(?:about |around |like |maybe |~ ?)?(\d{2,3}) ?(?:m|mins?|minutes?)$/.exec(t);
  if (mins) return cap(Number(mins[1]));
  if (!m) return null;
  const n = WORDS[m[1]!] ?? Number(m[1]);
  // A bare number is hours up to a day of them, and minutes past that.
  if (n > 16) return /h/.test(t) ? null : cap(n);
  return cap((n + (m[2] ? 0.5 : 0)) * 60 + Number(m[3] ?? 0));
}
/** "1 hour", "2 h 30 min". */
export const sayMinutes = (n: number): string => {
  const h = Math.floor(n / 60);
  const m = Math.round(n % 60);
  return !h ? `${m} min` : !m ? `${h} ${h === 1 ? 'hour' : 'hours'}` : `${h} h ${m} min`;
};

const of = (keys: string) => keys.split(' ').flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []);
/** Something to do between: short, walk in, no booking. */
const THEN = of('vinyl thrifting reading galleries arcades museums board_games murals heritage gardens markets sunset models anime crafts photography architecture video_games trading_cards walks beach boats civic'); // prettier-ignore
const BITE = of('hawker eating_out cafes brunch tea');
const SWEET = of('desserts cafes tea bubble_tea bakeries');
const FOOD_TOPIC = 'food';
const WALK_IN_NOT =
  /\b(school|academy|class(es)?|supplies|supplier|catering|central kitchen|clinic|repairs?|printing|office|canteen|staff|international|management|consult\w*|express|vending|logistics|copy|photocopy\w*|prints?|mobile|telecom|hour glass|rolex|watch(es)?|jewel(s|ler\w*|lery)|optical|spectacle|laundry|salon|allotment|fitness corner|hotel|church|mosque|masjid|cathedral|surau|chapel service)\b/;
const SWEETS = /dessert|ice_cream|gelato|cafe|bakery|tea|frozen_yogurt|chocolatier|coffee_roastery/;
const BROWSE =
  /book|vinyl|record|music_and_dvd|museum|gallery|second_hand|antique|flea|arcade|comic|street_art|monument|sculpture|botanical|nature_reserve/;
const CHAINS =
  /\b(starbucks|toast ?box|ya ?kun|mc ?donald|mccafe|kfc|burger king|subway|breadtalk|old chang kee|coffee bean|7.?eleven|cheers|fairprice|mr ?bean|jollibean|popeyes|texas chicken|pizza hut|domino|gong cha|koi|liho|each a cup|mos burger|yoshinoya|kopitiam|koufu|toastbox|lego|toys.?r.?us|daiso|miniso|popular bookstore|times bookstores?|smiggle|typo|challenger|cash converters)\b/;

export type OutingRules<J> = {
  /** How long they have, door to door when we know their door. */
  minutes: number;
  /** The trip to or from a place for whoever has the longest one, or null when nobody said. */
  trip: ((j: J) => number) | null;
  wanted: readonly Activity[];
  /** What is round a place, from everything we hold. */
  around: (j: J) => readonly J[];
  /** The switches they set: cheap, indoors, not in a mall. */
  fits: (j: J) => boolean;
  today: string;
  /** Shown already, by card key: another go is another set. */
  had: ReadonlySet<string>;
  random: () => number;
  count?: number;
};
/** How many stops fit in the time that is left after the travelling. */
export const stopsFor = (minutes: number) =>
  minutes < 75 ? 1 : minutes < 165 ? 2 : minutes < 285 ? 3 : minutes < 420 ? 4 : 5;
/** Less than this at the place is not worth the trip. */
const LEAST = 30;
/** As far as anyone walks between two stops, and as far as we look when there is nothing closer. */
const WALK = 900;
const FURTHER = 1500;

const point = (j: Judged) => ({ lat: j.card.lat!, lng: j.card.lng! });
const isFood = (j: Judged, wanted: readonly Activity[]) =>
  /restaurant|cafe|coffee|bakery|dessert|food|eatery|tea_room|ice_cream|gelato/.test((j.card.kinds ?? []).join(' ')) || // prettier-ignore
  /^(cafe|restaurant|hawker|dessert)$/.test(j.card.placeKind ?? '') ||
  (j.card.topic === FOOD_TOPIC && !wanted.some((a) => a.topic !== 'food' && laneFor(a, j.card)?.also === false)); // prettier-ignore
export const kindOf = (j: Judged, lane?: string | null): string => {
  const own = j.card.openData ? j.card.kinds?.at(-1)?.replace(/_/g, ' ') : null;
  const s = (lane && lane.length > 4 ? lane : null) ?? j.lane ?? j.card.niche?.label ?? own ?? j.card.placeKind?.replace(/_/g, ' ') ?? 'sight'; // prettier-ignore
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Two to four stops round each of the best answers, no two outings alike. */
export function makeOutings<J extends Judged>(
  spots: readonly Spot<J>[],
  r: OutingRules<J>,
): Outing<J>[] {
  const count = r.count ?? 3;
  const real = spots.filter((s) => !s.similar);
  const pool = (real.length ? real : spots).filter((s) => !r.had.has(s.judged.card.key) && s.judged.card.lat != null && leftFor(s.judged, r) >= LEAST).slice(0, 24); // prettier-ignore
  const out: Outing<J>[] = [];
  const used = new Set<string>(r.had);
  const brands = new Set<string>();
  const sorts = new Set<string>();
  const sortOf = (j: J) => r.wanted.map((a) => laneFor(a, j.card)).find((m) => m && !m.also)?.label ?? kindOf(j); // prettier-ignore
  // One of each sort first; when there is one sort, simply the best three.
  // And whole days before thin ones, as long as there are enough of them.
  for (const [strict, full] of [
    [true, true],
    [false, true],
    [true, false],
    [false, false],
  ] as const)
    // prettier-ignore
    for (const { judged: j } of pool) {
      if (out.length >= count) return out;
      const b = brandKey(j.card.name);
      if (j.card.openData && WALK_IN_NOT.test(j.card.name.toLowerCase()) && r.wanted.length > 3) continue;
      if (used.has(j.card.key) || brands.has(b) || (strict && sorts.has(sortOf(j)))) continue;
      const o = outing(j, sortOf(j), r, used, brands);
      if (!o || (full && o.stops.length < stopsFor(leftFor(j, r)))) continue;
      out.push(o);
      sorts.add(sortOf(j));
      for (const s of o.stops) {
        used.add(s.judged.card.key);
        brands.add(brandKey(s.judged.card.name));
      }
    }
  return out;
}

function outing<J extends Judged>(
  main: J,
  what: string,
  r: OutingRules<J>,
  used: ReadonlySet<string>,
  brands: ReadonlySet<string>,
): Outing<J> | null {
  const food = isFood(main, r.wanted);
  const left = leftFor(main, r);
  if (left < LEAST) return null;
  const n = stopsFor(left);
  const roles: Role[] = food ? (['then', 'sweet', 'then', 'then'] as Role[]).slice(0, n - 1) : n < 2 ? [] : [...Array<Role>(n - 2).fill('then'), 'bite']; // prettier-ignore
  const near = r.around(main).flatMap((j) => {
    const c = j.card;
    if (c.kind !== 'place' || c.lat == null || c.lng == null || used.has(c.key) || c.key === main.card.key) return []; // prettier-ignore
    if (c.placeKind === 'allotment' || /allotment|fitness corner/i.test(c.name)) return [];
    if (c.unsure || isOver(c, r.today) || isOdd(c.name, c.kinds) || !mayLead(c.name, c.kinds) || !r.fits(j)) return []; // prettier-ignore
    if ((c.openData && WALK_IN_NOT.test(c.name.toLowerCase())) || CHAINS.test(c.name.toLowerCase()))
      return [];
    const m = haversineMetres(point(main), point(j));
    return m > FURTHER * 1.4 || m < 5 ? [] : [{ j, m, luck: r.random() }];
  });
  const stops: OutingStop<J>[] = [{ judged: main, role: 'main', what, minutes: 0, walk: 0, others: [] }]; // prettier-ignore
  const had = new Set([...brands, brandKey(main.card.name)]);
  const lanes = new Set([what]);
  for (const role of roles) {
    const last = stops.at(-1)!.judged;
    const list = role === 'then' ? THEN : role === 'sweet' ? SWEET : BITE;
    const ranked = near
      .flatMap(({ j, luck }) => {
        if (had.has(brandKey(j.card.name))) return [];
        if ((role === 'then') === isFood(j, [])) return [];
        // A shop is worth stopping at only when it is a shop somebody would browse.
        if (role === 'then' && j.card.openData && !j.card.niche && !BROWSE.test((j.card.kinds ?? []).join(' '))) return []; // prettier-ignore
        if (role === 'sweet' && !SWEETS.test(`${(j.card.kinds ?? []).join(' ')} ${j.card.niche?.key ?? ''}`)) return []; // prettier-ignore
        if (role === 'sweet' && /food ?(court|cent)|eating house|coffee ?(shop|house)|kopi|market/i.test(j.card.name)) return []; // prettier-ignore
        let lane: string | null = null;
        let own = false;
        // What fits the mood comes before what merely fits the gap.
        for (const [k, a] of [...(role === 'then' ? r.wanted : []), ...list].entries()) {
          const m = laneFor(a, j.card);
          if (!m || m.also || !m.fair) continue;
          lane = m.label;
          own = role === 'then' && k < r.wanted.length;
          break;
        }
        if (!lane || (role === 'then' && lanes.has(lane))) return [];
        const m = haversineMetres(point(last), point(j));
        if (m > FURTHER) return [];
        const worth = (j.card.photo ? 14 : 0) + (j.card.facts?.why ? 14 : 0) + (j.card.niche ? 16 : 0) + (isCommon(j.card) ? 0 : 10) + (j.card.openData ? (j.card.sure ? 6 : 0) : 12) + (own ? 14 : 0); // prettier-ignore
        return [{ judged: j, what: kindOf(j, role === 'then' ? lane : j.card.openData ? null : lane), lane, m, score: worth - m / 28 + luck * 10 }]; // prettier-ignore
      })
      .sort((a, b) => b.score - a.score);
    const close = ranked.filter((x) => x.m <= WALK);
    const [first, ...rest] = close.length ? close : ranked;
    if (!first) continue;
    stops.push({ judged: first.judged, role, what: first.what, minutes: 0, walk: Math.round(first.m), others: rest.slice(0, 8).map(({ judged, what: w }) => ({ judged, what: w })) }); // prettier-ignore
    had.add(brandKey(first.judged.card.name));
    lanes.add(first.lane);
  }
  // On its own it is a place, not an outing: Explore is for those.
  if (stops.length < 2 && n > 1) return null;
  return settle({ key: main.card.key, stops, there: null, back: null }, r);
}
type Times<J> = Pick<OutingRules<J>, 'minutes' | 'trip'>;
const leftFor = <J extends Judged>(j: J, r: Times<J>) => r.minutes - (r.trip ? 2 * r.trip(j) : 0);
function settle<J extends Judged>(o: Outing<J>, r: Times<J>): Outing<J> {
  const there = r.trip ? r.trip(o.stops[0]!.judged) : null;
  const back = r.trip ? r.trip(o.stops.at(-1)!.judged) : null;
  return { ...o, there, back, stops: timed(o.stops, r.minutes - (there ?? 0) - (back ?? 0)) };
}

/** The time they have, shared out: most of it for the reason they came, less the walking. */
export function timed<J>(stops: OutingStop<J>[], minutes: number): OutingStop<J>[] {
  const walking = stops.reduce((n, s) => n + s.walk / 70, 0);
  const left = Math.max(stops.length * 25, minutes - walking);
  const share = (s: OutingStop<J>) => (s.role === 'main' ? 1.5 : 1);
  const all = stops.reduce((n, s) => n + share(s), 0);
  return stops.map((s) => ({ ...s, minutes: Math.min(s.role === 'main' ? 150 : 90, Math.max(20, Math.round((left * share(s)) / all / 5) * 5)) })); // prettier-ignore
}

/** Another one in its place, the one it had going to the back of the line. */
export function swapStop<J extends Judged>(o: Outing<J>, at: number, r: Times<J>): Outing<J> {
  const s = o.stops[at];
  const next = s?.others[0];
  if (!s || !next) return o;
  const stops = o.stops.map(
    (x, i) =>
    i === at ? { ...x, judged: next.judged, what: next.what, others: [...x.others.slice(1), { judged: x.judged, what: x.what }] } : x, // prettier-ignore
  );
  const walked = stops.map((x, i) => (i ? { ...x, walk: Math.round(haversineMetres(point(stops[i - 1]!.judged), point(x.judged))) } : x)); // prettier-ignore
  return settle({ ...o, stops: walked }, r);
}
