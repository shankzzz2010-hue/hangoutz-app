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
export type Outing<J> = { key: string; stops: OutingStop<J>[] };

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
  /** How long they have. */
  hours: number;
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
export const stopsFor = (hours: number) => (hours < 3 ? 2 : hours < 5 ? 3 : 4);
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
  const pool = (real.length ? real : spots).filter((s) => !r.had.has(s.judged.card.key) && s.judged.card.lat != null).slice(0, 24); // prettier-ignore
  const out: Outing<J>[] = [];
  const used = new Set<string>(r.had);
  const brands = new Set<string>();
  const sorts = new Set<string>();
  const sortOf = (j: J) => r.wanted.map((a) => laneFor(a, j.card)).find((m) => m && !m.also)?.label ?? kindOf(j); // prettier-ignore
  // One of each sort first; when there is one sort, simply the best three.
  // And whole days before thin ones, as long as there are enough of them.
  const need = stopsFor(r.hours);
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
      if (!o || (full && o.stops.length < need)) continue;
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
  const n = stopsFor(r.hours);
  const roles: Role[] = food ? (['then', 'sweet', 'then'] as Role[]).slice(0, n - 1) : [...Array<Role>(n - 2).fill('then'), 'bite']; // prettier-ignore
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
  if (stops.length < 2) return null;
  return { key: main.card.key, stops: timed(stops, r.hours) };
}

/** The time they have, shared out: most of it for the reason they came, less the walking. */
export function timed<J>(stops: OutingStop<J>[], hours: number): OutingStop<J>[] {
  const walking = stops.reduce((n, s) => n + s.walk / 70, 0);
  const left = Math.max(stops.length * 30, hours * 60 - walking);
  const share = (s: OutingStop<J>) => (s.role === 'main' ? 1.5 : 1);
  const all = stops.reduce((n, s) => n + share(s), 0);
  return stops.map((s) => ({ ...s, minutes: Math.min(s.role === 'main' ? 120 : 75, Math.max(30, Math.round((left * share(s)) / all / 5) * 5)) })); // prettier-ignore
}

/** Another one in its place, the one it had going to the back of the line. */
export function swapStop<J extends Judged>(o: Outing<J>, at: number, hours: number): Outing<J> {
  const s = o.stops[at];
  const next = s?.others[0];
  if (!s || !next) return o;
  const stops = o.stops.map(
    (x, i) =>
    i === at ? { ...x, judged: next.judged, what: next.what, others: [...x.others.slice(1), { judged: x.judged, what: x.what }] } : x, // prettier-ignore
  );
  const walked = stops.map((x, i) => (i ? { ...x, walk: Math.round(haversineMetres(point(stops[i - 1]!.judged), point(x.judged))) } : x)); // prettier-ignore
  return { ...o, stops: timed(walked, hours) };
}
