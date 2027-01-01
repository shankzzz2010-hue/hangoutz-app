// GENERATED from packages/shared/src/aiplanner/deck.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * deck: one stop's places as cards to swipe (ADR-073). Every card already met the stop's rules, and
 * all of them came with the plan, so a swipe costs no search. This only puts them in order: near what
 * was just chosen, fair to everyone coming, more like the ones they said yes to and less like the
 * ones they said no to.
 */
import { meets, needScore, underRoof, type NeedKey } from '../facilities.ts';
import { batchSize, nearFirst } from '../near.ts';
import { headFirst } from '../trust.ts';
import { middleOf } from './meet.ts';
import { MRT_STATIONS } from '../mrtStations.ts';
import { nearestStation } from '../geo.ts';
import { distanceKm } from './time.ts';
import { straightLine } from './travel.ts';
import type { Candidate, Slot, Stop } from './types.ts';

export type Point = { lat: number; lng: number };
export type Swipe = { stopId: string; candidateId: string; yes: boolean };

/** What someone coming along is into: used for this plan only, on the device. */
export const LIKES = [
  { key: 'cafes', label: 'Cafes', fits: /cafe|coffee|tea|bakery|dessert/ },
  { key: 'local', label: 'Local food', fits: /hawker|food_court|chinese|malay|indian|local|singaporean/ },
  { key: 'asian', label: 'Japanese & Korean', fits: /korean|japanese|ramen|sushi|izakaya/ },
  { key: 'western', label: 'Western food', fits: /western|italian|american|burger|hamburger|pizza|steak|french/ },
  { key: 'halal', label: 'Halal or Muslim food', fits: /halal|malay|middle_eastern|turkish/ },
  { key: 'nature', label: 'Nature', fits: /park|garden|nature|beach|trail|reservoir|hiking/ },
  { key: 'arty', label: 'Arty things', fits: /museum|gallery|art|craft|pottery|theat/ },
  { key: 'active', label: 'Active things', fits: /sport|gym|climb|swim|court|stadium|fitness|skat|bowl/ },
  { key: 'games', label: 'Games', fits: /game|arcade|escape|karaoke|cinema|amusement/ },
  { key: 'shops', label: 'Shopping', fits: /shop|store|mall|market/ },
] as const; // prettier-ignore
export type LikeKey = (typeof LIKES)[number]['key'];

const tagsOf = (c: Candidate) => [...new Set([c.category, ...c.cuisine, ...(c.tags ?? [])])];
/** Said about nearly every place, so they teach nothing. */
const COMMON = /^(other|activity|restaurant|food|establishment|point_of_interest|store|cafe)$/;
const telling = (c: Candidate) => tagsOf(c).filter((t) => !COMMON.test(t));

/** Everyone in the group this place suits, by index into `people`. */
export const suits = (
  c: Candidate,
  people: ReadonlyArray<{ likes: readonly string[] }>,
): number[] => {
  const words = [...tagsOf(c), c.name.toLowerCase()].join(' ');
  return people.flatMap((p, i) =>
    LIKES.some((l) => p.likes.includes(l.key) && l.fits.test(words)) ? [i] : [],
  );
};

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** A big park has several pins; a chain's outlets are never this close. */
const SAME_KM = (c: Candidate) => (c.category === 'park' ? 1.5 : 0.4);

/** The cards of one stop: the planner's own pick and every other place that fits. */
export function cardsOf(stop: Pick<Stop, 'candidate' | 'alternatives'>): Candidate[] {
  const out: Candidate[] = [];
  for (const c of [stop.candidate, ...stop.alternatives])
    // One place that two sources know is one card.
    if (
      !out.some(
        (o) => o.id === c.id || (plain(o.name) === plain(c.name) && distanceKm(o, c) < SAME_KM(c)),
      )
    )
      out.push(c);
  return out;
}

/** They named the exact place, and that is what was found: nothing to swipe for. */
export const isSettled = (
  stop: Pick<Stop, 'candidate' | 'alternatives'>,
  slot: Slot | null,
): boolean =>
  !!slot &&
  (plain(slot.title ?? slot.venue ?? '') === plain(stop.candidate.name) && !!slot.container
    ? true
    : cardsOf(stop).length === 1 && (!!slot.container || !!slot.venue));

/** About fifteen minutes on foot. */
export const WALK_KM = 1.2;

export type DeckContext = {
  /** The place chosen just before this one, which the next should be close to. */
  after?: Point | null;
  /** Where everybody sets off from, when known. */
  from?: readonly Point[];
  people?: ReadonlyArray<{ likes: readonly string[] }>;
  yes?: readonly Candidate[];
  no?: readonly Candidate[];
  /** Asked for in one named place, so how far that place is does not count. */
  placeAsked?: boolean;
};

const share = (tags: readonly string[], of: readonly Candidate[]) => {
  if (!tags.length || !of.length) return 0;
  const n = of.map((o) => {
    const t = new Set(telling(o));
    return tags.filter((x) => t.has(x)).length / tags.length;
  });
  return n.reduce((a, b) => a + b, 0);
};

