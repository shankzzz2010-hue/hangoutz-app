// GENERATED from packages/shared/src/discover.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * discover: what Explore shows, in which order, and why (v4 release 4, ADR-066).
 *
 * Everyday places (parks, hawker centres, libraries, sports halls, malls) sit at the bottom unless
 * there is a stated reason to lift them. A label needs a rule here that proves it; a reason is only
 * ever something we know. Nothing here is Google's.
 */
import { headFirst } from './trust.ts';
import type { CategoryKey } from './opportunities.ts';
import type { CostBand } from './explore.ts';
import { haversineMetres } from './geo.ts';
import { interestStrength } from './interestPicks.ts';
import { namedInterest } from './interests.ts';
import { guessActivity } from './guess.ts';
import { activityOf, isSharp, laneFor, mayLead, sharpOf, type Activity } from './activities.ts';
import type { Niche } from './niches.ts';
import { PLACE_KIND_BY_KEY } from './placeKinds.ts';
import {
  desirability,
  discoveryScore,
  exploreScore,
  friendsScore,
  MIN_RATERS,
  personalBonus,
  personScore,
  type DiscoveryPart,
  type DiscoveryParts,
} from './scores.ts';

/** Kinds every town has one of. */
export const COMMON_KINDS: ReadonlySet<string> = new Set([
  'park',
  'playground',
  'allotment',
  'therapeutic',
  'hawker',
  'library',
  'fitness',
  'court',
  'stadium',
  'pool',
  'mall',
  // Any one is much like the next. A cinema's films are the reason to go, not the building.
  'cinema',
  'golf',
]);
/**
 * Marked by the heritage board, or listed for its building, but a working school, hospital or
 * members' club, or a site where nothing is left: never a day out we would suggest.
 */
const NOT_AN_OUTING =
  /\b(school|college|institution|hospital|mental health|police|barracks|airfield)\b|\bsite$/i;
export const isOuting = (c: Pick<DiscoverCard, 'kind' | 'name' | 'description'>) =>
  c.kind === 'event' ||
  !(
    NOT_AN_OUTING.test(c.name) ||
    /^Members.? club/.test(c.description) ||
    // A clubhouse on the heritage list is seen from the street.
    (/\bclub$/i.test(c.name) && /private buildings/.test(c.description))
  );

/** What a person checked about one place or event, with where they read it. */
export type DiscoveryFacts = {
  /** Overrides the kind's own answer. */
  common: boolean | null;
  openedOn: string | null;
  /** One line in our own words. Never used without its source. */
  why: string | null;
  whySource: string | null;
  /** Most people here do not know it, and the source says so. */
  hiddenGem: boolean;
  checkedOn: string | null;
};

export type DiscoverCard = {
  /** `place:<id>` or `event:<id>`. */
  key: string;
  kind: 'place' | 'event';
  name: string;
  description: string;
  placeKind: string | null;
  topic: CategoryKey | null;
  area: string | null;
  address?: string | null;
  lat: number | null;
  lng: number | null;
  /** 2 the thing itself, 1 a stand-in (labelled), 0 none. */
  photo: 0 | 1 | 2;
  costBand: CostBand | null;
  priceMax: number | null;
  /** Singapore dates. An event without a start has no date yet. */
  startsOn: string | null;
  endsOn: string | null;
  /** For things without one date: "Saturdays, 7.30am". */
  whenText?: string | null;
  link: string | null;
  source: string | null;
  checkedOn: string | null;
  minAge: number | null;
  /** Something dated on at this place now or soon. */
  happening: string | null;
  facts: DiscoveryFacts | null;
  /** The specific thing it proves it is, from open data. */
  niche?: Niche | null;
  /** The open data's own type labels, and that this came from it. */
  kinds?: readonly string[];
  openData?: boolean;
  /** The open data itself is not sure it is still there. */
  unsure?: boolean;
  /** Beyond doubt: open, and where we say it is (trust.ts). */
  sure?: boolean;
};

export type RatingSignal = { average: number; people: number };
export type DiscoverContext = {
  today: string;
  /** Card key to the interest it matches, in words, and how surely (1 to 3). */
  because: ReadonlyMap<string, { words: string; strength: number; direct: boolean }>;
  /** Kinds of place they hearted, with one of the names; and kinds they turned down. */
  likedKinds: ReadonlyMap<string, { count: number; name: string }>;
  dislikedKinds: ReadonlyMap<string, number>;
  /** First names of accepted friends who chose to share that they like it. */
  friends: ReadonlyMap<string, readonly string[]>;
  friendCount: number;
  /** Hearted or saved by at least three different people in 30 days. */
  popular: ReadonlySet<string>;
  ratings: ReadonlyMap<string, RatingSignal>;
  /** Different people who hearted it, without the viewer and their friends. */
  hearts: ReadonlyMap<string, number>;
  near: { lat: number; lng: number; name: string } | null;
};
export const NO_DISCOVER_CONTEXT: Omit<DiscoverContext, 'today'> = {
  because: new Map(),
  likedKinds: new Map(),
  dislikedKinds: new Map(),
  friends: new Map(),
  friendCount: 0,
  popular: new Set(),
  ratings: new Map(),
  hearts: new Map(),
  near: null,
};

export const DISCOVER_LABELS = {
  limited: 'Limited time',
  new: 'New',
  gem: 'Hidden gem',
  friends: 'Friends love this',
  popular: 'Popular',
  travel: 'Worth travelling for',
  near: 'Near you',
  free: 'Free',
  under20: 'Under $20',
} as const;
export type DiscoverLabel = keyof typeof DISCOVER_LABELS;
export const MAX_LABELS = 2;

/** New for this many days after it opened or started. */
export const NEW_DAYS = 60;
const SOON_DAYS = 30;
/** "Near you", as the crow flies. */
export const NEAR_YOU_M = 2_500;
const FAR_M = 8_000;

