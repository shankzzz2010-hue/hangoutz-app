/** "Plan my day around these": what someone picked in Explore, as stops the planner can keep. */
import { aiPlanner, placeCostBand } from '@kaki/shared';

import type { DraftItem, EditableStop, Listing, Place, StopLocation } from '@/lib/backend';
import { sgDate } from '@/lib/backend/exploreEntries';

export type Pin = { lat: number; lng: number };
/** `pin`: where an event is held. Undefined while the map is still being asked. */
type Found = { item: DraftItem; place?: Place; listing?: Listing; pin?: Pin | null };

export function findItem(
  item: DraftItem,
  places: readonly Place[] | undefined,
  listings: readonly Listing[] | undefined,
): Found {
  if (item.kind === 'place') return { item, place: places?.find((p) => p.id === item.id) };
  const listing = listings?.find((l) => l.id === item.id);
  return { item, listing, pin: listing ? knownPin(listing, places ?? []) : null };
}
export const nameOf = (f: Found) => f.place?.name ?? f.listing?.title ?? null;

const days = (l: Listing) =>
  l.startsAt ? { from: sgDate(l.startsAt), to: sgDate(l.endsAt ?? l.startsAt) } : null;

/** Its own pin, our record of a place with that very name, or the middle of the area it names. */
function knownPin(l: Listing, places: readonly Place[]): Pin | null | undefined {
  const at = (p: Pin) => ({ lat: p.lat, lng: p.lng });
  if (l.lat != null && l.lng != null) return { lat: l.lat, lng: l.lng };
  const name = l.locationName?.trim().toLowerCase();
  if (!name) return null;
  const same = places.find((p) => p.name.toLowerCase() === name);
  if (same) return at(same);
  const area = aiPlanner.areaSearch(name);
  return area ? at(area) : undefined;
}

/** The map result that is really the place asked for: every word of the name is in it. */
export function mapPin(
  name: string,
  hits: readonly { name: string; lat: number | null; lng: number | null }[],
): Pin | null {
  const need = aiPlanner.wordsOf(name);
  const hit = hits.find((h) => {
    const has = aiPlanner.wordsOf(h.name);
    return h.lat != null && h.lng != null && need.length && need.every((w) => has.includes(w));
  });
  return hit ? { lat: hit.lat!, lng: hit.lng! } : null;
}

/** Why something cannot go in a day plan yet, or null when it can. */
export function whyNot(f: Found, today: string): string | null {
  if (f.place) return null;
  const l = f.listing;
  if (!l) return 'It is not on Hangoutz any more.';
  const on = days(l);
  if (!on) return 'Its dates are not out yet.';
  if (on.to < today) return 'It is over.';
  if (f.pin === null) return 'It has no single place to put on the map.';
  return null;
}

/** The days every event in the list is on, inclusive; null when they never meet. */
export function sharedDays(
  found: readonly Found[],
  today: string,
): { from: string; to: string | null } | null {
  let from = today;
  let to: string | null = null;
  for (const f of found) {
    const on = f.listing ? days(f.listing) : null;
    if (!on) continue;
    if (on.from > from) from = on.from;
    if (to === null || on.to < to) to = on.to;
  }
  return to !== null && to < from ? null : { from, to };
}

export function asCandidate(f: Found, now: string): aiPlanner.Candidate | null {
  if (f.place) {
    const p = f.place;
    return aiPlanner.candidateFromCatalogue(
      {
        id: p.id,
        name: p.name,
        category: p.category,
        address: p.address,
        lat: p.lat,
        lng: p.lng,
        cost_band: placeCostBand(p.priceBand),
        photo_path: p.photoUrl ?? null,
        photo_representative: p.photoRepresentative,
        indoor: p.indoor,
        weather: p.weather ?? null,
        description: p.description,
      },
      now,
      (url) => url,
    );
  }
  const l = f.listing;
  const on = l && days(l);
  const at = f.pin;
  if (!l || !on || !at) return null;
  return aiPlanner.candidateFromEvent(
    {
      id: l.id,
      title: l.title,
      category: l.categoryKey,
      location_name: l.locationName,
      address: l.address,
      lat: at.lat,
      lng: at.lng,
      starts_on: on.from,
      ends_on: on.to,
      starts_at: l.startsAt,
      ends_at: l.endsAt,
      price_type: l.priceType,
      price_min: l.priceMin,
      price_max: l.priceMax,
      external_information_url: l.informationUrl,
      source_url: l.sourceUrl,
      verified_at: l.verifiedAt,
    },
    { from: on.from, to: on.to },
    { ...at, address: l.address },
    now,
  );
}

/** As the last stop of a plan that exists already, an hour after the one before it. */
export function asStop(f: Found, before: readonly EditableStop[]): EditableStop | null {
  const l = f.listing;
  const location: StopLocation | null = f.place
    ? {
        placeId: f.place.id,
        name: f.place.name,
        address: f.place.address,
        lat: f.place.lat,
        lng: f.place.lng,
      }
    : l
      ? {
          placeId: null,
          name: l.title,
          address: l.address,
          lat: f.pin?.lat ?? null,
          lng: f.pin?.lng ?? null,
        }
      : null;
  if (!location) return null;
  const last = before.at(-1);
  return {
    startsAt: last?.startsAt
      ? new Date(Date.parse(last.startsAt) + (last.durationMinutes ?? 60) * 60_000).toISOString()
      : null,
    location,
    note: null,
    durationMinutes: 60,
    costPerPerson: null,
    costUnverified: true,
    alternatives: [],
    listingId: l?.id ?? null,
    origin: 'user',
  };
}
