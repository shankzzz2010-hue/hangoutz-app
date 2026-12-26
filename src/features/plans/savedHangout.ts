import { PLACE_KIND_BY_KEY, RESPONSE_LABELS, type CostRange } from '@kaki/shared';

import type { Listing, Place, PlanDetail } from '@/lib/backend';

import type { HangoutPerson, HangoutStop } from './HangoutPlan';

/** Our catalogue's categories, in the planner's words. */
const CATEGORY: Record<string, string> = {
  hawker: 'food_court',
  restaurant: 'restaurant',
  dessert: 'cafe',
  cafe: 'cafe',
  outdoor: 'park',
  museum: 'museum',
  sport: 'activity',
  workshop: 'activity',
  shopping: 'shopping',
};

/** One place, so one word: our kinds are named for lists ("Museums & galleries"). */
const ONE: Record<string, string> = {
  hawker: 'Hawker centre',
  cafe: 'Cafe',
  restaurant: 'Restaurant',
  dessert: 'Dessert',
  bar: 'Bar',
  reserve: 'Nature reserve',
  coast: 'By the sea',
  garden: 'Garden',
  allotment: 'Allotment garden',
  therapeutic: 'Therapeutic garden',
  playground: 'Nature playground',
  park: 'Park',
  museum: 'Museum',
  historic: 'Historic site',
  worship: 'Place of worship',
  pool: 'Pool',
  court: 'Sports hall',
  stadium: 'Sports centre',
  fitness: 'Fitness corner',
  attraction: 'Attraction',
  escape_room: 'Escape room',
  arcade: 'Games',
  cinema: 'Cinema',
  kids_play: 'Play space',
  casino: 'Casino (21+)',
  library: 'Library',
  study: 'Study spot',
  community_space: 'Public space',
  workshop: 'Workshop',
  mall: 'Mall',
  landmark: 'Landmark',
};

const FOOD_KINDS = new Set(['hawker', 'cafe', 'bar', 'food_court', 'restaurant']);

/** "HH:MM" in Singapore time for an ISO instant. */
export function sgClock(iso: string): string {
  return new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(11, 16);
}

/** YYYY-MM-DD in Singapore time for an ISO instant. */
export function sgDay(iso: string): string {
  return new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10);
}

/** The note the day planner saves with a stop: what it is, how long, and the estimated price. */
export function stopNote(kind: string, minutes: number, cost: CostRange | null): string {
  let price = '';
  if (cost?.max === 0) price = ' · free';
  else if (cost)
    price = ` · about $${cost.min}${cost.max != null ? ` to $${cost.max}` : ' or more'} each (estimate)`;
  return `${kind[0]!.toUpperCase()}${kind.slice(1)} · ${minutes} min${price}`;
}

// The first part is what the person asked for ("Beach", "Korean lunch"), or just the kind of stop.
const NOTE = /^(?!For )([^·]{2,40}) · (\d{1,3}) min(?: · (free|about \$(\d+)(?: to \$(\d+))?))?/;
const FOOD = /^(meal|food)$|\b(breakfast|brunch|lunch|dinner|supper|dessert|coffee)\b/i;
function plannerNote(note: string | null): {
  minutes: number | null;
  cost: CostRange | null;
  food: boolean;
  what: string | null;
} {
  const m = NOTE.exec(note ?? '');
  if (!m) return { minutes: null, cost: null, food: false, what: null };
  let cost: CostRange | null = null;
  if (m[3] === 'free') cost = { min: 0, max: 0, verified: false };
  else if (m[4]) cost = { min: Number(m[4]), max: m[5] ? Number(m[5]) : null, verified: false };
  return { minutes: Number(m[2]), cost, food: FOOD.test(m[1]!), what: m[1]! };
}

/**
 * A saved plan's stops in the hangout layout. Lengths and costs come from the stop details the
 * plan stored; without them, a stop lasts until the next one starts (or an hour) and its cost is
 * shown as not known. The time between stops is only that: how long the journey takes comes from the
 * routing service, never from the gap.
 */
