// GENERATED from packages/shared/src/interestPicks.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * "Based on your interests": real places and events that are about something a person likes, each
 * with the reason. A match needs proof: a place kind that is always about the interest, or its own
 * name or description saying so. No proof, no card: we never pad.
 */
import { activityForInterest, laneFor, type LaneCard } from './activities.ts';
import { topicOf } from './explore.ts';
import { interestTopics } from './interestTopics.ts';
import { interestByKey, linkedInterests } from './interests.ts';

export type PickItem = {
  id: string;
  name: string;
  description?: string | null;
  /** A place's stored kind. Events have none. */
  kind?: string | null;
  area?: string | null;
  hasPhoto?: boolean;
  /** One of many alike (a library, a park): the odder ones go first. */
  everyday?: boolean;
  /** What it proves it is about, and how rarely people have tried it (NICHES). */
  niche?: { interests: readonly string[]; cool: number } | null;
  /** The Explore card, when this is one: then the interest's activity can answer too (ADR-072). */
  card?: LaneCard;
};
export type InterestPick<T extends PickItem> = {
  item: T;
  /** An interest key, or the words someone typed themselves. */
  because: string;
  typed: boolean;
  strength: number;
  direct: boolean;
};

const plain = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
const says = (text: string, phrase: string) =>
  text.includes(` ${phrase} `) || text.includes(` ${phrase}s `);

/** What the open data calls a cuisine, for interests that are exactly that. */
export const CUISINE: Readonly<Record<string, RegExp>> = {
  korean_food: /^korean/,
  japanese_food: /^(japanese|sushi|ramen)/,
  chinese_food: /^(chinese|dim_sum|taiwanese)/,
  malay_food: /^(malaysian|indonesian)/,
  indian_food: /^indian/,
  thai_food: /^thai/,
  vietnamese_food: /^vietnamese/,
  italian_food: /^(italian|pizza)/,
  western_food: /^(american|burger|steakhouse|bar_and_grill)/,
  seafood: /^seafood/,
  buffets: /^buffet/,
  vegetarian: /^(vegetarian|vegan)/,
  halal_food: /^halal/,
  ice_cream: /^(ice_cream|gelato|frozen_yogurt)/,
  chocolate: /^chocolatier/,
  bakeries: /^bakery/,
  bubble_tea: /^bubble_tea/,
};
/** Interests that really are about sitting somewhere that serves food. */
const EATS = new Set('cafe_study cafe_working first_dates cat_cafes pets anime'.split(' '));
/** Two names for the same outing: the activity's answer is exactly what they said they like. */
const SAME = new Set(
  'science_centres cat_cafes library_study hawker_trails dessert_hopping futsal indoor_climbing bouldering climbing boxing muay_thai running_clubs cooking_classes baking wheel_throwing pottery_painting exhibitions indie_films vintage band_jamming instrument_lessons scuba hot_yoga saunas spas skateboarding ice_skating roller_skating gaming_lounges go_karting sim_racing local_cuisine cheap_eats reservoir_walks park_connectors guided_nature_walks birdwatching wildlife skyline_views archery axe_throwing beach_volleyball'.split(
    ' ',
  ),
);
/** Activities where only some of the answers are the thing itself; the others are close to it. */
const EXACT: Readonly<Record<string, readonly number[]>> = {
  studying: [0],
  quiet: [0],
  reading: [0, 1],
  languages: [],
  talks: [],
  science: [0],
  poetry: [0],
  working: [],
  careers: [],
  brunch: [0],
  tea: [0, 1],
  supper: [1],
  markets: [0, 1],
  gym: [0, 5],
  running: [0, 1, 2, 3],
  strength: [0, 1],
  hiit: [0, 1],
  wellness: [0, 1, 2],
  badminton: [0],
  table_tennis: [0],
  basketball: [0],
  volleyball: [0],
  watersports: [0, 1],
  thrills: [0],
  gardens: [0],
  picnic: [0],
  crafts: [0, 4],
  art: [0, 1],
  photography: [0, 1],
  live_music: [0, 1, 2],
  play_music: [0, 2],
  meet_people: [],
  shopping: [0, 5, 6],
  volunteering: [0],
  beauty: [0, 1],
  video_games: [0, 2],
};