const DAY = 86_400_000;
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const dayMonthOf = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

export const isOver = (c: DiscoverCard, today: string) => {
  const end = c.endsOn ?? c.startsOn;
  return !!end && end < today;
};
/** A yearly event whose next dates are not out yet. */
const undated = (c: DiscoverCard) => c.kind === 'event' && !c.startsOn && !c.endsOn && !c.whenText;

/** Days since it opened or started, when that is recent. Being added to Hangoutz is not new. */
function newFor(c: DiscoverCard, today: string): number | null {
  const on = c.facts?.openedOn ?? (c.kind === 'event' ? c.startsOn : null);
  if (!on) return null;
  const n = daysFrom(on, today);
  return n >= 0 && n <= NEW_DAYS ? n : null;
}
/** Days left of something that ends, when it is on now or starts soon. */
function endsIn(c: DiscoverCard, today: string): number | null {
  const end = c.endsOn ?? c.startsOn;
  if (!end || isOver(c, today)) return null;
  const n = daysFrom(today, end);
  return n <= SOON_DAYS ? n : null;
}
/** Opened, started or about to, or ending soon: the New tab. */
export const isFresh = (c: DiscoverCard, today: string) =>
  !isOver(c, today) &&
  (newFor(c, today) != null ||
    endsIn(c, today) != null ||
    (!!c.startsOn && c.startsOn >= today && daysFrom(today, c.startsOn) <= NEW_DAYS));

const HERITAGE = new Set(['historic', 'museum', 'worship', 'landmark']);

/** The eight parts of discovery quality, from facts alone. A part we cannot give a reason for is left out. */
export function discoveryParts(
  c: DiscoverCard,
  ctx: Pick<DiscoverContext, 'today'>,
): DiscoveryParts {
  const { today } = ctx;
  const parts: DiscoveryParts = {};
  const put = (k: DiscoveryPart, score: number, why: string) => {
    if (score > (parts[k]?.score ?? 0)) parts[k] = { score, why };
  };
  const f = c.facts;
  const sourced = f?.why && f.whySource ? f.why : null;
  const age = newFor(c, today);
  const left = endsIn(c, today);
  if (f?.openedOn && age != null) put('novelty', 100, `Opened ${dayMonthOf(f.openedOn)}`);
  if (sourced) put('novelty', f!.hiddenGem ? 85 : 70, sourced);
  if (c.niche) {
    put('novelty', [30, 55, 75][c.niche.cool - 1]!, c.niche.line);
    if (c.niche.cool === 3) put('unique', 70, c.niche.line);
  }
  if (c.kind === 'event' && c.startsOn)
    put(
      'novelty',
      60,
      left != null
        ? `Ends ${dayMonthOf(c.endsOn ?? c.startsOn)}`
        : `Starts ${dayMonthOf(c.startsOn)}`,
    );
  if (/National Heritage Board/.test(c.description) && isOuting(c))
    put('local', 80, 'Marked by the National Heritage Board');
  else if (c.placeKind && HERITAGE.has(c.placeKind))
    put('local', 60, 'Singapore’s art and heritage');
  else if (c.placeKind === 'hawker') put('local', 70, 'Hawker food is Singapore’s own');
  else if (c.placeKind === 'reserve' || c.placeKind === 'coast')
    put('local', 60, 'Singapore’s own nature');
  else if (undated(c)) put('local', 60, 'Comes back every year');
  if (c.startsOn && !isOver(c, today)) {
    const until = daysFrom(today, c.startsOn);
    put(
      'fresh',
      until <= 14 ? 100 : until <= NEW_DAYS ? 70 : 40,
      until <= 0 ? 'On now' : `Starts ${dayMonthOf(c.startsOn)}`,
    );
  } else if (age != null) put('fresh', 100, 'Opened recently');
  const checked = f?.checkedOn ?? c.checkedOn;
  if (checked && daysFrom(checked, today) <= 90) put('fresh', 50, `Checked ${dayMonthOf(checked)}`);
  if (f?.whySource || c.source)
    put('evidence', checked ? 100 : 70, 'We hold the page it comes from');
  else if (c.link) put('evidence', 50, 'It has its own website');
  const practical = (c.costBand ? 40 : 0) + (c.lat != null ? 30 : 0) + (c.link ? 30 : 0);
  if (practical) put('practical', practical, 'You can check the price, the place or how to book');
  if (sourced && f!.hiddenGem) put('unique', 100, sourced);
  if (c.minAge != null) put('audience', 100, `For ages ${c.minAge} and up`);
  if (sourced) put('story', 100, sourced);
  return parts;
}

export type Judged<T extends DiscoverCard = DiscoverCard> = {
  card: T;
  score: number;
  heis: number;
  /** 0 worth a look, 1 no dates yet, 2 everyday places. */
  tier: 0 | 1 | 2;
  labels: { key: DiscoverLabel; label: string; proof: string }[];
  /** Why this person sees it; or, where nothing personal is known, what is true about it. */
  reason: string | null;
  personal: boolean;
  metres: number | null;
  /** When it answers an activity: which kind of answer it is ("Coffee roasters"). */
  lane?: string;
};

const names = (xs: readonly string[]) =>
  xs.length === 1 ? `${xs[0]} likes this` : xs.length === 2 ? `${xs[0]} and ${xs[1]} like this` : `${xs[0]}, ${xs[1]} and ${xs.length - 2} more like this`; // prettier-ignore

export function isCommon(c: DiscoverCard): boolean {
  if (c.facts?.common != null) return c.facts.common;
  if (!isOuting(c)) return true;
  if (c.kind === 'event' || c.niche) return false;
  // A place needs a reason: a line somebody checked, an opening date. "A garden" is not one.
  return !(c.facts?.why && c.facts.whySource) && !c.facts?.openedOn;
}
/** The only ways up for an everyday place: v4 section 3.2. */
function lifted(c: DiscoverCard, ctx: DiscoverContext): boolean {
  if (!isOuting(c)) return false;
  return (
    ctx.because.has(c.key) ||
    !!c.happening ||
    (!!c.facts?.openedOn && newFor(c, ctx.today) != null) ||
    !!(c.facts?.hiddenGem && c.facts.why && c.facts.whySource)
  );
}

