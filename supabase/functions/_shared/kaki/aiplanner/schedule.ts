// GENERATED from packages/shared/src/aiplanner/schedule.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * schedule: places the chosen venues on a timeline. Meals 60 to 75 minutes; "early dinner"
 * 17:00 to 18:30; cinema adds 15 minutes for trailers and entry; same-mall walks 5 to 10 minutes;
 * free time stays free (reported as a gap), never filled with a new stop.
 */
import { stayFor } from '../stay.ts';
import { agreed, isWeekend, QUEUE_MINUTES } from '../context.ts';
import { whereSaid } from './areas.ts';
import { bookingUrl } from './sources.ts';
import { legBetween, type Router } from './travel.ts';
import { ceil5, toHHMM, toMin } from './time.ts';
import type {
  Candidate,
  Leg,
  MealType,
  Provenance,
  Requirements,
  Showtimes,
  Slot,
  Stop,
} from './types.ts';

export type MealWindow = { earliest: string; target: string; latest: string; minutes: number };

export function mealWindow(type: MealType | undefined, modifier?: 'early' | 'late'): MealWindow {
  switch (type) {
    case 'breakfast':
      return {
        earliest: '07:30',
        target: modifier === 'late' ? '10:00' : '09:00',
        latest: '10:30',
        minutes: 60,
      };
    case 'lunch':
      return modifier === 'early'
        ? { earliest: '10:30', target: '11:15', latest: '12:30', minutes: 60 }
        : modifier === 'late'
          ? { earliest: '13:00', target: '13:30', latest: '15:00', minutes: 60 }
          : { earliest: '11:00', target: '12:00', latest: '14:30', minutes: 60 };
    case 'dinner':
      return modifier === 'early'
        ? { earliest: '17:00', target: '17:00', latest: '18:30', minutes: 75 }
        : modifier === 'late'
          ? { earliest: '19:30', target: '20:00', latest: '22:30', minutes: 75 }
          : { earliest: '17:30', target: '18:30', latest: '21:00', minutes: 75 };
    case 'dessert':
    case 'snack':
      return { earliest: '10:00', target: '15:30', latest: '22:00', minutes: 45 };
    default:
      return { earliest: '11:00', target: '12:00', latest: '14:30', minutes: 60 };
  }
}

const ACTIVITY_MINUTES: Record<string, number> = {
  Museum: 120,
  Gallery: 90,
  Karaoke: 120,
  Bowling: 90,
  Shopping: 90,
  Zoo: 180,
  Aquarium: 120,
  'Escape room': 75,
  'Nature walk': 120,
  Beach: 120,
  Cycling: 120,
  'Study session': 120,
};

export const MOVIE_ESTIMATE_MINUTES = 150;
export const CINEMA_BUFFER_MINUTES = 15;
/** Between arriving and starting: finding the place, queues, toilets. A film needs tickets too. */
export const ARRIVE_BUFFER = 5;
export const CINEMA_ARRIVE_BUFFER = 10;
/** Two proper meals start at least this far apart when the windows allow it. */
export const MEAL_GAP_MINUTES = 210;

export type Assignment = {
  slot: Slot;
  candidate: Candidate;
  why: string;
  reasons: Stop['reasons'];
  showtimes?: Showtimes;
  enteredTime?: string | null;
  stopId?: string;
  voteIds?: string[];
  suggestion?: boolean;
  alternatives?: Candidate[];
};

export type Scheduled = {
  stops: Stop[];
  legs: Leg[];
  departAt: string;
  gaps: Array<{ from: string; to: string }>;
};

/**
 * The session that suits the whole day, not simply the first: little waiting before it, and out in
 * time for the next stop. Only real times are considered.
 */
export function bestSession(
  times: string[],
  earliest: number,
  latest: number,
  filmMinutes: number,
  nextTarget: number | null,
): number | null {
  const ok = times
    .map(toMin)
    .filter((t) => t >= earliest && t <= latest)
    .sort((x, y) => x - y);
  if (!ok.length) return null;
  const cost = (t: number) => {
    const out = t + filmMinutes + 10;
    const wait = t - earliest;
    if (nextTarget == null) return wait;
    return wait * 0.5 + (out > nextTarget ? (out - nextTarget) * 2 : nextTarget - out);
  };
  return ok.reduce((b, t) => (cost(t) < cost(b) ? t : b), ok[0]!);
}

