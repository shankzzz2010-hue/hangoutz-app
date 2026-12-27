/**
 * The Explore feed built in the app from places and listings (ADR-054). Demo mode always uses
 * it; the Supabase backend uses it only until migration 20261224000002 (`explore_feed()`) is
 * applied, after which filtering and paging happen in the database.
 */
import {
  exploreFeed,
  inferPlaceWeather,
  listingCostBand,
  placeCostBand,
  placeTopic,
  type CategoryKey,
  type ExploreContext,
  type ExploreEntry,
  type ExploreFilters,
  EXPLORE_TOPICS,
  NICHE_BY_KEY,
} from '@kaki/shared';

import type { Backend, ExploreItem, ExplorePage, Listing, Place } from './types';

const TOPIC_KEYS = new Set<string>([...EXPLORE_TOPICS.map((t) => t.key), 'environment']);

/** A timestamp's date in Singapore, YYYY-MM-DD. */
export function sgDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

export function placeEntry(p: Place): ExploreEntry {
  const niche = p.niche ? NICHE_BY_KEY.get(p.niche) : null;
  return {
    kind: 'place',
    id: p.id,
    title: p.name,
    haystack: `${p.name} ${niche?.label ?? ''} ${p.area} ${p.address}`.toLowerCase(),
    topic: niche?.topic ?? placeTopic(p.kind),
    weather: p.weather ?? inferPlaceWeather({ indoor: p.indoor, kind: p.kind }),
    costBand: p.priceKnown === false ? null : placeCostBand(p.priceBand),
    startsOn: null,
    endsOn: null,
    hasPhoto: !!p.photoUrl,
  };
}

export function listingEntry(l: Listing): ExploreEntry {
  return {
    kind: 'event',
    id: l.id,
    title: l.title,
    haystack: `${l.title} ${l.locationName ?? ''} ${l.area ?? ''} ${l.organiserName}`.toLowerCase(),
    topic: TOPIC_KEYS.has(l.categoryKey) ? l.categoryKey : null,
    weather: l.weather ?? null,
    costBand: listingCostBand(l),
    startsOn: l.startsAt ? sgDate(l.startsAt) : null,
    endsOn: l.endsAt ? sgDate(l.endsAt) : l.startsAt ? sgDate(l.startsAt) : null,
    hasPhoto: !!l.imageUrl,
  };
}

/** Listings Explore shows: published, not projects, not samples. */
export function exploreListing(l: Listing): boolean {
  return l.status === 'published' && l.type !== 'project' && !l.isSample;
}

export async function clientExploreFeed(
  b: Backend,
  f: ExploreFilters,
  page: { offset: number; limit: number },
  signedIn: boolean,
): Promise<ExplorePage> {
  const [places, listings] = await Promise.all([b.places.list(), b.listings.list()]);
  const shownPlaces = places.filter((p) => !p.name.startsWith('SAMPLE'));
  const shownListings = listings.filter(exploreListing);
  const ctx: ExploreContext = { friendItems: new Set(), forYouTopics: new Set() };
  if (signedIn && (f.friends || f.forYou)) {
    const [friendHearts, interested, mine, activity] = await Promise.all([
      b.places.friendHearts(),
      b.listings.friendsInterested(shownListings.map((l) => l.id)),
      b.places.myHearts(),
      b.listings.myActivity(),
    ]);
    const friendItems = new Set<string>();
    for (const [id, people] of friendHearts) if (people.length) friendItems.add(`place:${id}`);
    for (const [id, people] of interested) if (people.length) friendItems.add(`event:${id}`);
    const topics = new Set<CategoryKey>();
    for (const p of shownPlaces) {
      const t = mine.has(p.id) ? placeTopic(p.kind) : null;
      if (t) topics.add(t);
    }
    for (const l of shownListings) if (activity.has(l.id)) topics.add(l.categoryKey);
    ctx.friendItems = friendItems;
    ctx.forYouTopics = topics;
  }
  const byId = new Map<string, ExploreItem>();
  for (const p of shownPlaces)
    byId.set(`place:${p.id}`, { kind: 'place', place: p, section: 'main' });
  for (const l of shownListings)
    byId.set(`event:${l.id}`, { kind: 'event', listing: l, section: 'main' });
  const today = sgDate(new Date());
  const entries = [...shownPlaces.map(placeEntry), ...shownListings.map(listingEntry)];
  const res = exploreFeed(entries, f, today, page, ctx);
  return {
    items: res.items.map((e) => ({ ...byId.get(`${e.kind}:${e.id}`)!, section: e.section })),
    total: res.total,
    counts: res.counts,
    today,
  };
}

export type ExploreHighlights = { fresh: ExploreItem[]; trending: ExploreItem[] };

/**
 * Explore's "New" and "Trending" rows. New: the places and events most recently added (by the
 * day they were added; on the same day, ones with a photo of the place itself first). Trending:
 * backend.explore.trending(), which only counts real hearts and saves. No counts are shown, and
 * an event that is over never appears.
 */
export async function exploreHighlights(b: Backend, limit = 12): Promise<ExploreHighlights> {
  const [places, listings, trendingIds] = await Promise.all([
    b.places.list(),
    b.listings.list(),
    b.explore.trending().catch(() => []),
  ]);
  const today = sgDate(new Date());
  const shownPlaces = places.filter((p) => !p.name.startsWith('SAMPLE'));
  const shownListings = listings.filter((l) => {
    if (!exploreListing(l)) return false;
    const e = listingEntry(l);
    return !e.endsOn || e.endsOn >= today;
  });

  const dated: { item: ExploreItem; day: string; at: string; photo: number }[] = [];
  for (const p of shownPlaces)
    dated.push({
      item: { kind: 'place', place: p, section: 'main' },
      day: sgDate(p.createdAt),
      at: p.createdAt,
      photo: p.photoUrl ? (p.photoRepresentative ? 1 : 2) : 0,
    });
  for (const l of shownListings)
    if (l.createdAt)
      dated.push({
        item: { kind: 'event', listing: l, section: 'main' },
        day: sgDate(l.createdAt),
        at: l.createdAt,
        photo: l.imageUrl ? (l.imageRepresentative ? 1 : 2) : 0,
      });
  dated.sort((a, b) => b.day.localeCompare(a.day) || b.photo - a.photo || b.at.localeCompare(a.at));
  const fresh = dated.slice(0, limit).map((d) => d.item);

  const placeById = new Map(shownPlaces.map((p) => [p.id, p]));
  const listingById = new Map(shownListings.map((l) => [l.id, l]));
  const trending: ExploreItem[] = [];
  for (const t of trendingIds) {
    if (t.kind === 'place') {
      const place = placeById.get(t.id);
      if (place) trending.push({ kind: 'place', place, section: 'main' });
    } else {
      const listing = listingById.get(t.id);
      if (listing) trending.push({ kind: 'event', listing, section: 'main' });
    }
    if (trending.length >= limit) break;
  }
  return { fresh, trending };
}