function labelsOf(c: DiscoverCard, ctx: DiscoverContext, metres: number | null): Judged['labels'] {
  const out: Judged['labels'] = [];
  const add = (key: DiscoverLabel, proof: string | null | false | undefined) => {
    if (proof) out.push({ key, label: DISCOVER_LABELS[key], proof });
  };
  const { today } = ctx;
  const left = endsIn(c, today);
  const age = newFor(c, today);
  const friends = ctx.friends.get(c.key)?.length ?? 0;
  const rated = ctx.ratings.get(c.key);
  add('limited', left != null && `ends ${c.endsOn ?? c.startsOn}`);
  add('new', age != null && `opened or started ${c.facts?.openedOn ?? c.startsOn}`);
  add('gem', c.facts?.hiddenGem && c.facts.why && c.facts.whySource);
  add('friends', friends >= 2 && `${friends} friends`);
  add('popular', ctx.popular.has(c.key) && 'three or more people in 30 days');
  add(
    'travel',
    rated &&
      rated.people >= MIN_RATERS &&
      rated.average >= 4.3 &&
      metres != null &&
      metres >= FAR_M &&
      `rated ${rated.average} by ${rated.people} people, ${Math.round(metres / 1000)} km away`,
  );
  add('near', metres != null && metres <= NEAR_YOU_M && `${Math.round(metres)} m`);
  add('free', c.costBand === 'free' && 'costs nothing');
  add('under20', c.costBand !== 'free' && (c.costBand === 'under_10' || (c.priceMax != null && c.priceMax < 20)) && 'stated price'); // prettier-ignore
  return out.slice(0, MAX_LABELS);
}

/** Two kinds too broad to say "like the one you hearted": a zoo is not a shooting range. */
const BROAD = new Set(['attraction', 'landmark', 'mall', 'historic']);
export const likeKey = (c: Pick<DiscoverCard, 'niche' | 'placeKind'>): string | null =>
  c.niche?.key ??
  (c.placeKind && !COMMON_KINDS.has(c.placeKind) && !BROAD.has(c.placeKind) ? c.placeKind : null);

export function judge<T extends DiscoverCard>(c: T, ctx: DiscoverContext): Judged<T> {
  const metres =
    ctx.near && c.lat != null && c.lng != null ? haversineMetres(ctx.near, { lat: c.lat, lng: c.lng }) : null; // prettier-ignore
  const parts = discoveryParts(c, ctx);
  const heis = discoveryScore(parts, !!(c.source || c.link || c.facts?.whySource));
  const match = ctx.because.get(c.key);
  const like = ctx.likedKinds.get(likeKey(c) ?? '');
  const friends = ctx.friends.get(c.key) ?? [];
  const ips = personScore({
    similarLiked: Math.min(like?.count ?? 0, 4),
    similarDisliked: Math.min((c.placeKind && ctx.dislikedKinds.get(c.placeKind)) || 0, 2),
    qualities: match ? [70, 85, 100][match.strength - 1]! : null,
  });
  const fps = friendsScore(
    friends.map(() => 100),
    ctx.friendCount,
  );
  const hds = desirability({
    hangoutz: rating(ctx.ratings.get(c.key)),
    community: ctx.hearts.get(c.key) ?? null,
  }).total;
  const facts = (['novelty', 'fresh', 'local'] as const)
    .flatMap((k) => (parts[k] ? [parts[k]!] : []))
    .sort((a, b) => b.score - a.score);
  const reason = match
    ? match.direct
      ? `Because you like ${match.words}`
      : `Related to ${match.words}, which you like`
    : friends.length
      ? names(friends)
      : like
        ? `Like ${like.name}, which you hearted`
        : metres != null && metres <= NEAR_YOU_M
          ? `Close to ${ctx.near!.name}`
          : c.happening
            ? `On here now: ${c.happening}`
            : c.niche
              ? c.niche.label
              : (facts[0]?.why ??
                (c.placeKind ? (PLACE_KIND_BY_KEY.get(c.placeKind)?.label ?? null) : null));
  return {
    card: c,
    heis,
    score: exploreScore(heis, hds, personalBonus(ips, fps)),
    tier: isCommon(c) && !lifted(c, ctx) ? 2 : undated(c) ? 1 : 0,
    labels: labelsOf(c, ctx, metres),
    reason,
    personal: !!match || !!like || friends.length > 0,
    metres,
  };
}
const rating = (r: RatingSignal | undefined) =>
  r ? { average: r.average, count: r.people } : null;

// The tabs --------------------------------------------------------------------------------------------

export const DISCOVER_TABS = [
  { key: 'you', label: 'For you' },
  { key: 'new', label: 'New' },
  { key: 'popular', label: 'Popular' },
  { key: 'near', label: 'Near you' },
  { key: 'friends', label: 'Your friends like' },
] as const;
export type DiscoverTab = (typeof DISCOVER_TABS)[number]['key'];

type Bucket = 'fresh' | 'gem' | 'local' | 'personal';
/** The starting mix. It bends when there is little of one, and is never padded. */
export const MIX: Record<Bucket, number> = { fresh: 0.25, gem: 0.25, local: 0.3, personal: 0.2 };
const bucketOf = (j: Judged, today: string): Bucket =>
  j.personal
    ? 'personal'
    : isFresh(j.card, today)
      ? 'fresh'
      : j.card.facts?.hiddenGem || !(j.card.placeKind && HERITAGE.has(j.card.placeKind))
        ? 'gem'
        : 'local';
const typeOf = (c: DiscoverCard) => c.niche?.key ?? c.placeKind ?? `event:${c.topic ?? 'other'}`;