const planner = (fetchedAt: string): Provenance => ({
  source: 'planner',
  sourceUrl: null,
  fetchedAt,
  status: 'estimated',
});

function durationFor(a: Assignment, fetchedAt: string): { minutes: number; prov: Provenance } {
  const s = a.slot;
  if (s.minutes) return { minutes: s.minutes, prov: planner(fetchedAt) };
  if (s.kind === 'meal')
    return { minutes: mealWindow(s.mealType, s.mealModifier).minutes, prov: planner(fetchedAt) };
  if (s.kind === 'movie') {
    const rt = a.showtimes?.runtimeMinutes;
    return rt
      ? {
          minutes: rt + CINEMA_BUFFER_MINUTES,
          prov: {
            source: 'planner',
            sourceUrl: a.showtimes?.sourceUrl ?? null,
            fetchedAt,
            // A listings site's length is a good guess, not the cinema's word.
            status: a.showtimes?.status === 'verified' ? 'verified' : 'estimated',
          },
        }
      : { minutes: MOVIE_ESTIMATE_MINUTES + CINEMA_BUFFER_MINUTES, prov: planner(fetchedAt) };
  }
  if (s.kind === 'rest') return { minutes: 45, prov: planner(fetchedAt) };
  const look = stayFor(a.candidate.name);
  return {
    minutes: look ?? ACTIVITY_MINUTES[s.title ?? ''] ?? stayFor('', a.candidate.category) ?? 75,
    prov: planner(fetchedAt),
  };
}

/** People who have been agree that there is usually a queue on that part of the week. */
const queues = (c: Candidate, date: string) =>
  !!c.say?.some(
    (x) => x.question === 'queue' && x.weekend === isWeekend(date) && agreed(x) === true,
  );

function whereText(c: Candidate, mallName: (id: string) => string | null): string {
  const mall = c.mallId ? mallName(c.mallId) : null;
  if (mall) return `Inside ${mall}`;
  const proof = c.whereProof ? c.whereProof[0]!.toUpperCase() + c.whereProof.slice(1) : null;
  if (proof && !c.address?.replace(/[\s,]|singapore/gi, '')) return proof;
  return whereSaid(c) ?? 'Singapore';
}