const brandOf = (c: Candidate) => c.name.toLowerCase().split(/[^\p{L}\p{N}']+/u).slice(0, 2).join(' '); // prettier-ignore
/**
 * Variety is the point of a long list: a chain's next outlet, or a third place of one sort in a
 * row, waits while something different and nearly as good is there. Nothing is dropped.
 */
function mix(cards: readonly Candidate[], score: ReadonlyMap<string, number>): Candidate[] {
  if (cards.length < 6) return [...cards];
  const left = [...cards];
  const out: Candidate[] = [];
  while (left.length) {
    const best = score.get(left[0]!.id)!;
    const brands = new Set(out.slice(-9).map(brandOf));
    const sorts = out.slice(-2).map((c) => c.lane ?? c.cuisine[0] ?? c.category);
    const same = sorts.length === 2 && sorts[0] === sorts[1] ? sorts[0] : null;
    const i = left
      .slice(0, 14)
      .findIndex(
        (c) =>
          best - score.get(c.id)! <= 14 &&
          !brands.has(brandOf(c)) &&
          (same == null || (c.lane ?? c.cuisine[0] ?? c.category) !== same),
      );
    out.push(...left.splice(Math.max(0, i), 1));
  }
  return out;
}

/** Where near is measured from: the place before, else the middle of everybody, else where they are. */
export const centreOf = (ctx: Pick<DeckContext, 'after' | 'from' | 'placeAsked'>): Point | null =>
  ctx.placeAsked
    ? null
    : (ctx.after ?? (ctx.from && ctx.from.length > 1 ? middleOf(ctx.from) : null) ?? ctx.from?.[0] ?? null); // prettier-ignore

/** How many cards at a time: fifty, or twenty of something rare (ADR-098). */
export const pageOf = (cards: readonly Candidate[]) =>
  // None of the thing itself is as rare as it gets.
  batchSize(cards.filter((c) => !c.similar).length || Math.min(1, cards.length));

/** Best first (ADR-098): the thing itself, closest first, then a little further, then what is like it. */
export function orderDeck(cards: readonly Candidate[], ctx: DeckContext): Candidate[] {
  const at = centreOf(ctx);
  const score = new Map(
    cards.map((c, i) => {
      const tags = telling(c);
      // The planner's order decides when there is nowhere to be near.
      let s = at ? 0 : -i * 0.4;
      // Their note counts for as much as a few kilometres.
      if (c.met) s += needScore(c.met) * 2;
      s += Math.min(8, 4 * share(tags, ctx.yes ?? []));
      s -= Math.min(16, 5 * share(tags, ctx.no ?? []));
      s += 4 * suits(c, ctx.people ?? []).length;
      return [c.id, s] as const;
    }),
  );
  // With friends, what counts is everybody's trip, not the point in the middle (ADR-100).
  const group = !ctx.after && ctx.from && ctx.from.length > 1 ? ctx.from : null;
  const km = (c: Candidate) => (group ? farFor(c, group) / 2 : distanceKm(at!, c));
  const like = cards.filter((c) => c.similar);
  const real = cards.filter((c) => !c.similar);
  if (at)
    return [
      ...nearFirst(real, {
        // Three points are worth a kilometre.
        km: (c) => km(c) - score.get(c.id)! / 3,
        // A name nobody could find, or a place that is hardly the thing, waits for all the others.
        grade: (c) => c.trust ?? 1,
        sort: (c) => String(c.lane ?? c.cuisine[0] ?? c.category),
        brand: brandOf,
        size: pageOf(cards),
      }),
      ...like.sort((a, b) => Number(!!a.unmet) - Number(!!b.unmet) || km(a) - km(b)),
    ];
  const out = real.sort((a, b) => score.get(b.id)! - score.get(a.id)! || a.id.localeCompare(b.id));
  // The first fifth beyond doubt, and what is only similar at the very end (ADR-097).
  return [...headFirst(mix(out, score), (c) => c.trust ?? 0), ...like];
}

export type Why = { key: string; text: string };
export type WhyContext = {
  /** Everyone, "You" first, with where they set off from. */
  from: ReadonlyArray<{ name: string } & Point>;
  after?: ({ name: string } & Point) | null;
  /** The one that is closest to everybody. */
  nearest?: boolean;
  /** Running, a game, the gym: showers and water matter. */
  sport?: boolean;
};
/** How many cards say why, and how many reasons one gives. */
export const WHY_CARDS = 10;
const MAX_WHY = 5;
const SPORT =
  /run|jog|gym|sport|swim|climb|ball|badminton|tennis|cycl|hike|hiking|yoga|skat|boxing|fitness|strength|hiit/;
export const isSport = (slot: Slot | null) => SPORT.test(`${slot?.activity ?? ''} ${(slot?.title ?? '').toLowerCase()}`); // prettier-ignore

/** The distance everybody has to it, as one number: the longest trip counts as much as the usual. */
export const farFor = (c: Point, from: readonly Point[]) => {
  const km = from.map((p) => distanceKm(p, c));
  return km.length ? km.reduce((a, b) => a + b, 0) / km.length + Math.max(...km) : 0;
};

/**
 * Why this card is worth a look (founder, 2026-12-26). How far it is always comes first; the rest is
 * only what we know: what is there, who likes it, whether it is under a roof. Never a guess, and
 * never Google's stars turned into a claim of ours.
 */
export function cardReasons(c: Candidate, ctx: WhyContext): Why[] {
  const out: Why[] = [];
  const add = (key: string, text: string | null | undefined | false) => {
    if (text && !out.some((w) => w.key === key)) out.push({ key, text });
  };
  const trip = (p: Point) => {
    // Close by, count the walk itself: "next door" as a flat ten minutes would hide which is nearer.
    const km = distanceKm(p, c);
    if (km <= WALK_KM)
      return { minutes: Math.max(1, Math.round((km * 1.3 * 60) / 4.8)), walk: true };
    const l = straightLine(p, c, 'public', '');
    return { minutes: l.minutes, walk: l.mode === 'walk' };
  };
  if (ctx.from.length === 1) {
    const t = trip(ctx.from[0]!);
    const how = `${t.minutes} min ${t.walk ? 'walk' : 'by bus or MRT'}`;
    add('near', ctx.nearest ? `Nearest to you: about ${how}` : `About ${how} from you`);
  } else if (ctx.from.length > 1) {
    const each = ctx.from.map((p) => `${p.name} ${trip(p).minutes} min`).join(', ');
    const who = ctx.from.length === 2 ? 'both of you' : 'all of you';
    add('near', ctx.nearest ? `Nearest to ${who}: ${each}` : `Your trips: ${each}`);
  }
  if (ctx.after) {
    const t = trip(ctx.after);
    const how = `${t.minutes} min ${t.walk ? 'walk' : 'by bus or MRT'}`;
    if (ctx.nearest && !ctx.from.length) add('after', `Closest to ${ctx.after.name}: ${how}`);
    add('after', `${t.minutes} min ${t.walk ? 'walk' : 'by bus or MRT'} from ${ctx.after.name}`);
  }
  if (!out.length) {
    const s = nearestStation(c, MRT_STATIONS);
    const min = s ? Math.max(1, Math.round((s.metres * 1.3) / 75)) : 99;
    add('near', min <= 20 && `About ${min} min walk from ${s!.station.name} MRT`);
  }
  for (const m of c.met ?? []) if (m.state === 'yes' || m.state === 'near') add(m.key, m.text);
  const { friends = 0, people = 0 } = c.likes ?? {};
  add('friends', friends > 0 && `${friends} ${friends === 1 ? 'friend likes' : 'friends like'} it`);
  add('people', people >= 3 && `Liked by ${people} people on Hangoutz`);
  // Google's own words about it, named as Google's. No score or order of ours reads them.
  add('google', (c.rating ?? 0) >= 4.4 && (c.reviews ?? 0) >= 200 && `Heavily liked: ★ ${c.rating!.toFixed(1)} from ${c.reviews!.toLocaleString('en-SG')} people on Google Maps`); // prettier-ignore
  add('known', c.pick && c.about && c.about.length <= 90 ? c.about.replace(/\.$/, '') : null);
  if (ctx.sport)
    for (const m of meets(c, ['shower', 'water'] satisfies NeedKey[]))
      if (m.state === 'yes' || m.state === 'near') add(m.key, m.text);
  const roof = underRoof(c);
  add(
    roof ? 'indoor' : 'outdoor',
    roof == null ? null : roof ? 'Indoors, so rain is no problem' : 'Outdoors',
  );
  add('free', c.cost?.max === 0 && 'Free');
  add('late', !!c.hours && c.hours.open !== c.hours.close && (c.hours.close >= '22:30' || c.hours.close < '05:00') && 'Open late'); // prettier-ignore
  return out.slice(0, MAX_WHY);
}

/** Nothing left within easy reach of the last choice: time to look again round there. */
export const FAR_KM = 6;
export const needsMore = (left: readonly Candidate[], ctx: DeckContext): boolean =>
  left.length === 0 ||
  (!ctx.placeAsked && !!ctx.after && left.every((c) => distanceKm(ctx.after!, c) > FAR_KM));

/** Fills in what was started: "jur" becomes "Jurong East". Null when nothing starts that way, or it is finished. */
export function completeWhere(typed: string, names: readonly string[]): string | null {
  const q = typed.trimStart().toLowerCase();
  if (q.length < 2) return null;
  // "Tampines" is a place already: do not talk anyone into "Tampines 1".
  if (names.some((n) => n.toLowerCase() === q.trimEnd())) return null;
  const hit = names
    .filter((n) => n.toLowerCase().startsWith(q) && n.length > q.length)
    .sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  return hit ?? null;
}
/** What an empty "Where" means, and what Tab writes into it. */
export const NEAR_THE_REST = 'Near the rest';
/** The first thing in a day has no rest to be near yet, so it starts from where you are. */
export const NEAR_ME = 'Near me';
export const isNearMe = (s: string) => /^\s*(?:near|around|close to)\s+(?:me|us|here)\s*$/i.test(s);
export const isNearTheRest = (s: string) =>
  /^\s*(near|close to|around)\s+(the\s+)?(rest|others?|everyone|us)\s*$/i.test(s);