export function savedHangoutStops(
  plan: Pick<PlanDetail, 'stops' | 'collab'>,
  places: readonly Place[] | undefined,
  listings: readonly Listing[] | undefined,
): HangoutStop[] {
  const placeById = new Map((places ?? []).map((p) => [p.id, p]));
  const listingById = new Map((listings ?? []).map((l) => [l.id, l]));
  const stops = [...plan.stops].sort((a, b) => a.position - b.position);
  let clock = '10:00';
  return stops.map((s, i) => {
    const extra = plan.collab.stopExtras[s.id];
    const next = stops[i + 1];
    const start = s.startsAt ? sgClock(s.startsAt) : clock;
    const startMs = s.startsAt ? Date.parse(s.startsAt) : null;
    const nextMs = next?.startsAt ? Date.parse(next.startsAt) : null;
    const gap = startMs != null && nextMs != null ? Math.round((nextMs - startMs) / 60_000) : null;
    const said = plannerNote(s.note);
    const duration =
      extra?.durationMinutes ?? said.minutes ?? (gap != null && gap > 0 ? Math.min(gap, 600) : 60);
    const travel =
      gap != null && gap - duration > 0 && gap - duration <= 240 ? gap - duration : null;
    const [h = 0, m = 0] = start.split(':').map(Number);
    const end = h * 60 + m + duration + (travel ?? 0);
    clock = `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;

    const place = s.location.placeId ? placeById.get(s.location.placeId) : undefined;
    const listing = extra?.listingId ? listingById.get(extra.listingId) : undefined;
    const cost: CostRange | null =
      extra?.costPerPerson != null
        ? { min: extra.costPerPerson, max: extra.costPerPerson, verified: !extra.costUnverified }
        : said.cost;
    const activity = /^For (.{1,60}?) · /.exec(s.note ?? '')?.[1] ?? null;
    return {
      id: listing?.id ?? place?.id ?? s.id,
      kind: listing ? 'event' : 'place',
      name: s.location.name,
      start,
      durationMinutes: duration,
      googlePlaceId: extra?.googlePlaceId ?? null,
      placeId: place?.id ?? null,
      type: listing
        ? 'Event'
        : said.what && !/^(activity|rest|fixed)$/i.test(said.what)
          ? said.what
          : ((place?.kind ? (ONE[place.kind] ?? PLACE_KIND_BY_KEY.get(place.kind)?.label) : null) ??
            (activity ? activity[0]!.toUpperCase() + activity.slice(1) : 'Stop')),
      about: {
        category: place ? (CATEGORY[place.category] ?? 'other') : null,
        tags: [place?.kind, activity].filter((x): x is string => !!x),
        // Our "indoor" is only a fact when it says yes: it is no by default.
        indoor: place?.indoor ? true : null,
        kind: said.food ? 'meal' : said.what === 'Movie' ? 'movie' : 'activity',
      },
      travelToNextMinutes: null,
      gapToNextMinutes: next ? travel : null,
      cost,
      activity,
      why: null,
      area: place?.area ?? listing?.area ?? null,
      address: s.location.address ?? place?.address ?? listing?.address ?? null,
      mrt: s.meta?.nearestMrtName ?? place?.nearestMrtName ?? listing?.nearestMrt ?? null,
      walkMinutes: s.meta?.walkMinutes ?? place?.walkMinutes ?? null,
      lat: s.location.lat ?? place?.lat ?? listing?.lat ?? null,
      lng: s.location.lng ?? place?.lng ?? listing?.lng ?? null,
      photoUrl: place
        ? (place.photoThumbUrl ?? place.photoUrl ?? null)
        : listing
          ? (listing.imageThumbUrl ?? listing.imageUrl ?? null)
          : (s.meta?.photoUrl ?? null),
      photoRepresentative: place
        ? !!place.photoRepresentative
        : listing
          ? !!listing.imageRepresentative
          : false,
      food: place
        ? FOOD_KINDS.has(place.kind ?? '') ||
          ['hawker', 'cafe', 'restaurant', 'dessert'].includes(place.category)
        : said.food,
    };
  });
}

/** The plan's people with their answers ("Going", "Maybe" ...), the organiser first. */
export function savedHangoutPeople(
  plan: Pick<PlanDetail, 'members' | 'responses' | 'creatorName'>,
): HangoutPerson[] {
  const answer = new Map(plan.responses.map((r) => [r.name, r.value]));
  return [...plan.members]
    .sort((a, b) =>
      a.displayName === plan.creatorName ? -1 : b.displayName === plan.creatorName ? 1 : 0,
    )
    .map((m) => {
      const v = answer.get(m.displayName);
      return {
        id: m.id,
        name: m.displayName,
        avatarUrl: m.avatarUrl ?? null,
        state:
          m.displayName === plan.creatorName
            ? 'Organiser'
            : v
              ? RESPONSE_LABELS[v]
              : 'No answer yet',
      };
    });
}