/**
 * Nothing we could call close would be: Greek food is not related to Korean food. Only a proof of
 * its own counts for these.
 */
const STRICT = new Set(
  'korean_food japanese_food chinese_food malay_food indian_food thai_food vietnamese_food italian_food western_food seafood hotpot buffets vegetarian halal_food fine_dining matcha rock_indie hip_hop electronic_music jpop mandopop big_concerts triathlon athletics cricket softball camping tide_pools stationery cars drones_rc fish_keeping flower_arranging youth_groups craft_fairs flea_markets meditation surfing first_aid investing'.split(
    ' ',
  ),
);
/** Of a wide activity, the lanes that are close to one interest in it. */
const CLOSE: Readonly<Record<string, readonly number[]>> = {
  fashion: [0, 1, 5],
  streetwear: [0, 1, 5],
  sneakers: [1, 5],
  fashion_design: [0, 1],
};

const ownTopic = (key: string, c: LaneCard) =>
  !!c.topic &&
  (interestTopics(key).includes(topicOf(c.topic)) || activityForInterest(key)?.topic === c.topic);

export type InterestMatch = {
  strength: number;
  /** The thing itself. Otherwise it is only close to it, and the card says "related". */
  direct: boolean;
};
const NO_MATCH: InterestMatch = { strength: 0, direct: false };

/**
 * Whether something is about an interest, and how (ADR-084). Direct: its own name says so, its kind
 * is always about it, or it is the plain answer to it. Related: it answers something close by. Food
 * is never an answer to an interest that is not about food, unless its name or a checked pick is.
 */
export function interestMatch(key: string, item: PickItem): InterestMatch {
  const i = interestByKey(key);
  if (!i) return NO_MATCH;
  // Its name says so, and it is that sort of place: a card shop called a gym is not one.
  if (
    (!item.card?.topic || ownTopic(key, item.card)) &&
    i.proof.some((w) => says(plain(item.name), w))
  )
    return { strength: 3, direct: true };
  if (CUISINE[key] && item.card?.kinds?.some((k) => CUISINE[key]!.test(k)))
    return { strength: 3, direct: true };
  // A yoga studio is filed under gyms: what it proves it is comes before the shelf it sits on.
  if (item.kind && !item.niche && i.sure.includes(item.kind)) return { strength: 2, direct: true };
  const a = activityForInterest(key);
  const lane = a && !a.gap && item.card ? laneFor(a, item.card) : null;
  const food = item.card?.topic === 'food' || item.kind === 'cafe' || item.kind === 'hawker' || item.kind === 'dessert' || item.kind === 'restaurant'; // prettier-ignore
  const aboutFood = i.group === 'Food & drink' || EATS.has(key) || key === 'group_dinners';
  if (food && !aboutFood && !lane?.why) return NO_MATCH;
  if (STRICT.has(key)) return NO_MATCH;
  if (a && lane) {
    const exact = !lane.also && (EXACT[a.key]?.includes(lane.lane) ?? true);
    // A pottery studio can be filed as an art school, but it does not prove it is about drawing.
    const other = !!item.niche && !lane.why && !item.niche.interests.includes(key);
    const same = !other && (a.i[0] === key || SAME.has(key));
    if (exact && same && (!food || aboutFood)) return { strength: lane.why ? 3 : 2, direct: true };
    if (CLOSE[key] && !CLOSE[key]!.includes(lane.lane)) return NO_MATCH;
    return { strength: 1, direct: false };
  }
  if (item.niche?.interests.includes(key))
    return item.niche.interests[0] === key
      ? { strength: 3, direct: true }
      : { strength: 1, direct: false };
  // A description mentions things in passing, so the place must also be one where it can happen.
  if (item.kind ? !i.kinds.includes(item.kind) : !!item.card && !ownTopic(i.key, item.card))
    return NO_MATCH;
  return i.proof.some((w) => says(plain(item.description ?? ''), w))
    ? { strength: 1, direct: false }
    : NO_MATCH;
}
/** 0 when nothing shows it, 1 when it is only close, 2 or 3 when it is the thing itself. */
export const interestStrength = (key: string, item: PickItem): number =>
  interestMatch(key, item).strength;

