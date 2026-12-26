/**
 * Discovery filters and ordering for listings (spec v2 Phase 3). Pure functions over the list
 * the backend returns, so they run on the device, work offline and are easy to test.
 */
import { create } from 'zustand';

import {
  listingFreshness,
  type AgeBand,
  type CategoryKey,
  type Freshness,
  type OpportunityType,
} from '@kaki/shared';

import type { Listing } from '@/lib/backend';

export type WhenFilter = 'any' | 'today' | 'weekend' | 'week' | 'month';
export type PriceFilter = 'any' | 'free' | 'p0_10' | 'p10_25' | 'p25_50' | 'p50_75' | 'p75';

/** Budget bands in dollars, [from, to). Shared by listings, places and plans. */
export const PRICE_RANGES: Record<Exclude<PriceFilter, 'any' | 'free'>, [number, number]> = {
  p0_10: [0, 10],
  p10_25: [10, 25],
  p25_50: [25, 50],
  p50_75: [50, 75],
  p75: [75, Infinity],
};

export type ListingFilters = {
  query: string;
  types: OpportunityType[];
  categories: CategoryKey[];
  when: WhenFilter;
  price: PriceFilter;
  areas: string[];
  /** Only listings whose age limits fit the viewer's age band. */
  fitsMyAge: boolean;
  /** Also show completed, closed and cancelled listings. */
  includeClosed: boolean;
};

export const EMPTY_FILTERS: ListingFilters = {
  query: '',
  types: [],
  categories: [],
  when: 'any',
  price: 'any',
  areas: [],
  fitsMyAge: false,
  includeClosed: false,
};

export const WHEN_LABELS: Record<WhenFilter, string> = {
  any: 'Any time',
  today: 'Today',
  weekend: 'This weekend',
  week: 'Next 7 days',
  month: 'Next 30 days',
};

export const PRICE_LABELS: Record<PriceFilter, string> = {
  any: 'Any price',
  free: 'Free',
  p0_10: '$0 – $10',
  p10_25: '$10 – $25',
  p25_50: '$25 – $50',
  p50_75: '$50 – $75',
  p75: '$75+',
};

function priceFits(l: Listing, price: PriceFilter): boolean {
  if (price === 'any') return true;
  if (price === 'free') return l.priceType === 'free';
  const [lo, hi] = PRICE_RANGES[price];
  if (lo === 0 && (l.priceType === 'free' || l.priceType === 'donation')) return true;
  return l.priceType === 'paid' && l.priceMin !== null && l.priceMin >= lo && l.priceMin < hi;
}

