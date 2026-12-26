import { buildPlan, type PlanCandidate, type PlannerInput } from '@kaki/shared';

import { exploreListing, listingEntry, placeEntry } from './exploreEntries';
import type { Backend, Listing, Person, Place, PlannerResult } from './types';

/**
 * Planner candidates built in the app from the places and listings it already loaded (the same
 * rows the database would return, with the same visibility rules). Used by demo mode, and by the
 * live app until the `generate-plan` edge function and `plan_candidates()` are deployed.
 */
export function candidatesFromApp(
  places: readonly Place[],
  listings: readonly Listing[],
  myHearts: ReadonlySet<string>,
  friendHearts: ReadonlyMap<string, readonly Person[]>,
): PlanCandidate[] {
  const out: PlanCandidate[] = [];
  for (const p of places) {
    if (p.name.startsWith('SAMPLE')) continue;
    const e = placeEntry(p);
    out.push({
      kind: 'place',
      id: p.id,
      name: p.name,
      area: p.area || null,
      lat: p.lat,
      lng: p.lng,
      topic: e.topic,
      tags: [...p.tags],
      weather: e.weather,
      costBand: e.costBand,
      priceMin: null,
      priceMax: null,
      nearestMrt: p.nearestMrtName ?? null,
      walkMinutes: p.walkMinutes ?? null,
      startsAt: null,
      endsAt: null,
      heartedByMe: myHearts.has(p.id),
      friendHearts: friendHearts.get(p.id)?.length ?? 0,
      hasPhoto: !!p.photoUrl,
      placeKind: p.kind,
    });
  }
  for (const l of listings) {
    // Events with a place and a date only, open to teens (13+), like plan_candidates().
    if (!exploreListing(l) || l.lat == null || l.lng == null || !l.startsAt) continue;
    if ((l.minimumAge ?? 0) > 13) continue;
    const e = listingEntry(l);
    out.push({
      kind: 'event',
      id: l.id,
      name: l.title,
      area: l.area,
      lat: l.lat,
      lng: l.lng,
      topic: e.topic,
      tags: [],
      weather: e.weather,
      costBand: e.costBand,
      priceMin: l.priceMin,
      priceMax: l.priceMax,
      nearestMrt: l.nearestMrt,
      walkMinutes: null,
      startsAt: l.startsAt,
      endsAt: l.endsAt ?? null,
      heartedByMe: false,
      friendHearts: 0,
      hasPhoto: !!l.imageUrl,
    });
  }
  return out;
}

/** The ranker's plan, made on the device from the backend's own lists. */
export async function localPlan(
  b: Backend,
  input: PlannerInput,
  signedIn: boolean,
): Promise<PlannerResult> {
  const [places, listings, mine, theirs] = await Promise.all([
    b.places.list(),
    b.listings.list(),
    signedIn ? b.places.myHearts() : Promise.resolve(new Set<string>()),
    signedIn ? b.places.friendHearts() : Promise.resolve(new Map<string, Person[]>()),
  ]);
  const built = buildPlan(candidatesFromApp(places, listings, mine, theirs), input);
  return built.ok
    ? { plan: built.plan, rejected: null, source: 'device' }
    : { plan: null, rejected: built.rejected, source: 'device' };
}