/** "F45 Training Novena" and "F45 Training Jurong West" are one idea, not two. */
export const brandKey = (name: string) =>
  plain(name.split(/[@(|–]| - /)[0] ?? name)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /, '')
    .split(' ')
    .slice(0, 2)
    .join(' ') || name;
/** One outlet of a chain first; its others go after everything else, still findable. */
export function oneOfEach<J extends Judged>(list: readonly J[]): J[] {
  const seen = new Set<string>();
  const first: J[] = [];
  const again: J[] = [];
  for (const j of list) {
    const k = j.card.kind === 'event' ? j.card.key : brandKey(j.card.name);
    (seen.has(k) ? again : first).push(j);
    seen.add(k);
  }
  return [...first, ...again];
}

const byScore = (a: Judged, b: Judged) =>
  b.score - a.score || b.card.photo - a.card.photo || a.card.key.localeCompare(b.card.key);

/** How many cards are arranged one by one; everything after is simply by score. */
const ARRANGED = 60;
/**
 * Best first, but near-identical cards are spread out: the same type or area does not come up again
 * straight away, and the mix above is kept while there is stock for it.
 */
export function spread<J extends Judged>(
  list: readonly J[],
  today: string,
  start: readonly J[] = [],
): J[] {
  const out: J[] = [...start];
  const left = list.filter((j) => !start.includes(j)).sort(byScore);
  const types = new Map<string, number>();
  const count = (j: J) => types.set(typeOf(j.card), (types.get(typeOf(j.card)) ?? 0) + 1);
  out.forEach(count);
  const mixed: Record<Bucket, number> = { fresh: 0, gem: 0, local: 0, personal: 0 };
  while (left.length && out.length < ARRANGED) {
    const recent = out.slice(-6);
    const n = out.length - start.length + 1;
    let best = 0;
    let top = -Infinity;
    left.forEach((j, i) => {
      const type = typeOf(j.card);
      const behind = Math.max(0, MIX[bucketOf(j, today)] - mixed[bucketOf(j, today)] / n);
      const v =
        j.score +
        40 * behind -
        14 * recent.filter((r) => typeOf(r.card) === type).length -
        4 * (types.get(type) ?? 0) -
        6 * recent.filter((r) => r.card.area && r.card.area === j.card.area).length;
      if (v > top) [best, top] = [i, v];
    });
    const [pick] = left.splice(best, 1);
    mixed[bucketOf(pick!, today)]++;
    count(pick!);
    out.push(pick!);
  }
  return [...out, ...left];
}

/** How many of someone's own interests open the For you tab. */
export const OPENING = 8;

export type TabResult<J> = {
  items: J[];
  /** What to say, or ask for, when there is not enough. */
  need: 'interest' | 'area' | 'friends' | null;
  /** Not enough people yet to call anything popular: these are our own picks, and say so. */
  ours?: boolean;
};

/** `picked`: today's interest matches, already taking turns between interests and areas. */
export function discoverTab<J extends Judged>(
  tab: DiscoverTab,
  all: readonly J[],
  ctx: DiscoverContext,
  opts: { picked?: readonly string[]; seen?: ReadonlySet<string> } = {},
): TabResult<J> {
  const r = tabItems(tab, all, ctx, opts);
  const tiers = ([0, 1, 2] as const).map((t) => r.items.filter((j) => j.tier === t));
  // Order inside a tier only: an everyday place never climbs over a second outlet.
  if (tab === 'friends') return r;
  if (tab !== 'near') return { ...r, items: tiers.flatMap(oneOfEach) };
  // Near you means near: an everyday cafe round the corner comes before a museum nine kilometres off.
  const close = (j: J) => j.metres != null && j.metres <= NEAR_YOU_M;
  const items = [close, (j: J) => !close(j)].flatMap((side) =>
    tiers.flatMap((t) => oneOfEach(t.filter(side))),
  );
  return { ...r, items };
}
function tabItems<J extends Judged>(
  tab: DiscoverTab,
  all: readonly J[],
  ctx: DiscoverContext,
  opts: { picked?: readonly string[]; seen?: ReadonlySet<string> } = {},
): TabResult<J> {
  const { today } = ctx;
  const live = all.filter((j) => !isOver(j.card, today));
  const tiers = (js: readonly J[], arrange: (xs: J[]) => J[]) =>
    ([0, 1, 2] as const).flatMap((t) => arrange(js.filter((j) => j.tier === t)));
  if (tab === 'you') {
    const fresh = live.filter((j) => !opts.seen?.has(j.card.key));
    const byKey = new Map(fresh.map((j) => [j.card.key, j]));
    const start = (opts.picked ?? []).flatMap((k) => byKey.get(k) ?? []).slice(0, OPENING);
    const rest = fresh.filter((j) => !start.includes(j));
    const first = spread(rest.filter((j) => j.tier === 0), today, start); // prettier-ignore
    return {
      items: [...first, ...tiers(rest.filter((j) => j.tier > 0), (xs) => spread(xs, today))], // prettier-ignore
      need: start.length < 3 ? 'interest' : null,
    };
  }
  if (tab === 'new') {
    const items = live.filter((j) => isFresh(j.card, today));
    return { items: tiers(items, (xs) => spread(xs, today)), need: null };
  }
  if (tab === 'near') {
    if (!ctx.near) return { items: [], need: 'area' };
    const near = live.filter((j) => j.metres != null && j.metres <= 10_000);
    const by = (xs: J[]) =>
      xs.sort((a, b) => b.score - b.metres! / 125 - (a.score - a.metres! / 125) || byScore(a, b));
    return { items: tiers(near, by), need: null };
  }
  if (tab === 'friends') {
    const n = (j: J) => ctx.friends.get(j.card.key)?.length ?? 0;
    const items = live.filter((j) => n(j) > 0);
    const by = (xs: J[]) => xs.sort((a, b) => n(b) - n(a) || byScore(a, b));
    return { items: tiers(items, by), need: items.length ? null : 'friends' };
  }
  const popular = live.filter((j) => ctx.popular.has(j.card.key));
  if (popular.length) return { items: tiers(popular, (xs) => xs.sort(byScore)), need: null };
  const picks = live.filter((j) => j.tier === 0).sort((a, b) => b.heis - a.heis || byScore(a, b));
  return { items: spread(picks, today).slice(0, 24), need: null, ours: true };
}