/**
 * Takes turns between the interests, so one of them never fills the row, and between areas.
 * `rotate` changes which come first from day to day.
 */
export function interestPicks<T extends PickItem>(
  interests: readonly string[],
  typed: readonly string[],
  items: readonly T[],
  { limit = 12, rotate = 0 }: { limit?: number; rotate?: number } = {},
): InterestPick<T>[] {
  const turn = (id: string) => {
    let h = rotate + 7;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973;
    return h;
  };
  const queues: InterestPick<T>[][] = [];
  const line = (match: (t: T) => Omit<InterestPick<T>, 'item'> | null) => {
    const q = items
      .flatMap((item) => {
        const m = match(item);
        return m ? [{ item, ...m }] : [];
      })
      .sort(
        (a, b) =>
          b.strength - a.strength ||
          Number(a.item.everyday ?? false) - Number(b.item.everyday ?? false) ||
          (b.item.niche?.cool ?? 0) - (a.item.niche?.cool ?? 0) ||
          Number(b.item.hasPhoto ?? false) - Number(a.item.hasPhoto ?? false) ||
          turn(a.item.id) - turn(b.item.id),
      );
    // "Gym" is a boxing gym or a climbing wall. A fitness corner only when there is little else.
    const worth = q.filter((p) => !p.item.everyday && p.direct);
    if (q.length)
      queues.push(
        worth.length >= 3
          ? worth
          : [
              ...worth,
              ...q.filter((p) => p.item.everyday && p.direct),
              ...q.filter((p) => !p.direct && !p.item.everyday),
              ...q.filter((p) => !p.direct && p.item.everyday),
            ],
      );
  };
  const known = (key: string, t: T) => {
    const m = interestMatch(key, t);
    return m.strength ? { because: key, typed: false, ...m } : null;
  };
  for (const key of interests) line((t) => known(key, t));
  for (const words of typed) {
    const w = plain(words).trim();
    const near = linkedInterests(words).map((i) => i.key);
    line((t) => {
      if (says(plain(t.name), w)) return { because: words, typed: true, strength: 3, direct: true };
      if (says(plain(t.description ?? ''), w))
        return { because: words, typed: true, strength: 2, direct: true };
      // Close to what they typed, and said as that.
      const k = near.find((n) => interestMatch(n, t).direct);
      return k ? { because: words, typed: true, strength: 1, direct: false } : null;
    });
  }
  const out: InterestPick<T>[] = [];
  const used = new Set<string>();
  const areas = new Map<string, number>();
  while (out.length < limit && queues.some((q) => q.length)) {
    for (const q of queues) {
      if (out.length >= limit) break;
      while (q.length && used.has(q[0]!.item.id)) q.shift();
      if (!q.length) continue;
      // Among the equally sure ones, an area not shown yet goes first.
      const same = q.filter(
        (p) =>
          p.strength === q[0]!.strength &&
          !p.item.everyday === !q[0]!.item.everyday &&
          !used.has(p.item.id),
      );
      const seen = (p: InterestPick<T>) => areas.get(p.item.area ?? '') ?? 0;
      const pick = same.reduce((a, b) => (seen(b) < seen(a) ? b : a));
      q.splice(q.indexOf(pick), 1);
      used.add(pick.item.id);
      areas.set(pick.item.area ?? '', seen(pick) + 1);
      out.push(pick);
    }
  }
  return out;
}
