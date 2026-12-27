// GENERATED from packages/shared/src/explore.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Explore feed rules (master overhaul 2026-12-18, ADR-054): one feed of places and events with
 * one card system, topic tiles, weather and budget filters, and a fixed order.
 *
 * The database function `explore_feed()` (migration 20261224000002) mirrors these functions; a
 * SQL test checks the same cases. Demo mode runs these directly.
 */
import type { CategoryKey } from './opportunities.ts';
import { PLACE_KIND_BY_KEY, themeOfKind } from './placeKinds.ts';

export const WEATHERS = ['indoor', 'sheltered', 'outdoor'] as const;
export type Weather = (typeof WEATHERS)[number];
export const WEATHER_LABELS: Record<Weather, string> = {
  indoor: 'Indoors, air-con',
  sheltered: 'Covered, no rain',
  outdoor: 'Outdoors',
};

export const COST_BANDS = ['free', 'under_10', 'under_25', 'over_25'] as const;
export type CostBand = (typeof COST_BANDS)[number];
export const COST_BAND_LABELS: Record<CostBand, string> = {
  free: 'Free',
  under_10: 'Under $10',
  under_25: 'Under $25',
  over_25: '$25+',
};

/** Budget filter chips. A budget includes everything cheaper ("Under $25" includes free). */
export const BUDGET_FILTERS = ['free', 'under_10', 'under_25'] as const;
export type BudgetFilter = (typeof BUDGET_FILTERS)[number];
const BUDGET_INCLUDES: Record<BudgetFilter, readonly CostBand[]> = {
  free: ['free'],
  under_10: ['free', 'under_10'],
  under_25: ['free', 'under_10', 'under_25'],
};

/** The "What are you into?" tiles, in order, with their short labels. */
export type TopicKey = Exclude<CategoryKey, 'environment'>;
/** The planet and giving back are one topic (founder, 2026-12-28): a clean-up is both. */
export const topicOf = (t: CategoryKey): TopicKey => (t === 'environment' ? 'social_impact' : t);
export const EXPLORE_TOPICS: readonly { key: TopicKey; label: string }[] = [
  { key: 'music_performance', label: 'Music' },
  { key: 'food', label: 'Food & Drink' },
  { key: 'sports_fitness', label: 'Sports' },
  { key: 'games_hobbies', label: 'Hobbies' },
  { key: 'arts_culture', label: 'Arts' },
  { key: 'community', label: 'Community' },
  { key: 'outdoors', label: 'Outdoors' },
  { key: 'education', label: 'Learning' },
  { key: 'social_impact', label: 'Giving Back & Planet' },
];

/** Which topic a place belongs to, from its kind. Malls and shopping have none. */
export function placeTopic(kind: string | null | undefined): CategoryKey | null {
  if (kind === 'library' || kind === 'study') return 'education';
  if (kind === 'community_space') return 'community';
  if (kind === 'cinema') return 'music_performance';
  switch (themeOfKind(kind)) {
    case 'food':
      return 'food';
    case 'nature':
      return 'outdoors';
    case 'heritage':
      return 'arts_culture';
    case 'active':
      return 'sports_fitness';
    case 'play':
    case 'make':
      return 'games_hobbies';
    default:
      return null;
  }
}

const OUTDOOR_KINDS = new Set([
  'reserve',
  'coast',
  'garden',
  'allotment',
  'therapeutic',
  'playground',
  'park',
  'fitness',
  'golf',
]);
const INDOOR_KINDS = new Set([
  'library',
  'mall',
  'cinema',
  'escape_room',
  'vr',
  'arcade',
  'casino',
  'museum',
]);

/** The weather backfill of migration 20261224000001, for data that predates the column. */
export function inferPlaceWeather(p: { indoor: boolean; kind: string | null }): Weather | null {
  if (p.indoor) return 'indoor';
  if (p.kind === 'hawker') return 'sheltered';
  if (p.kind && OUTDOOR_KINDS.has(p.kind)) return 'outdoor';
  if (p.kind && INDOOR_KINDS.has(p.kind)) return 'indoor';
  return null;
}

/** places.cost_band (generated column). */
export function placeCostBand(priceBand: number): CostBand {
  return priceBand === 0
    ? 'free'
    : priceBand === 1
      ? 'under_10'
      : priceBand === 2
        ? 'under_25'
        : 'over_25';
}

/** opportunities.cost_band (generated column). */
export function listingCostBand(p: {
  priceType: string | null;
  priceMin: number | null;
  priceMax: number | null;
}): CostBand | null {
  if (p.priceType === 'free') return 'free';
  if (p.priceMax != null) {
    if (p.priceMax === 0) return 'free';
    if (p.priceMax <= 10) return 'under_10';
    if (p.priceMax <= 25) return 'under_25';
    return 'over_25';
  }
  if (p.priceMin != null && p.priceMin > 25) return 'over_25';
  return null;
}

export type ExploreType = 'all' | 'place' | 'event';

export interface ExploreFilters {
  type: ExploreType;
  /** Selected topic tiles. An item matches if it is in any of them. */
  topics: readonly CategoryKey[];
  weather: Weather | null;
  budget: BudgetFilter | null;
  query: string;
  /** Only items a friend has hearted (places) or is interested in (events). */
  friends: boolean;
  /** Only items in topics the user has hearted or shown interest in. */
  forYou: boolean;
}

export const EMPTY_EXPLORE_FILTERS: ExploreFilters = {
  type: 'all',
  topics: [],
  weather: null,
  budget: null,
  query: '',
  friends: false,
  forYou: false,
};