/** Explore's front page: a short row per tab, nothing twice, no everyday places (ADR-071). */
export const LAYERS = ['you', 'new', 'popular', 'near'] as const;
export type Layer<J> = TabResult<J> & { tab: (typeof LAYERS)[number] };
export const LAYER_SIZE = 12;
export function discoverLayers<J extends Judged>(
  all: readonly J[],
  ctx: DiscoverContext,
  opts: { picked?: readonly string[]; seen?: ReadonlySet<string> } = {},
): Layer<J>[] {
  const used = new Set<string>();
  return LAYERS.map((tab) => {
    const take = (from: TabResult<J>, everyday: boolean) =>
      oneOfEach(from.items.filter((j) => (everyday || j.tier < 2) && !used.has(j.card.key))).slice(
        0,
        LAYER_SIZE,
      );
    let r = discoverTab(tab, all, ctx, opts);
    // What people here really hearted may be a park: their word beats ours.
    let items = take(r, tab === 'popular' && !r.ours);
    if (tab === 'popular' && items.length < 3) {
      r = discoverTab(tab, all, { ...ctx, popular: new Set() }, opts);
      items = [...items, ...take(r, false).filter((j) => !items.includes(j))].slice(0, LAYER_SIZE);
    }
    for (const j of items) used.add(j.card.key);
    // The same picks, the ones with a picture first. New things keep their order: it is the date.
    if (tab !== 'new') items = [...items.filter((j) => j.card.photo), ...items.filter((j) => !j.card.photo)]; // prettier-ignore
    return { ...r, tab, items };
  });
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f’']/g, '');
/**
 * Search: every word must be in the name, area, kind or our own description, or the words name an
 * interest it is provably about. Asking for a park lifts parks, so nothing is pushed down here.
 */
export function searchCards<J extends Judged>(
  everything: readonly J[],
  query: string,
  today: string,
): J[] {
  const all = withoutCopies(everything);
  const q = plain(query).trim();
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.length) return [...all];
  const heard = guessActivity(query);
  const asked =
    activityOf(query) ?? (heard?.sure ? { activity: heard.activity, where: null } : null);
  const fits = asked ? activityCards(all, asked.activity, today, asked.where, sharpOf(query)) : [];
  if (fits.length) {
    // Anything else must say the whole phrase in its own name: "tai chi" is not "Tai Loke Chicken".
    const had = new Set(fits.map((j) => sameName(j.card.name)));
    // Typed a place's whole name: that place, before others like it ("River Wonders", not the zoo).
    const exact = all.filter((j) => plain(j.card.name) === q && !isOver(j.card, today));
    const isExact = new Set(exact.map((j) => j.card.key));
    const whole = new RegExp(`\\b${q.replace(/[^a-z0-9 ]/g, '.')}\\b`);
    return [
      ...exact,
      ...fits.filter((j) => !isExact.has(j.card.key)),
      ...all.filter((j) => !isExact.has(j.card.key) && !had.has(sameName(j.card.name)) && !isOver(j.card, today) && whole.test(plain(j.card.name))), // prettier-ignore
    ];
  }
  const interest = namedInterest(query);
  const found = all
    .flatMap((j) => {
      const c = j.card;
      if (isOver(c, today)) return [];
      const name = plain(c.name);
      const kind = c.placeKind ? (PLACE_KIND_BY_KEY.get(c.placeKind)?.label ?? '') : '';
      const about = plain(
        `${c.name} ${c.niche?.label ?? ''} ${c.area ?? ''} ${kind} ${c.description} ${c.topic ?? ''} ${isOurs(c) ? (c.address ?? '') : ''}`,
      );
      const rank = name.startsWith(q)
        ? 4
        : words.every((w) => name.includes(w)) || (isOurs(c) && words.every((w) => says(about, w)))
          ? 3
          : interest && interestStrength(interest.key, { id: c.key, name: c.name, description: c.description, kind: c.placeKind, niche: c.niche }) > 0 // prettier-ignore
            ? 2
            : words.every((w) => about.includes(w))
              ? 1
              : 0;
      return rank ? [{ j, rank }] : [];
    })
    // A place we have checked before one nobody has: "vivocity" is the mall, not a shop in it.
    .sort(
      (a, b) =>
        b.rank - a.rank || Number(isOurs(b.j.card)) - Number(isOurs(a.j.card)) || byScore(a.j, b.j),
    )
    .map((x) => x.j);
  return found;
}

/** Few enough that the closest thing we know is worth showing too. */
const FEW = 6;
/** When a search finds little or nothing: the closest activity, and its name to say so (ADR-077). */
export function closestCards<J extends Judged>(
  all: readonly J[],
  query: string,
  today: string,
  found: readonly J[],
): { label: string; items: J[] } | null {
  if (found.length >= FEW) return null;
  const g = guessActivity(query);
  if (!g) return null;
  const had = new Set(found.map((j) => j.card.key));
  const items = activityCards(withoutCopies(all), g.activity, today).filter(
    (j) => !had.has(j.card.key),
  );
  return items.length ? { label: g.activity.label, items } : null;
}

/** "Climbing" under a band that already says climbing tells nobody anything. */
const sameAsKind = (j: Judged) =>
  j.reason === j.card.niche?.label ||
  j.reason === (j.card.placeKind ? PLACE_KIND_BY_KEY.get(j.card.placeKind)?.label : null);
