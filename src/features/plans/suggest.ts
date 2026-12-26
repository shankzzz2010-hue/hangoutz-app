import {
  suggestPlaces,
  type PlaceTag,
  type PriceBand,
  type Suggestion,
  type SuggestionResult,
} from '@kaki/shared';

import type { Person, Place } from '@/lib/backend';

export type SuggestArgs = {
  seed: string;
  now: Date;
  places: readonly Place[];
  hearts: ReadonlySet<string>;
  visits: ReadonlyMap<string, string>;
  /** place id -> friends who hearted it (all friends). */
  friendHearts: ReadonlyMap<string, readonly Person[]>;
  /** Ids of the people invited. Empty = the plan is open to everyone, so all friends count. */
  audienceIds: readonly string[];
  budgetMax: PriceBand | null;
  areas: readonly string[];
  tags: readonly PlaceTag[];
  startsAt: Date | null;
  /** The creator's free-time interests. */
  interests?: readonly string[];
};

export type Suggestions = SuggestionResult & {
  /** Every eligible place, best first: the pool used for "swap". */
  ranked: Suggestion[];
};

/**
 * Runs the shared scoring algorithm (packages/shared/scoring.ts) on the device: the places
 * list is already cached, so suggestions appear instantly and the creator can swap freely.
 * The create-plan edge function re-validates the chosen options on the server.
 */
export function buildSuggestions(a: SuggestArgs): Suggestions {
  const audience = new Set(a.audienceIds);
  const friendIds = new Map<string, string[]>();
  const everyone = new Set<string>();
  for (const [placeId, people] of a.friendHearts) {
    const ids = people.map((p) => p.id).filter((id) => audience.size === 0 || audience.has(id));
    ids.forEach((id) => everyone.add(id));
    if (ids.length) friendIds.set(placeId, ids);
  }
  const input = {
    seed: a.seed,
    now: a.now,
    filters: { budgetMax: a.budgetMax, areas: a.areas, tags: a.tags, startsAt: a.startsAt },
    places: a.places.map((p) => ({
      id: p.id,
      category: p.category,
      area: p.area,
      priceBand: p.priceBand,
      tags: p.tags,
      status: 'active' as const,
      walkMinutes: p.walkMinutes ?? null,
      openingHours: p.openingHours,
      createdAt: p.createdAt,
    })),
    creatorHearts: a.hearts,
    creatorVisits: a.visits,
    friendHearts: friendIds,
    audienceSize: audience.size || everyone.size,
    creatorInterests: a.interests ?? [],
  };
  const top = suggestPlaces(input);
  const all = suggestPlaces(input, a.places.length);
  return { ...top, ranked: all.suggestions };
}