/** How many filters (beyond search) are on, for the "Filters (3)" button. */
export function activeFilterCount(f: ListingFilters): number {
  return (
    f.types.length +
    f.categories.length +
    f.areas.length +
    (f.when !== 'any' ? 1 : 0) +
    (f.price !== 'any' ? 1 : 0) +
    (f.fitsMyAge ? 1 : 0) +
    (f.includeClosed ? 1 : 0)
  );
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SG = 8 * HOUR;
const sgMidnight = (t: number) => Math.floor((t + SG) / DAY) * DAY - SG;

/** [from, to) window for a date filter, in epoch ms. Weekend = the coming Sat-Sun (or this one). */
export function whenWindow(when: WhenFilter, now: number): [number, number] | null {
  const today = sgMidnight(now);
  switch (when) {
    case 'any':
      return null;
    case 'today':
      return [now, today + DAY];
    case 'week':
      return [now, today + 7 * DAY];
    case 'month':
      return [now, today + 30 * DAY];
    case 'weekend': {
      const weekday = new Date(now + SG).getUTCDay(); // 0 Sun ... 6 Sat
      const sat = weekday === 0 ? today - DAY : today + ((6 - weekday + 7) % 7) * DAY;
      return [Math.max(now, sat), sat + 2 * DAY];
    }
  }
}

/** Does the listing happen (or have a dated occurrence) inside the window? Undated listings never match a date filter. */
function inWindow(l: Listing, [from, to]: [number, number]): boolean {
  const spans: [number, number][] = [];
  if (l.startsAt) {
    const s = Date.parse(l.startsAt);
    spans.push([s, l.endsAt ? Date.parse(l.endsAt) : s + 3 * HOUR]);
  }
  for (const o of l.occurrences) {
    if (o.cancelled) continue;
    const s = Date.parse(o.startsAt);
    spans.push([s, o.endsAt ? Date.parse(o.endsAt) : s + 3 * HOUR]);
  }
  return spans.some(([s, e]) => s < to && e >= from);
}

/** Can someone in this band take part, going by the listing's own age limits? */
export function fitsAgeBand(l: Listing, band: AgeBand | null): boolean {
  if (!band) return true;
  if (band === 'teen') return l.minimumAge === null || l.minimumAge <= 17;
  return l.maximumAge === null || l.maximumAge >= 18;
}

const CLOSED: Freshness[] = ['completed', 'registration_closed', 'cancelled'];

export function isClosed(l: Listing, now: number): boolean {
  return CLOSED.includes(listingFreshness(l, now).state);
}

function matchesQuery(l: Listing, q: string): boolean {
  if (!q) return true;
  const hay = [
    l.title,
    l.organiserName,
    l.category,
    l.area ?? '',
    l.nearestMrt ?? '',
    l.locationName ?? '',
    l.description,
    ...l.tags.map((t) => t.replaceAll('_', ' ')),
    ...l.requiredSkills,
  ]
    .join(' ')
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

export function applyListingFilters(
  list: readonly Listing[],
  f: ListingFilters,
  now: number,
  band: AgeBand | null = null,
): Listing[] {
  const window = whenWindow(f.when, now);
  return list.filter(
    (l) =>
      (f.includeClosed || !isClosed(l, now)) &&
      (!f.types.length || f.types.includes(l.type)) &&
      (!f.categories.length || f.categories.includes(l.categoryKey)) &&
      (!f.areas.length || (l.area !== null && f.areas.includes(l.area))) &&
      priceFits(l, f.price) &&
      (!f.fitsMyAge || fitsAgeBand(l, band)) &&
      (!window || inWindow(l, window)) &&
      matchesQuery(l, f.query.trim()),
  );
}

/**
 * Default order: what needs attention first. Happening now, then deadlines closing soon, then
 * upcoming by date, then ongoing and always-open listings, then anything closed.
 */
export function sortForFeed(list: readonly Listing[], now: number): Listing[] {
  const rank: Record<Freshness, number> = {
    happening_now: 0,
    closing_soon: 1,
    open: 2,
    upcoming: 2,
    registration_not_open: 3,
    always_open: 4,
    registration_closed: 5,
    completed: 6,
    cancelled: 7,
  };
  const key = (l: Listing) => {
    const t = l.registrationDeadline ?? l.startsAt;
    return t ? Date.parse(t) : Number.MAX_SAFE_INTEGER;
  };
  return [...list].sort((a, b) => {
    const ra = rank[listingFreshness(a, now).state];
    const rb = rank[listingFreshness(b, now).state];
    return ra - rb || key(a) - key(b) || a.title.localeCompare(b.title);
  });
}

/** How well a listing fits someone's interests: shared interest keys. */
export function interestOverlap(l: Listing, interests: readonly string[]): number {
  return l.tags.filter((t) => interests.includes(t)).length;
}

/** Closing soon = registration closes within 3 days (the shared freshness rule). */
export const closingSoon = (l: Listing, now: number) =>
  listingFreshness(l, now).state === 'closing_soon';

/** Areas that appear in the list, most common first, for the area chips. */
export function topAreas(list: readonly Listing[], max = 12): string[] {
  const counts = new Map<string, number>();
  for (const l of list) if (l.area) counts.set(l.area, (counts.get(l.area) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([a]) => a);
}

type FilterStore = ListingFilters & {
  set: (patch: Partial<ListingFilters>) => void;
  clear: () => void;
};

/** Shared by Discover and Explore, so an Explore tap opens Discover already filtered. */
export const useListingFilters = create<FilterStore>((set) => ({
  ...EMPTY_FILTERS,
  set: (patch) => set(patch),
  clear: () => set(EMPTY_FILTERS),
}));

/**
 * Made by the community: posted by people and organisers themselves, not curated by our team
 * (founder focus 2026-12-09: promote community events). These lead the Ideas tab.
 */
export function isCommunityMade(l: Pick<Listing, 'sourceType'>): boolean {
  return l.sourceType === 'community' || l.sourceType === 'organiser';
}