/** Ours were checked by somebody; the open data's must have earned it. */
const isSure = (c: Judged['card']) => c.kind === 'event' || !c.openData || !!c.sure;
const isOurs = (c: Judged['card']) => c.kind === 'event' || !c.openData;
const says = (text: string, word: string) => ` ${text.replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${word} `); // prettier-ignore
/** The open data's own entry for a place we already have is a copy without a photo: leave it out. */
function withoutCopies<J extends Judged>(all: readonly J[]): readonly J[] {
  const ours = new Map<string, J['card'][]>();
  for (const { card: c } of all)
    if (c.kind === 'place' && !c.openData)
      ours.set(sameName(c.name), [...(ours.get(sameName(c.name)) ?? []), c]);
  const near = (a: J['card'], b: J['card']) =>
    a.lat != null && b.lat != null && a.lng != null && b.lng != null &&
    Math.abs(a.lat - b.lat) < 0.005 && Math.abs(a.lng - b.lng) < 0.005; // prettier-ignore
  return all.filter(
    ({ card: c }) => !(c.kind === 'place' && c.openData && (ours.get(sameName(c.name)) ?? []).some((o) => near(o, c))), // prettier-ignore
  );
}
const sameName = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/singapore$/, '');
/** Several activities at once: they take turns, so the second is not under a hundred of the first. The thing
 * itself comes before what is only close to it. In Near you, the nearest first. */
export function manyActivities<J extends Judged>(
  all: readonly J[],
  wanted: readonly Activity[],
  today: string,
  nearest = false,
): J[] {
  const queues = wanted.map((a) => activityCards(all, a, today));
  const seen = new Set<string>();
  const out: J[] = [];
  for (let i = 0; i < Math.max(0, ...queues.map((q) => q.length)); i++)
    for (const q of queues) {
      const j = q[i];
      if (!j || seen.has(j.card.key)) continue;
      seen.add(j.card.key);
      out.push(j);
    }
  const itself = (j: J) => wanted.some((a) => laneFor(a, j.card)?.also === false);
  const sides = [out.filter(itself), out.filter((j) => !itself(j))];
  const far = (j: J) => j.metres ?? Infinity;
  return sides.flatMap((x) =>
    nearest ? x.sort((a, b) => (far(a) === far(b) ? 0 : far(a) - far(b))) : x,
  );
}
/**
 * Everything that answers an activity: its lanes take turns, most interesting first, so "cafe
 * hopping" is a roaster, a tea house and a cafe with cats rather than twelve of one chain (ADR-072).
 */
export function activityCards<J extends Judged>(
  all: readonly J[],
  a: Activity,
  today: string,
  where: string | null = null,
  sharp: RegExp | null = null,
): J[] {
  const near = where ? plain(where).trim() : null;
  // We hold some venues ourselves and the open data lists them again: ours is the one to show.
  const ours = new Set(all.flatMap((j) => (j.card.openData ? [] : [sameName(j.card.name)])));
  const inArea = (c: DiscoverCard) =>
    !near || plain(`${c.name} ${c.area ?? ''} ${c.address ?? ''}`).includes(near);
  const hits = all.flatMap((j) => {
    if (isOver(j.card, today)) return [];
    if (j.card.openData && ours.has(sameName(j.card.name))) return [];
    const m = laneFor(a, j.card);
    if (!m) return [];
    const exact = !sharp || (!m.also && isSharp(j.card, m.why, sharp));
    return [
      { j: { ...j, lane: m.label, reason: m.why ?? (sameAsKind(j) ? null : j.reason) }, m, exact },
    ];
  });
  // Asked for a place we have nothing in: the whole island is better than an empty page.
  const here = hits.filter((h) => inArea(h.j.card));
  const pool = here.length ? here : hits;
  const queue = (some: typeof hits) => {
    const lanes = new Map<number, typeof hits>();
    for (const h of some) lanes.set(h.m.lane, [...(lanes.get(h.m.lane) ?? []), h]);
    return [...lanes.entries()]
      .sort((x, y) => x[0] - y[0])
      .map(
        ([, q]) =>
        // Within a lane too, or a chain with ten outlets would use up its turns.
        oneOfEach(q.sort((x, y) => Number(!!x.j.card.unsure) - Number(!!y.j.card.unsure) || x.m.at - y.m.at || Number(isOurs(y.j.card)) - Number(isOurs(x.j.card)) || byScore(x.j, y.j)).map((h) => h.j)), // prettier-ignore
      );
  };
  // "Archery" means archery: those come first, all of them, then the rest of the activity.
  const first = sharp ? takeTurns(queue(pool.filter((h) => h.exact))) : [];
  const rest = pool.filter((h) => !sharp || !h.exact);
  const real = queue(rest.filter((h) => !h.m.also));
  const close = queue(rest.filter((h) => h.m.also));
  // The thing itself fills the first row; what is close to it joins the turns after that.
  const start = Math.ceil(4 / Math.max(1, real.length));
  const proven = new Map(pool.flatMap((h) => (!h.m.also && h.m.strong && h.exact ? [[h.j.card.key, isSure(h.j.card) ? 2 : 1] as const] : []))); // prettier-ignore
  // Other outlets of a place already shown wait until everything new has had its turn.
  return headFirst(
    oneOfEach([
      ...first,
      ...takeTurns(real.map((q) => q.slice(0, start))),
      ...takeTurns([...real.map((q) => q.slice(start)), ...close]),
    ]),
    (j) => proven.get(j.card.key) ?? 0,
  );
}
const takeTurns = <J>(queues: readonly (readonly J[])[]): J[] =>
  Array.from({ length: Math.max(0, ...queues.map((q) => q.length)) }, (_, i) =>
    queues.flatMap((q) => (i < q.length ? [q[i]!] : [])),
  ).flat();

/** How many the "Surprise me" wheel holds, and how deep the pool it draws them from is. */
export const WHEEL_SIZE = 8;
export const SURPRISE_POOL = 48;

