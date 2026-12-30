// GENERATED from packages/shared/src/aiplanner/present.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * present: the words of the plan page, worked out from the plan itself. A real name for the day,
 * the type of each stop and the short line for each journey. Nothing here is guessed: the day is
 * named after the place the person asked for, or where our own copy of the stops lies on the
 * official map. Google's coordinates are never tested against outlines (ADR-063).
 */
import { clock12, type ContextStop } from '../context.ts';
import { inArea } from './areas.ts';
import { DAY_NAMES, weekday } from './time.ts';
import type { Candidate, Leg, Plan, Requirements, Slot, Stop } from './types.ts';

const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** One place name for the whole day, or null when the stops are spread out. */
function whereAsked(slots: readonly Slot[]): string | null {
  const names = new Set<string>();
  for (const s of slots) {
    const c = s.container;
    if (!c || c.kind === 'radius') continue;
    names.add(
      c.kind === 'venue_set'
        ? `at ${c.names.slice(0, 2).join(' and ')}`
        : c.kind === 'near'
          ? `near ${c.name}`
          : c.kind === 'street'
            ? `on ${c.name}`
            : `in ${c.name.replace(/^The /, 'the ')}`,
    );
  }
  return names.size === 1 ? [...names][0]! : null;
}

const REGIONS = [
  ['west', 'in the West'],
  ['east', 'in the East'],
  ['north-east', 'in the North-East'],
  ['north', 'in the North'],
  ['central', 'in the central area'],
] as const;

const SENTOSA = (p: { lat: number; lng: number }) =>
  p.lat < 1.2615 && p.lat > 1.236 && p.lng > 103.804 && p.lng < 103.848;

/** Only points we may use this way: our own records, and our own copy of a Google place. */
const ownPoint = (c: Candidate): { lat: number; lng: number } | null =>
  c.provider !== 'google_places' ? c : (c.ours ?? null);

/** When it shuts for the day, if it does. */
export function closesAt(c: Candidate): string | null {
  const h = c.hours;
  const last = h?.more?.at(-1) ?? h;
  return last && last.close > last.open && last.close !== '23:59' ? last.close : null;
}

/** Which part of the island: "in the East", "on Sentosa". Null for a point we may not use. */
export function partOf(c: Candidate): string | null {
  const p = ownPoint(c);
  if (!p) return null;
  return SENTOSA(p) ? 'on Sentosa' : (REGIONS.find(([r]) => inArea(p, r, 0))?.[1] ?? null);
}

/** "Saturday in the West". */
export function dayTitle(
  req: Pick<Requirements, 'slots'> & { date: string },
  stops: readonly Pick<Stop, 'candidate'>[],
): string {
  const day = cap(DAY_NAMES[weekday(req.date)]!);
  const asked = whereAsked(req.slots);
  if (asked) return `${day} ${asked}`;
  const points = stops.map((s) => ownPoint(s.candidate));
  if (points.length && points.every((p) => p)) {
    // Sentosa's outline sits in the central region, but nobody calls it the centre.
    if (points.every((p) => SENTOSA(p!))) return `${day} on Sentosa`;
    const region = REGIONS.find(([r]) => points.every((p) => inArea(p!, r, 0)));
    if (region) return `${day} ${region[1]}`;
  }
  return `${day} out`;
}

const CATEGORY: Record<Candidate['category'], string> = {
  restaurant: 'Restaurant',
  food_court: 'Hawker centre',
  cafe: 'Cafe',
  cinema: 'Cinema',
  activity: 'Activity',
  park: 'Park',
  museum: 'Museum',
  shopping: 'Shopping',
  library: 'Library',
  other: 'Place',
};
const MEAL: Record<string, string> = {
  breakfast: 'Breakfast',
  brunch: 'Brunch',
  lunch: 'Lunch',
  dinner: 'Dinner',
  supper: 'Supper',
  dessert: 'Dessert',
  snack: 'Coffee and a bite',
};

/** The short tag next to a stop's name: "Korean lunch", "Movie", "Bowling". */
export function typeLabel(c: Candidate, slot?: Slot | null): string {
  if (c.similar) return cap(`similar: ${c.similar}`);
  if (slot?.kind === 'movie') return 'Movie';
  // "Bubble tea", not "Dessert": what they asked for, when it is one thing.
  if (slot?.kind === 'meal' && slot.dish && /^(dessert|snack)$/.test(slot.mealType ?? ''))
    return cap(slot.dish).slice(0, 24);
  if (slot?.kind === 'meal' && slot.mealType) {
    const cuisine =
      slot.cuisine?.length === 1 && slot.cuisine[0] !== 'hawker' ? slot.cuisine[0]! : '';
    const meal = MEAL[slot.mealType] ?? 'Food';
    return cuisine ? `${cap(cuisine.replace(/_/g, ' '))} ${meal.toLowerCase()}` : meal;
  }
  if (c.event) return 'Event';
  if (slot?.title && slot.title.length <= 24 && !/^something/i.test(slot.title))
    return cap(slot.title);
  return CATEGORY[c.category];
}

/** "Bus 105 · 18 min": door to door, from the routing service's own steps. */
export function legLine(leg: Pick<Leg, 'mode' | 'minutes' | 'note' | 'segments' | 'prov'>): string {
  const rides = (leg.segments ?? []).filter((s) => s.mode === 'bus' || s.mode === 'mrt');
  const about = leg.prov.status === 'verified' ? '' : 'about ';
  if (/same mall/i.test(leg.note))
    return `${/area/i.test(leg.note) ? 'Next door' : 'Same mall'} · ${about}${leg.minutes} min`;
  const by = rides.length
    ? rides
        .map((s) =>
          s.mode === 'bus'
            ? `Bus${s.line ? ` ${s.line}` : ''}`
            : `MRT${s.line ? ` ${s.line}` : ''}`,
        )
        .join(', then ')
    : leg.mode === 'walk' || (leg.segments?.length && leg.segments.every((s) => s.mode === 'walk'))
      ? 'Walk'
      : leg.mode === 'drive'
        ? 'By car'
        : 'Bus or MRT';
  return `${by} · ${about}${leg.minutes} min`;
}

/** What context.ts needs to know about each stop. */
export function contextStops(
  plan: Pick<Plan, 'stops'>,
  req: Pick<Requirements, 'slots'>,
): ContextStop[] {
  return plan.stops.map((s) => {
    const slot = req.slots.find((x) => x.id === s.slotId);
    const c = s.candidate;
    return {
      id: s.id,
      name: c.name,
      start: s.start,
      end: s.end,
      kind: s.kind,
      title: s.kind === 'movie' ? null : (slot?.title ?? null),
      category: c.category,
      tags: c.tags ?? [],
      indoor: c.indoor ?? null,
      closes: closesAt(c),
      say: c.say ?? [],
    };
  });
}

/** "12 pm to 7:45 pm". */
export const daySpan = (stops: readonly Pick<Stop, 'start' | 'end'>[]): string | null =>
  stops.length ? `${clock12(stops[0]!.start)} to ${clock12(stops.at(-1)!.end)}` : null;
