// GENERATED from packages/shared/src/aiplanner/deck.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * deck: one stop's places as cards to swipe (ADR-073). Every card already met the stop's rules, and
 * all of them came with the plan, so a swipe costs no search. This only puts them in order: near what
 * was just chosen, fair to everyone coming, more like the ones they said yes to and less like the
 * ones they said no to.
 */
import { distanceKm } from './time.ts';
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

/** Best first. The planner's own order leads; the rest moves a card a few places, never off. */
export function orderDeck(cards: readonly Candidate[], ctx: DeckContext): Candidate[] {
  const score = new Map(
    cards.map((c, i) => {
      const tags = telling(c);
      let s = -i;
      if (!ctx.placeAsked) {
        if (ctx.after) s -= Math.min(40, Math.max(0, distanceKm(ctx.after, c) - 1) * 4);
        else if (ctx.from?.length) {
          const km = ctx.from.map((p) => distanceKm(p, c));
          // The longest journey counts as much as the usual one: nobody is left with all the travel.
          const mean = km.reduce((a, b) => a + b, 0) / km.length;
          s -= Math.min(40, (mean + Math.max(...km)) * 0.9);
        }
      }
      s += Math.min(8, 4 * share(tags, ctx.yes ?? []));
      s -= Math.min(16, 5 * share(tags, ctx.no ?? []));
      s += 4 * suits(c, ctx.people ?? []).length;
      return [c.id, s] as const;
    }),
  );
  return [...cards].sort((a, b) => score.get(b.id)! - score.get(a.id)! || a.id.localeCompare(b.id));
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
