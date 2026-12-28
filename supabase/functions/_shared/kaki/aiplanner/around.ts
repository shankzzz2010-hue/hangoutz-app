// GENERATED from packages/shared/src/aiplanner/around.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * around: "Plan my day around these". Every place the person chose is in the day; only the gaps
 * (a meal, or something to do) are searched for, close to what they chose.
 */
import { distanceKm } from './time.ts';
import type { Candidate, Requirements, Slot } from './types.ts';

/** A request with no words in it. */
export const NOTHING_ASKED: Requirements = {
  transport: 'public',
  slots: [],
  softPrefs: [],
  missing: [],
  openEnded: true,
  rainy: false,
};

const NEARBY_M = 1500;
export const MAX_AROUND = 6;

const TITLES: Array<[RegExp, string]> = [
  [/beach/i, 'Beach'],
  [/bowl/i, 'Bowling'],
  [/karaoke|ktv/i, 'Karaoke'],
  [/zoo|safari/i, 'Zoo'],
  [/aquarium|oceanarium/i, 'Aquarium'],
  [/escape/i, 'Escape room'],
  [/gallery/i, 'Gallery'],
  [/hike|trail|reserve|nature/i, 'Nature walk'],
];
const BY_KIND: Partial<Record<Candidate['category'], string>> = {
  museum: 'Museum',
  park: 'Park',
  shopping: 'Shopping',
  library: 'Library',
  // Only where someone chose it as a thing to do, whatever the hour.
  cafe: 'Cafe',
  restaurant: 'Food',
  food_court: 'Hawker food',
};

const isMeal = (c: Candidate) => c.category === 'restaurant' || c.category === 'food_court';

/** Shortest hop to the next one: a day should not zigzag. */
function nearestFirst(cs: Candidate[]): Candidate[] {
  const left = [...cs];
  const out: Candidate[] = [];
  while (left.length) {
    const at = out.at(-1);
    const i = at
      ? left.reduce((b, c, k) => (distanceKm(at, c) < distanceKm(at, left[b]!) ? k : b), 0)
      : 0;
    out.push(...left.splice(i, 1));
  }
  return out;
}

export function dayAround(
  chosen: readonly Candidate[],
  req: Requirements,
): { slots: Array<Slot & { suggestion?: boolean }>; fixed: Map<string, Candidate> } {
  const cs = [...new Map(chosen.map((c) => [c.id, c])).values()].slice(0, MAX_AROUND);
  const meals = cs.filter(isMeal);
  const cafes = cs.filter((c) => c.category === 'cafe');
  const todo = nearestFirst(cs.filter((c) => !isMeal(c) && c.category !== 'cafe'));
  const fixed = new Map<string, Candidate>();
  const slots: Array<Slot & { suggestion?: boolean }> = [];
  let n = 0;
  const base = () => ({ id: `ar${++n}`, order: slots.length, userRequested: true as const });
  const put = (c: Candidate, more: Partial<Slot>) => {
    const s: Slot = {
      kind: 'activity',
      // They chose this very place, so only it can fill the stop.
      venue: c.name.slice(0, 80),
      containerHardness: 'soft',
      ...base(),
      ...more,
    };
    slots.push(s);
    fixed.set(s.id, c);
  };
  const fill = (near: Candidate, more: Partial<Slot>) =>
    slots.push({
      kind: 'activity',
      container: { kind: 'radius', lat: near.lat, lng: near.lng, meters: NEARBY_M },
      containerHardness: 'soft',
      ...base(),
      ...more,
      suggestion: true,
    });
  const doing = (c: Candidate) =>
    put(c, {
      title: TITLES.find(([r]) => r.test(c.name))?.[1] ?? BY_KIND[c.category] ?? 'Activity',
    });
  const asked = req.slots.map((s, i) => ({ ...s, id: `as${i}` }));
  const askedMeal = asked.some((s) => s.kind === 'meal');

  // Morning, lunch, afternoon, coffee, dinner. What they asked for in words goes in too.
  const early = todo.slice(0, Math.ceil(todo.length / 2));
  const late = todo.slice(early.length);
  early.forEach(doing);
  if (meals[0])
    put(meals[0], { kind: 'meal', mealType: meals[1] || late.length || !todo.length ? 'lunch' : 'dinner' }); // prettier-ignore
  else if (todo[0] && !cafes.length && !askedMeal)
    fill(early.at(-1)!, { kind: 'meal', mealType: 'lunch' });
  if (!todo.length && !asked.length && meals.length + cafes.length === 1)
    fill((meals[0] ?? cafes[0])!, { title: 'Something to do' });
  for (const s of asked) slots.push({ ...s, order: slots.length });
  late.forEach(doing);
  cafes.forEach((c) => put(c, { kind: 'meal', mealType: 'snack' }));
  meals.slice(1).forEach((c, i) => put(c, { kind: 'meal', mealType: i ? 'snack' : 'dinner' }));
  return { slots: slots.map((s, order) => ({ ...s, order })), fixed };
}

/** A plan someone shared (ADR-069): its places in its order, and nothing filled in between. */
export type SharedStop = {
  kind: 'breakfast' | 'lunch' | 'dinner' | 'food' | 'movie' | 'activity';
  minutes: number;
  /** One of ours, or a place only Google lists, looked up again by its id. */
  candidate?: Candidate;
  google?: string;
};
export type SharedDay = {
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'any';
  stops: SharedStop[];
};
export const MAX_SHARED = 8;
const SETS_OFF = { morning: '10:00', afternoon: '14:00', evening: '18:00', any: null } as const;

export function dayAsShared(day: SharedDay): {
  slots: Slot[];
  fixed: Map<string, Candidate>;
  startTime: string | null;
} {
  const fixed = new Map<string, Candidate>();
  const slots = day.stops.slice(0, MAX_SHARED).flatMap((s, i): Slot[] => {
    const c = s.candidate;
    if (!c) return [];
    const id = `sh${i + 1}`;
    fixed.set(id, c);
    return [
      {
        id,
        order: i,
        userRequested: true,
        containerHardness: 'soft',
        venue: c.name.slice(0, 80),
        minutes: s.minutes,
        ...(s.kind === 'activity' || s.kind === 'movie'
          ? {
              kind: 'activity' as const,
              title:
                s.kind === 'movie'
                  ? 'Film'
                  : (TITLES.find(([r]) => r.test(c.name))?.[1] ??
                    BY_KIND[c.category] ??
                    'Activity'),
            }
          : { kind: 'meal' as const, mealType: s.kind === 'food' ? ('snack' as const) : s.kind }),
      },
    ];
  });
  // A meal knows its own time of day.
  return { slots, fixed, startTime: slots[0]?.kind === 'meal' ? null : SETS_OFF[day.timeOfDay] };
}