export async function schedule(
  req: Requirements & { date: string },
  start: { lat: number; lng: number } | null,
  assignments: Assignment[],
  deps: {
    router: Router | null;
    fetchedAt: string;
    mallName: (id: string) => string | null;
    idFor: (a: Assignment, i: number) => string;
    home?: { lat: number; lng: number } | null;
  },
): Promise<Scheduled> {
  const stops: Stop[] = [];
  const legs: Leg[] = [];
  const gaps: Scheduled['gaps'] = [];
  const mode = req.transport;
  let cursor: number | null = req.startTime ? toMin(req.startTime) : null;
  let departAt = req.startTime ?? '';
  let lastMeal: number | null = null;
  let prev: { id: string; lat: number; lng: number; mallId: string | null } | null = start
    ? { id: 'start', lat: start.lat, lng: start.lng, mallId: null }
    : null;

  for (let i = 0; i < assignments.length; i++) {
    const a = assignments[i]!;
    const s = a.slot;
    const c = a.candidate;
    const id = a.stopId ?? deps.idFor(a, i);
    const dur = durationFor(a, deps.fetchedAt);
    if (queues(c, req.date)) dur.minutes += QUEUE_MINUTES;
    const guessDepart = toHHMM(
      cursor ?? toMin(s.time?.target ?? s.time?.notBefore ?? '10:00') - 30,
    );
    const leg = prev
      ? await legBetween(
          prev.id,
          id,
          prev,
          { lat: c.lat, lng: c.lng, mallId: c.mallId },
          mode,
          req.date,
          guessDepart,
          deps.router,
          deps.fetchedAt,
        )
      : null;
    const travel = leg?.minutes ?? 0;

    // When the stop should start, before looking at the clock.
    let earliest = s.time?.notBefore ? toMin(s.time.notBefore) : 0;
    let target: number | null = s.time?.target ? toMin(s.time.target) : null;
    if (s.kind === 'meal') {
      const w = mealWindow(s.mealType, s.mealModifier);
      earliest = Math.max(earliest, toMin(w.earliest));
      target = target ?? toMin(w.target);
      // Finish before the next stop's "not before", with a short walk.
      const next = assignments[i + 1]?.slot;
      const by =
        next?.kind === 'fixed'
          ? (next.time?.target ?? next.time?.notBefore)
          : next?.time?.notBefore;
      if (by) {
        const latestStart = toMin(by) - 15 - dur.minutes;
        if (latestStart >= earliest) target = Math.min(target, latestStart);
      }
      const light = s.mealType === 'dessert' || s.mealType === 'snack';
      if (
        !light &&
        lastMeal != null &&
        lastMeal + MEAL_GAP_MINUTES <= toMin(w.latest) &&
        !s.time?.target
      )
        earliest = Math.max(earliest, lastMeal + MEAL_GAP_MINUTES);
    }
    if (s.kind === 'fixed' && target != null) earliest = target;
    // An event cannot be visited before it opens.
    if (c.event && c.hours) earliest = Math.max(earliest, toMin(c.hours.open));

    if (cursor === null) {
      // First stop: leave home in time to arrive for its target.
      const want = target ?? (earliest || toMin('10:00'));
      cursor = Math.max(
        0,
        Math.floor(
          (want -
            travel -
            (leg ? (s.kind === 'movie' ? CINEMA_ARRIVE_BUFFER : ARRIVE_BUFFER) : 0)) /
            5,
        ) * 5,
      );
      departAt = toHHMM(cursor);
    }
    const arrive = cursor + travel;
    const ready = arrive + (leg ? (s.kind === 'movie' ? CINEMA_ARRIVE_BUFFER : ARRIVE_BUFFER) : 0);
    let startMin = Math.max(ready, earliest, target ?? 0);
    let showtimes = a.showtimes;
    let exact = s.kind === 'movie' && !!a.enteredTime;
    if (s.kind === 'movie') {
      if (a.enteredTime) startMin = toMin(a.enteredTime);
      else if (showtimes?.status === 'verified' || showtimes?.status === 'listed') {
        const next = assignments[i + 1]?.slot;
        const nextTarget = next?.time?.target
          ? toMin(next.time.target)
          : next?.kind === 'meal'
            ? toMin(mealWindow(next.mealType, next.mealModifier).target)
            : null;
        const first = bestSession(
          showtimes.times,
          Math.max(ready, earliest),
          s.time?.notAfter ? toMin(s.time.notAfter) : 24 * 60,
          dur.minutes,
          nextTarget,
        );
        if (first != null) {
          startMin = first;
          exact = true;
        } else showtimes = { ...showtimes, status: 'none_found' };
      }
    }
    if (!exact) startMin = ceil5(startMin);
    if (leg && startMin - arrive >= 20) gaps.push({ from: toHHMM(arrive), to: toHHMM(startMin) });
    if (leg) legs.push(leg);
    const end = startMin + dur.minutes;
    const stop: Stop = {
      id,
      slotId: a.suggestion ? null : s.id,
      kind: s.kind,
      suggestion: !!a.suggestion,
      candidate: c,
      start: toHHMM(startMin),
      end: toHHMM(end),
      durationMinutes: dur.minutes,
      durationProv: dur.prov,
      where: whereText(c, deps.mallName),
      why: a.why,
      reasons: a.reasons,
      voteIds: a.voteIds ?? [],
      alternatives: a.alternatives ?? [],
    };
    if (s.kind === 'movie') {
      stop.movie = {
        title: s.title ?? 'A film',
        earliestStart: s.time?.notBefore ?? null,
        bookingUrl: bookingUrl(c.name, req.date),
        showtimes: showtimes ?? {
          status: 'unverified',
          times: [],
          sourceUrl: null,
          fetchedAt: null,
          runtimeMinutes: null,
        },
        enteredTime: a.enteredTime ?? null,
        runtimeProv: dur.prov,
      };
    }
    stops.push(stop);
    if (s.kind === 'meal' && s.mealType !== 'dessert' && s.mealType !== 'snack')
      lastMeal = startMin;
    cursor = end;
    prev = { id, lat: c.lat, lng: c.lng, mallId: c.mallId };
  }
  // The journey home: to the end they named, else back to where they set off.
  if (prev && deps.home && stops.length) {
    const leg = await legBetween(
      prev.id,
      'home',
      prev,
      { ...deps.home, mallId: null },
      mode,
      req.date,
      toHHMM(cursor ?? 0),
      deps.router,
      deps.fetchedAt,
    );
    legs.push(leg);
  }
  return { stops, legs, departAt, gaps };
}