/**
 * For "Surprise me" (ADR-079): only places and events with proof that they are unusual (a rare kind
 * of place, or a line somebody checked), the best of them first by our own scores, and no more than
 * three of one kind. Nothing everyday, nothing already seen or hidden, and never Google's stars.
 */
export function surprises<J extends Judged>(
  all: readonly J[],
  ctx: Pick<DiscoverContext, 'today'>,
  skip: ReadonlySet<string> = new Set(),
  most = SURPRISE_POOL,
): { judged: J; why: string }[] {
  const of = new Map<string, number>();
  return oneOfEach(all.filter((j) => j.tier === 0 && !skip.has(j.card.key)))
    .flatMap((j) => {
      const u = discoveryParts(j.card, ctx).unique;
      return u ? [{ judged: j, why: u.why, score: u.score * 0.5 + j.heis * 0.3 + j.score * 0.2 }] : []; // prettier-ignore
    })
    .sort((a, b) => b.score - a.score || a.judged.card.key.localeCompare(b.judged.card.key))
    .filter(({ judged: { card } }) => {
      const kind = card.niche?.key ?? card.placeKind ?? card.topic ?? card.kind;
      const n = of.get(kind) ?? 0;
      of.set(kind, n + 1);
      return n < 3;
    })
    .slice(0, most)
    .map(({ judged, why }) => ({ judged, why }));
}

/** Shown whole when what they named has this many answers or fewer; past that it is dealt. */
export const ALL_OF_IT = 60;
/**
 * What someone named, itself: places called that, then every place that is the thing (ADR-095).
 * Nothing that is only close to it. The same rules as Explore's search, so what is found there is
 * found here.
 */
export function directAnswers<J extends Judged>(
  all: readonly J[],
  said: string,
  wanted: readonly Activity[],
  today: string,
): { named: J[]; itself: J[] } {
  // Whole words in any script, so 齐天宫 is a name too.
  const split = (t: string) =>
    plain(t)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  const words = split(said);
  if (!words.length) return { named: [], itself: [] };
  const whole = words.join(' ');
  const places = withoutCopies(all).filter((j) => !isOver(j.card, today));
  const called = places.filter((j) => {
    const own = new Set(split(j.card.name));
    return words.every((w) => own.has(w));
  });
  // "Coffee" is in hundreds of names, so there it is a kind of place. A chain is still its own name:
  // every Starbucks there is, not only one of them.
  const same = called.filter((j) => split(j.card.name).join(' ') === whole);
  const starts = called.filter((j) => split(j.card.name).join(' ').startsWith(whole) && !same.includes(j)); // prettier-ignore
  const named = called.length <= 8 ? called : [...same, ...(wanted.length ? [] : oneOfEach(starts))].slice(0, ALL_OF_IT); // prettier-ignore
  const had = new Set(named.map((j) => j.card.key));
  const sharp = wanted.length === 1 ? sharpOf(said) : null;
  const where = wanted.length === 1 ? (activityOf(said)?.where ?? null) : null;
  const real = (sharp || where ? activityCards(places, wanted[0]!, today, where, sharp) : manyActivities(places, wanted, today)).filter((j) => !had.has(j.card.key)); // prettier-ignore
  const lane = (j: J) => wanted.map((a) => laneFor(a, j.card)).find((m) => m && !m.also);
  const thing = real.filter((j) => lane(j));
  const exact = sharp ? thing.filter((j) => isSharp(j.card, lane(j)!.why, sharp)) : thing;
  return { named, itself: exact.length ? exact : thing };
}

/** How many places each sidequest offers, and how far the next one may be from the last pick. */
export const SPOTS = 20;
const HOP_M = 9_000;
/** "Near me": this close, or a little further when there is too little. Never beyond. */
const NEAR_ME_M = [NEAR_YOU_M, 5_000] as const;

export type Spot<J> = { judged: J; why: string | null };
/**
 * Twenty places at random for one sidequest (ADR-087). `wanted`: what the words meant, or nothing.
 * With `mine`, what this person likes comes in turns, each saying why; without it nothing about them
 * is looked at, and the rarest things come first. Never the same place twice, an everyday place only
 * when there is too little else, and a day stays within reach of the pick before.
 */