export interface ExploreEntry {
  kind: 'place' | 'event';
  id: string;
  title: string;
  /** Lowercased text searched by the query box (title, area, venue). */
  haystack: string;
  topic: CategoryKey | null;
  weather: Weather | null;
  costBand: CostBand | null;
  /** Singapore dates, YYYY-MM-DD. Places have none. */
  startsOn: string | null;
  endsOn: string | null;
  /** Places with a real photo come first among places. */
  hasPhoto: boolean;
}

export interface ExploreContext {
  /** Items (by `kind:id`) a friend hearted or is interested in. */
  friendItems: ReadonlySet<string>;
  forYouTopics: ReadonlySet<CategoryKey>;
}

const NO_CONTEXT: ExploreContext = { friendItems: new Set(), forYouTopics: new Set() };

/**
 * AND across filter kinds. A null weather or cost never hides an item unless that filter is on.
 * `ignoreTopics` is for the tile counts, which show what each tile would add.
 */
export function matchesExplore(
  e: ExploreEntry,
  f: ExploreFilters,
  ctx: ExploreContext = NO_CONTEXT,
  ignoreTopics = false,
): boolean {
  if (f.type !== 'all' && e.kind !== f.type) return false;
  if (!ignoreTopics && f.topics.length > 0 && (!e.topic || !f.topics.includes(topicOf(e.topic))))
    return false;
  if (f.weather && e.weather !== f.weather) return false;
  if (f.budget && (!e.costBand || !BUDGET_INCLUDES[f.budget].includes(e.costBand))) return false;
  const q = f.query.trim().toLowerCase();
  if (q && !q.split(/\s+/).every((w) => e.haystack.includes(w))) return false;
  if (f.friends && !ctx.friendItems.has(`${e.kind}:${e.id}`)) return false;
  if (f.forYou && (!e.topic || !ctx.forYouTopics.has(e.topic))) return false;
  return true;
}

export type ExploreSection = 'main' | 'tbc';
export interface OrderedEntry extends ExploreEntry {
  section: ExploreSection;
}

/**
 * Dated events soonest first (one running today counts as today), one place after each event,
 * then the remaining places, then undated events under "Date to be confirmed". Events that have
 * ended are left out.
 */
export function orderExplore(entries: readonly ExploreEntry[], today: string): OrderedEntry[] {
  const dated: ExploreEntry[] = [];
  const undated: ExploreEntry[] = [];
  const places: ExploreEntry[] = [];
  for (const e of entries) {
    if (e.kind === 'place') places.push(e);
    else if (!e.startsOn) undated.push(e);
    else if ((e.endsOn ?? e.startsOn) >= today) dated.push(e);
  }
  const effective = (e: ExploreEntry) => (e.startsOn! < today ? today : e.startsOn!);
  dated.sort(
    (a, b) =>
      effective(a).localeCompare(effective(b)) ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id),
  );
  places.sort(
    (a, b) =>
      Number(b.hasPhoto) - Number(a.hasPhoto) ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id),
  );
  undated.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const out: OrderedEntry[] = [];
  let p = 0;
  for (const e of dated) {
    out.push({ ...e, section: 'main' });
    if (p < places.length) out.push({ ...places[p++]!, section: 'main' });
  }
  while (p < places.length) out.push({ ...places[p++]!, section: 'main' });
  for (const e of undated) out.push({ ...e, section: 'tbc' });
  return out;
}

/** "Now · until 3 Jan" only when real dates show the event is running today. */
export function runningLabel(
  e: { startsOn: string | null; endsOn: string | null },
  today: string,
): string | null {
  if (!e.startsOn || !e.endsOn || e.endsOn === e.startsOn) return null;
  if (e.startsOn > today || e.endsOn < today) return null;
  const [y, m, d] = e.endsOn.split('-').map(Number) as [number, number, number];
  const month = new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-GB', {
    month: 'short',
    timeZone: 'UTC',
  });
  return `Now · until ${d} ${month}`;
}

/** Tile counts under the current filters (topics ignored, so each tile shows what it holds). */
export function topicCounts(
  entries: readonly ExploreEntry[],
  f: ExploreFilters,
  today: string,
  ctx: ExploreContext = NO_CONTEXT,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const e of orderExplore(entries, today)) {
    if (!e.topic || !matchesExplore(e, f, ctx, true)) continue;
    counts[e.topic] = (counts[e.topic] ?? 0) + 1;
  }
  return counts;
}

/** Filter, order and page in one call: what `explore_feed()` returns. */
export function exploreFeed(
  entries: readonly ExploreEntry[],
  f: ExploreFilters,
  today: string,
  page: { offset: number; limit: number },
  ctx: ExploreContext = NO_CONTEXT,
): { items: OrderedEntry[]; total: number; counts: Record<string, number> } {
  const all = orderExplore(
    entries.filter((e) => matchesExplore(e, f, ctx)),
    today,
  );
  return {
    items: all.slice(page.offset, page.offset + page.limit),
    total: all.length,
    counts: topicCounts(entries, f, today, ctx),
  };
}

/** Number of filters the sheet shows as active (type, topics and query are shown elsewhere). */
export function sheetFilterCount(f: ExploreFilters): number {
  return Number(!!f.weather) + Number(!!f.budget) + Number(f.friends) + Number(f.forYou);
}

/** Single-select chips toggle off when tapped again. */
export function toggle<T>(current: T | null, value: T): T | null {
  return current === value ? null : value;
}

export function kindLabel(kind: string | null | undefined): string | null {
  return kind ? (PLACE_KIND_BY_KEY.get(kind)?.label ?? null) : null;
}