export function sidequestSpots<J extends Judged>(
  all: readonly J[],
  opts: {
    wanted: readonly Activity[];
    mine: boolean;
    /** Only what we know is free or under $10. */
    cheap?: boolean;
    /** What they typed, when it names a thing or a place rather than a feeling. */
    said?: string | null;
    today: string;
    /** Shown or picked already, by card key. */
    had: ReadonlySet<string>;
    near: { lat: number; lng: number } | null;
    /** They ticked "Near me", and this is where: nothing far is shown, even if that means fewer. */
    around?: { lat: number; lng: number } | null;
    random: () => number;
  },
): Spot<J>[] {
  const { wanted, mine, today, random } = opts;
  const every = all.filter((j) => j.card.kind === 'place' && j.card.lat != null && j.card.lng != null && !opts.had.has(j.card.key) && (!opts.cheap || j.card.costBand === 'free' || j.card.costBand === 'under_10')); // prettier-ignore
  const { around } = opts;
  const far = (j: J, m: number) => !!around && haversineMetres(around, { lat: j.card.lat!, lng: j.card.lng! }) > m; // prettier-ignore
  const answers = (js: readonly J[]) => (wanted.length ? manyActivities(js, wanted, today).length : js.length); // prettier-ignore
  const closest = every.filter((j) => !far(j, NEAR_ME_M[0]));
  const places = around && answers(closest) < SPOTS ? every.filter((j) => !far(j, NEAR_ME_M[1])) : closest; // prettier-ignore
  const direct = opts.said ? directAnswers(every, opts.said, wanted, today) : { named: [], itself: [] }; // prettier-ignore
  const from = around ?? opts.near;
  const metres = (j: J) => (from ? haversineMetres(from, { lat: j.card.lat!, lng: j.card.lng! }) : 0); // prettier-ignore
  const byNear = (js: readonly J[]) => (from ? [...js].sort((a, b) => metres(a) - metres(b)) : [...js]); // prettier-ignore
  // Asked for the thing near them with none close by: the nearest few there are, and the page says so.
  const inReach = direct.itself.filter((j) => !far(j, NEAR_ME_M[1]));
  const itself = byNear(inReach.length || direct.named.length ? inReach : direct.itself).slice(0, around && !inReach.length ? 5 : undefined); // prettier-ignore
  const few = itself.length <= ALL_OF_IT;
  const lead = [...byNear(direct.named), ...(few ? itself : [])];
  const led = new Set(lead.map((j) => j.card.key));
  const rare = new Map(surprises(places, { today }, new Set(), 400).map((s) => [s.judged.card.key, s.why])); // prettier-ignore
  const about = !few
    ? itself
    : wanted.length
      ? manyActivities(places, wanted, today).slice(0, 400)
      : mine
        ? places.filter((j) => j.personal || rare.has(j.card.key))
        : places.filter((j) => rare.has(j.card.key));
  // Close by there may be few unusual places, so ordinary ones fill the rest, last in the order.
  if (around && !wanted.length && about.length < SPOTS)
    about.push(...places.filter((j) => !about.includes(j)));
  // One nobody is sure of is for someone who asked for it, not for a deal at random.
  const sure = about.filter((j) => !led.has(j.card.key) && !j.card.unsure);
  about.splice(0, about.length, ...(sure.length + lead.length >= SPOTS ? sure : about.filter((j) => !led.has(j.card.key)))); // prettier-ignore
  const near = around ? null : opts.near;
  const close = near ? about.filter((j) => haversineMetres(near, { lat: j.card.lat!, lng: j.card.lng! }) <= HOP_M) : about; // prettier-ignore
  const pool =
    close.length >= SPOTS ? close : [...close, ...about.filter((j) => !close.includes(j))];
  const mix = (js: readonly J[]) =>
    js
      .map((j) => [random(), j] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, j]) => j);
  // Turns: one from each kind of answer, then round again, so twenty are not twenty of one thing.
  const turns = (js: readonly J[], of: (j: J) => string) => {
    const queues = new Map<string, J[]>();
    for (const j of mix(js)) queues.set(of(j), [...(queues.get(of(j)) ?? []), j]);
    const qs = [...queues.values()];
    const most = Math.max(0, ...qs.map((q) => q.length));
    return Array.from({ length: most }, (_, i) => qs.flatMap((q) => q[i] ?? [])).flat();
  };
  const kind = (j: J) => j.lane ?? j.card.niche?.key ?? j.card.placeKind ?? j.card.topic ?? '';
  const special = (j: J) => rare.has(j.card.key) || j.tier === 0;
  const theirs = mine ? turns(pool.filter((j) => j.personal), (j) => (wanted.length ? kind(j) : (j.reason ?? ''))) : []; // prettier-ignore
  const rest = pool.filter((j) => !theirs.includes(j));
  // In turns by kind, the rarest of each kind first; everyday places only after all of those.
  const rarest = (js: readonly J[]) => [...turns(js.filter((j) => rare.has(j.card.key)), kind), ...turns(js.filter((j) => !rare.has(j.card.key)), kind)]; // prettier-ignore
  const inTurn = (js: readonly J[]) => {
    const queues = new Map<string, J[]>();
    for (const j of rarest(js)) queues.set(kind(j), [...(queues.get(kind(j)) ?? []), j]);
    const qs = [...queues.values()];
    return Array.from({ length: Math.max(0, ...qs.map((q) => q.length)) }, (_, i) => qs.flatMap((q) => q[i] ?? [])).flat(); // prettier-ignore
  };
  // Three of a kind at most until every kind has had its turn, and an ordinary chain only at the end.
  const outlets = new Map<string, number>();
  for (const j of every) outlets.set(brandKey(j.card.name), (outlets.get(brandKey(j.card.name)) ?? 0) + 1); // prettier-ignore
  const chain = (j: J) => !special(j) && (outlets.get(brandKey(j.card.name)) ?? 0) >= 4;
  const ordered = [...inTurn(rest.filter(special)), ...inTurn(rest.filter((j) => !special(j) && !chain(j))), ...inTurn(rest.filter(chain))]; // prettier-ignore
  const n = new Map<string, number>();
  const early = ordered.filter((j) => {
    const k = kind(j);
    n.set(k, (n.get(k) ?? 0) + 1);
    return n.get(k)! <= 3 && !chain(j);
  });
  const others = [...early, ...ordered.filter((j) => !early.includes(j))];
  // Theirs first, but always a few they would not have thought of.
  const liked = theirs.slice(0, others.length >= 5 ? 15 : SPOTS);
  const list = oneOfEach([...liked, ...others, ...theirs.slice(liked.length)]);
  // What they named is all there and comes first; only what fills the rest is dealt.
  const named = new Set(direct.named.map((j) => j.card.key));
  const proven = (j: J): 0 | 1 | 2 => {
    const exact = wanted.length
      ? wanted.some((a) => {
          const m = laneFor(a, j.card);
          return !!m && !m.also && m.strong;
        })
      : mayLead(j.card.name, j.card.kinds);
    return exact ? (isSure(j.card) ? 2 : 1) : 0;
  };
  const dealt = [...lead, ...mix(list.slice(0, Math.max(0, SPOTS - lead.length)))];
  // Named first, always. Near them, the nearest first matters more than anything but being right.
  return [
    ...dealt.filter((j) => named.has(j.card.key)),
    ...headFirst(
      dealt.filter((j) => !named.has(j.card.key)),
      proven,
    ),
  ].map((judged) => ({
    judged,
    why: mine && judged.personal ? judged.reason : (rare.get(judged.card.key) ?? null),
  }));
}
