// GENERATED from packages/shared/src/planner.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * The plan generator (master overhaul 2026-12-18, phase 5; ADR-055).
 *
 * Pipeline: validate the answers -> hard constraints -> deterministic ranking -> build an
 * itinerary -> (optionally) a language model rewrites the choice and wording from the same
 * candidates -> validate the result against the candidates, recompute costs and travel.
 *
 * Everything here is pure, so the app, the demo and the `generate-plan` edge function share it.
 * Nothing is invented: venues come only from the candidate list, costs only from stored price
 * bands or listing prices, travel times are labelled estimates (no routing service is called).
 */
import { z } from 'zod';

import type { CostBand, Weather } from './explore.ts';
import type { CategoryKey } from './opportunities.ts';

// Answers ----------------------------------------------------------------------------------------

export const TRAVEL_LIMITS = [10, 20, 30, 45] as const;
export const PLAN_DURATIONS = ['under_1h', '1h', '1_2h', '2_4h', 'half_day', 'full_day'] as const;
export type PlanDuration = (typeof PLAN_DURATIONS)[number];
export const PLAN_DURATION_LABELS: Record<PlanDuration, string> = {
  under_1h: 'Under an hour',
  '1h': '1 hour',
  '1_2h': '1 to 2 hours',
  '2_4h': '2 to 4 hours',
  half_day: 'Half a day',
  full_day: 'Full day',
};
/** Minutes of activity (travel included) the plan aims to fill. */
const DURATION_MINUTES: Record<PlanDuration, number> = {
  under_1h: 45,
  '1h': 60,
  '1_2h': 120,
  '2_4h': 210,
  half_day: 270,
  full_day: 480,
};
const DURATION_STOPS: Record<PlanDuration, number> = {
  under_1h: 1,
  '1h': 1,
  '1_2h': 2,
  '2_4h': 3,
  half_day: 3,
  full_day: 4,
};

export const PLAN_BUDGETS = ['free', 'under_10', 'under_25', 'under_50', 'flexible'] as const;
export type PlanBudget = (typeof PLAN_BUDGETS)[number];
export const PLAN_BUDGET_LABELS: Record<PlanBudget, string> = {
  free: 'Free',
  under_10: 'Under $10',
  under_25: 'Under $25',
  under_50: 'Under $50',
  flexible: 'Flexible',
};
const BUDGET_CAP: Record<PlanBudget, number> = {
  free: 0,
  under_10: 10,
  under_25: 25,
  under_50: 50,
  flexible: Number.POSITIVE_INFINITY,
};

export const PLAN_CONSTRAINTS = [
  'indoors',
  'aircon',
  'covered',
  'outdoors',
  'accessible',
  'quiet',
  'public_transport',
] as const;
export type PlanConstraint = (typeof PLAN_CONSTRAINTS)[number];
export const PLAN_CONSTRAINT_LABELS: Record<PlanConstraint, string> = {
  indoors: 'Indoors',
  aircon: 'Air-con',
  covered: 'Covered from rain',
  outdoors: 'Outdoors',
  accessible: 'Wheelchair accessible',
  quiet: 'Avoid crowds',
  public_transport: 'Public transport',
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One thing the person wants to do, in their own words: "bowling", optionally "at Superbowl"
 * or "at Tampines". The planner matches it to real places and events only; a place it cannot
 * find is never invented, it becomes a warning instead.
 */
export const planActivitySchema = z
  .object({
    what: z.string().trim().min(1).max(60),
    where: z.string().trim().max(80).optional(),
  })
  .strict();
export type PlanActivity = z.infer<typeof planActivitySchema>;
export const MAX_PLAN_ACTIVITIES = 6;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const plannerInputSchema = z
  .object({
    origin: z
      .object({
        name: z.string().trim().min(1).max(80),
        lat: z.number().min(1.1).max(1.5),
        lng: z.number().min(103.5).max(104.1),
      })
      .nullable(),
    /** Minutes of travel from the origin; null = anywhere. */
    travelLimit: z.union([z.literal(10), z.literal(20), z.literal(30), z.literal(45)]).nullable(),
    topics: z.array(z.string().min(1).max(40)).max(10),
    freeText: z.string().trim().max(200),
    /** "What do you want to do?" rows, in the order the person wants them. */
    activities: z.array(planActivitySchema).max(MAX_PLAN_ACTIVITIES).optional(),
    date: z.string().regex(DATE),
    startTime: z.string().regex(TIME),
    duration: z.enum(PLAN_DURATIONS),
    budget: z.enum(PLAN_BUDGETS),
    budgetScope: z.enum(['person', 'group']),
    groupSize: z.number().int().min(1).max(30),
    constraints: z.array(z.enum(PLAN_CONSTRAINTS)).max(PLAN_CONSTRAINTS.length),
  })
  .strict();
export type PlannerInput = z.infer<typeof plannerInputSchema>;

// Candidates -------------------------------------------------------------------------------------

/** One place or event the planner may use. Comes from `plan_candidates()` or the app's data. */
export type PlanCandidate = {
  kind: 'place' | 'event';
  id: string;
  name: string;
  area: string | null;
  lat: number | null;
  lng: number | null;
  topic: CategoryKey | null;
  tags: readonly string[];
  weather: Weather | null;
  costBand: CostBand | null;
  /** Listing prices in SGD when the organiser gave them. */
  priceMin: number | null;
  priceMax: number | null;
  nearestMrt: string | null;
  walkMinutes: number | null;
  /** ISO times for events; null for places. */
  startsAt: string | null;
  endsAt: string | null;
  heartedByMe: boolean;
  friendHearts: number;
  hasPhoto: boolean;
  /** Structured place kind (PLACE_KINDS key) when known: "hawker", "pool", "court" ... */
  placeKind?: string | null;
};

export type CostRange = { min: number; max: number | null; verified: boolean };

/** What one person pays at a stop, from the stored data only. */
export function candidateCost(c: PlanCandidate): CostRange {
  if (c.priceMin != null || c.priceMax != null) {
    const min = c.priceMin ?? 0;
    return { min, max: c.priceMax ?? c.priceMin ?? null, verified: true };
  }
  switch (c.costBand) {
    case 'free':
      return { min: 0, max: 0, verified: true };
    case 'under_10':
      return { min: 0, max: 10, verified: false };
    case 'under_25':
      return { min: 10, max: 25, verified: false };
    case 'over_25':
      return { min: 25, max: null, verified: false };
    default:
      return { min: 0, max: null, verified: false };
  }
}

/** Straight-line distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/**
 * A rough public-transport estimate in minutes: 8 minutes to get going plus 3 minutes a km,
 * rounded to 5. Always shown as an estimate; no routing service is called.
 */
export function travelEstimate(km: number): number {
  if (km < 0.4) return 5;
  return Math.max(5, Math.round((8 + km * 3) / 5) * 5);
}

const point = (c: { lat: number | null; lng: number | null }) =>
  c.lat == null || c.lng == null ? null : { lat: c.lat, lng: c.lng };

// Hard constraints -------------------------------------------------------------------------------

/** Per-person spending cap for the whole plan. */
export function perPersonCap(input: Pick<PlannerInput, 'budget' | 'budgetScope' | 'groupSize'>) {
  const cap = BUDGET_CAP[input.budget];
  return input.budgetScope === 'group' ? cap / input.groupSize : cap;
}

function weatherOk(c: PlanCandidate, constraints: readonly PlanConstraint[]) {
  const want = new Set(constraints);
  if (want.has('indoors') || want.has('aircon')) return c.weather === 'indoor';
  if (want.has('covered')) return c.weather === 'indoor' || c.weather === 'sheltered';
  if (want.has('outdoors')) return c.weather === 'outdoor';
  return true;
}

function eventRunsOn(c: PlanCandidate, date: string) {
  if (c.kind !== 'event') return true;
  if (!c.startsAt) return false;
  const day = (iso: string) => sgDate(iso);
  const start = day(c.startsAt);
  const end = c.endsAt ? day(c.endsAt) : start;
  return start <= date && date <= end;
}

/** The Singapore calendar date of an ISO time (Singapore has no daylight saving). */
export function sgDate(iso: string): string {
  return new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10);
}

/** Why a candidate was left out, or null when it passes every hard constraint. */
export function rejectReason(c: PlanCandidate, input: PlannerInput): string | null {
  if (!weatherOk(c, input.constraints)) return 'weather';
  const cost = candidateCost(c);
  const cap = perPersonCap(input);
  if (Number.isFinite(cap) && (cost.max == null || cost.max > cap)) return 'budget';
  if (!eventRunsOn(c, input.date)) return 'date';
  if (input.travelLimit != null && input.origin) {
    const p = point(c);
    if (!p) return 'travel';
    if (travelEstimate(distanceKm(input.origin, p)) > input.travelLimit) return 'travel';
  }
  return null;
}

// Ranking ----------------------------------------------------------------------------------------

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);

/**
 * Everyday words for things to do, mapped to the words places are described with (their kind,
 * topic, tags and names). Only widens matching: a place still has to exist and fit.
 */
const ACTIVITY_HINTS: Record<string, readonly string[]> = {
  eat: ['hawker', 'food', 'cafe', 'market'],
  food: ['hawker', 'food', 'cafe', 'market'],
  makan: ['hawker', 'food', 'market'],
  lunch: ['hawker', 'food', 'cafe'],
  dinner: ['hawker', 'food', 'supper'],
  breakfast: ['hawker', 'cafe', 'kopi', 'bakery'],
  brunch: ['cafe', 'bakery'],
  supper: ['supper', 'hawker', 'food'],
  hawker: ['hawker', 'food', 'market'],
  coffee: ['cafe', 'coffee', 'kopi'],
  kopi: ['kopi', 'cafe', 'hawker'],
  cafe: ['cafe', 'coffee'],
  tea: ['cafe', 'tea', 'bubble'],
  drinks: ['bar', 'cafe'],
  drink: ['bar', 'cafe'],
  walk: ['park', 'nature', 'trail', 'garden', 'coast'],
  hike: ['nature', 'trail', 'reserve', 'park'],
  trek: ['nature', 'trail', 'reserve'],
  nature: ['nature', 'park', 'reserve', 'garden'],
  cycle: ['park', 'coast', 'cycle'],
  cycling: ['park', 'coast', 'cycle'],
  bike: ['park', 'coast', 'cycle'],
  run: ['park', 'stadium', 'track'],
  jog: ['park', 'stadium'],
  swim: ['pool', 'swimming'],
  swimming: ['pool', 'swimming'],
  picnic: ['park', 'garden', 'coast', 'beach'],
  beach: ['coast', 'beach', 'island'],
  sunset: ['coast', 'park', 'landmark', 'beach'],
  study: ['library', 'study'],
  read: ['library'],
  books: ['library'],
  museum: ['museum', 'heritage', 'gallery'],
  art: ['museum', 'gallery', 'art'],
  gallery: ['gallery', 'museum', 'art'],
  history: ['historic', 'heritage', 'museum'],
  heritage: ['historic', 'heritage', 'museum'],
  shop: ['mall', 'market', 'thrift'],
  shopping: ['mall', 'market', 'thrift'],
  thrift: ['thrift'],
  movie: ['cinema', 'film'],
  movies: ['cinema', 'film'],
  film: ['cinema', 'film'],
  play: ['playground', 'arcade', 'kids_play', 'play'],
  playground: ['playground', 'play'],
  kids: ['playground', 'kids_play', 'play'],
  games: ['arcade', 'game', 'board'],
  arcade: ['arcade'],
  bowling: ['bowl', 'bowling', 'superbowl', 'arcade'],
  tennis: ['court', 'tennis'],
  badminton: ['court', 'badminton'],
  basketball: ['court', 'basketball'],
  sports: ['stadium', 'court', 'pool', 'sport', 'sports_fitness'],
  sport: ['stadium', 'court', 'pool', 'sport', 'sports_fitness'],
  kayak: ['water_sports', 'kayak'],
  kayaking: ['water_sports', 'kayak'],
  paddle: ['water_sports', 'kayak'],
  climb: ['bouldering', 'climb'],
  climbing: ['bouldering', 'climb'],
  bouldering: ['bouldering'],
  karaoke: ['karaoke'],
  relax: ['garden', 'park', 'cafe', 'therapeutic'],
  chill: ['garden', 'park', 'cafe', 'coast'],
  photos: ['landmark', 'garden', 'attraction'],
  sightseeing: ['landmark', 'attraction', 'museum'],
  volunteer: ['volunteering'],
  volunteering: ['volunteering'],
  workshop: ['workshop', 'learning'],
  learn: ['workshop', 'learning', 'library'],
  pray: ['worship'],
  worship: ['worship'],
  gardens: ['garden'],
  pottery: ['pottery', 'art'],
  escape: ['escape_room'],
  luge: ['luge'],
};

/** A word plus the place words it usually means, with simple plurals and "-ing" folded. */
function expandWord(w: string): string[] {
  const out = new Set([w]);
  if (w.endsWith('s') && w.length > 4) out.add(w.slice(0, -1));
  if (w.endsWith('ing') && w.length > 5) out.add(w.slice(0, -3));
  for (const v of [...out]) for (const h of ACTIVITY_HINTS[v] ?? []) out.add(h);
  return [...out];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** How well a candidate fits one "what do you want to do" row; 0 means not at all. */
export function activityScore(c: PlanCandidate, what: string): number {
  const asked = words(what);
  if (!asked.length) return 0;
  const name = new Set(words(c.name).flatMap((w) => [w, w.endsWith('s') ? w.slice(0, -1) : w]));
  const other = new Set([
    ...c.tags.flatMap(words),
    ...(c.placeKind ? [c.placeKind, ...words(c.placeKind)] : []),
    ...(c.topic ? [c.topic] : []),
  ]);
  let s = 0;
  if (norm(c.name).includes(norm(what))) s += 5;
  for (const w of asked) {
    const wide = expandWord(w);
    if (wide.some((x) => name.has(x))) s += 3;
    if (wide.some((x) => other.has(x))) s += 2;
  }
  return s;
}

export type PlaceLookup =
  { kind: 'place'; candidate: PlanCandidate } | { kind: 'area'; area: string } | { kind: 'none' };

/**
 * Finds the place someone typed after "at": a stored place or event by name, else an area that
 * places are in. Never guesses beyond the candidates it is given.
 */
export function findNamedPlace(where: string, candidates: readonly PlanCandidate[]): PlaceLookup {
  const q = norm(where);
  if (q.length < 3) return { kind: 'none' };
  const byLength = [...candidates].sort(
    (a, b) => a.name.length - b.name.length || a.id.localeCompare(b.id),
  );
  const exact = byLength.find((c) => norm(c.name) === q);
  if (exact) return { kind: 'place', candidate: exact };
  const contains = byLength.find((c) => q.length >= 4 && norm(c.name).includes(q));
  if (contains) return { kind: 'place', candidate: contains };
  const qWords = words(where);
  const allWords = byLength.find((c) => {
    const n = new Set(words(c.name));
    return qWords.length >= 2 && qWords.every((w) => n.has(w));
  });
  if (allWords) return { kind: 'place', candidate: allWords };
  const area = candidates.find((c) => c.area && norm(c.area) === q)?.area;
  if (area) return { kind: 'area', area };
  const within = byLength.find((c) => norm(c.name).length >= 6 && q.includes(norm(c.name)));
  if (within) return { kind: 'place', candidate: within };
  return { kind: 'none' };
}

/** A stable score: higher is better. Ties break on name, then id, so results never shuffle. */
export function scoreCandidate(c: PlanCandidate, input: PlannerInput): number {
  let s = 0;
  if (c.topic && input.topics.includes(c.topic)) s += 3;
  const text = new Set(
    words([input.freeText, ...(input.activities ?? []).map((a) => a.what)].join(' ')).flatMap(
      expandWord,
    ),
  );
  if (text.size) {
    const hay = new Set([
      ...words(c.name),
      ...c.tags.flatMap(words),
      ...words(c.area ?? ''),
      ...words(c.placeKind ?? ''),
    ]);
    for (const w of text) if (hay.has(w)) s += 2;
  }
  if (c.heartedByMe) s += 2;
  s += Math.min(c.friendHearts, 3);
  if (c.kind === 'event') s += 1.5;
  if (c.hasPhoto) s += 0.3;
  if (input.constraints.includes('public_transport') && c.nearestMrt && (c.walkMinutes ?? 99) <= 10)
    s += 1;
  const p = point(c);
  if (input.origin && p) s -= distanceKm(input.origin, p) * 0.15;
  return Math.round(s * 1000) / 1000;
}

export type RankedCandidate = PlanCandidate & { score: number };

export function rankCandidates(
  candidates: readonly PlanCandidate[],
  input: PlannerInput,
): RankedCandidate[] {
  return candidates
    .filter((c) => rejectReason(c, input) === null)
    .map((c) => ({ ...c, score: scoreCandidate(c, input) }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

// The plan ---------------------------------------------------------------------------------------

const costSchema = z.object({
  min: z.number().min(0),
  max: z.number().min(0).nullable(),
  verified: z.boolean(),
});

export const planItemSchema = z
  .object({
    venueId: z.string().min(1).max(64),
    venueKind: z.enum(['place', 'event']),
    name: z.string().min(1).max(120),
    start: z.string().regex(TIME),
    durationMinutes: z.number().int().min(15).max(600),
    travelToNextMinutes: z.number().int().min(0).max(240).nullable(),
    costPerPerson: costSchema,
    why: z.string().min(1).max(240),
    alternatives: z.array(z.string().min(1).max(64)).max(3),
    /** What the person said they wanted to do here, when this stop answers one of their rows. */
    activity: z.string().min(1).max(60).optional(),
  })
  .strict();

/** The strict JSON shape the generator (deterministic or model) must return. */
export const generatedPlanSchema = z
  .object({
    title: z.string().min(1).max(80),
    summary: z.string().min(1).max(400),
    why: z.array(z.string().min(1).max(200)).min(1).max(5),
    date: z.string().regex(DATE),
    totalCostPerPerson: costSchema,
    totalCostGroup: costSchema,
    travel: z.object({ totalMinutes: z.number().int().min(0), estimated: z.literal(true) }),
    items: z.array(planItemSchema).min(1).max(8),
    warnings: z.array(z.string().max(200)).max(8),
    generatedBy: z.enum(['ranker', 'model']),
  })
  .strict();
export type GeneratedPlan = z.infer<typeof generatedPlanSchema>;
export type PlanItem = z.infer<typeof planItemSchema>;

const addMinutes = (hhmm: string, minutes: number) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const t = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** "Under $10 a person" style text for a cost range. */
export function costText(c: { min: number; max: number | null; verified: boolean }): string {
  if (c.max === 0) return 'Free';
  const range =
    c.max == null
      ? `From $${c.min}`
      : c.min === c.max
        ? `$${c.min}`
        : c.min === 0
          ? `Up to $${c.max}`
          : `$${c.min} to $${c.max}`;
  return c.verified ? range : `${range} (estimate)`;
}

function sumCosts(costs: readonly CostRange[], times = 1): CostRange {
  let min = 0;
  let max: number | null = 0;
  let verified = true;
  for (const c of costs) {
    min += c.min;
    max = max == null || c.max == null ? null : max + c.max;
    verified = verified && c.verified;
  }
  return { min: min * times, max: max == null ? null : max * times, verified };
}

function whyFor(c: PlanCandidate, input: PlannerInput): string {
  const bits: string[] = [];
  if (c.kind === 'event') bits.push('On that day');
  if (c.topic && input.topics.includes(c.topic)) bits.push('Matches what you picked');
  if (c.heartedByMe) bits.push('You hearted it');
  if (c.friendHearts)
    bits.push(`${c.friendHearts} friend${c.friendHearts === 1 ? '' : 's'} hearted it`);
  if (c.weather === 'indoor' && input.constraints.some((k) => k === 'indoors' || k === 'aircon'))
    bits.push('Indoors');
  if (c.nearestMrt && c.walkMinutes != null) bits.push(`${c.walkMinutes} min from ${c.nearestMrt}`);
  const cost = candidateCost(c);
  if (cost.max === 0) bits.push('Free');
  return bits.length ? bits.join(' · ') : 'Fits your time, budget and travel limit';
}

export type BuildResult =
  | { ok: true; plan: GeneratedPlan; candidates: RankedCandidate[] }
  | { ok: false; reason: 'no_candidates'; rejected: Record<string, number> };

/**
 * The deterministic plan: the best-scoring candidates, mixed across topics, in walking order from
 * the origin, inside the time and the budget. Used directly when no model is configured, and as
 * the fallback whenever a model's answer fails validation.
 */
const REASON_WORDS: Record<string, string> = {
  weather: 'your weather choice',
  budget: 'your budget',
  date: 'your date (it is not on that day)',
  travel: 'your travel limit',
};

export function buildPlan(candidates: readonly PlanCandidate[], input: PlannerInput): BuildResult {
  const ranked = rankCandidates(candidates, input);
  if (!ranked.length && !(input.activities ?? []).some((a) => a.where)) {
    const rejected: Record<string, number> = {};
    for (const c of candidates) {
      const r = rejectReason(c, input) ?? 'other';
      rejected[r] = (rejected[r] ?? 0) + 1;
    }
    return { ok: false, reason: 'no_candidates', rejected };
  }

  const cap = perPersonCap(input);
  const fitsCap = (spend: number, c: PlanCandidate) =>
    !Number.isFinite(cap) || spend + (candidateCost(c).max ?? Infinity) <= cap;
  const picked: PlanCandidate[] = [];
  const asked = new Map<string, string>(); // candidate id -> the row it answers
  const notes: string[] = [];
  let spend = 0;

  // 1. The person's own rows, in their order: a named place is used as asked (even if it breaks
  //    a rule, with a warning); otherwise the best real match for the activity.
  for (const a of input.activities ?? []) {
    let chosen: PlanCandidate | null = null;
    let pool: readonly PlanCandidate[] = ranked;
    if (a.where) {
      const found = findNamedPlace(a.where, candidates);
      if (found.kind === 'place' && !picked.includes(found.candidate)) {
        chosen = found.candidate;
        const why = rejectReason(chosen, input);
        if (why)
          notes.push(`Heads up: ${chosen.name} is outside ${REASON_WORDS[why] ?? 'your answers'}.`);
      } else if (found.kind === 'area') {
        const inArea = ranked.filter((c) => c.area === found.area);
        if (inArea.length) pool = inArea;
        else notes.push(`Nothing in ${found.area} fits your answers, so ${a.what} is elsewhere.`);
      } else if (found.kind === 'none') {
        notes.push(
          `Couldn’t find a place called “${a.where}” that fits, so it isn’t in the plan. You can add it as your own stop after saving.`,
        );
      }
    }
    if (!chosen) {
      // Equal matches: the one nearest the stop before it, so the route doesn't zigzag.
      const prev = picked.length ? point(picked[picked.length - 1]!) : null;
      const away = (c: PlanCandidate) => {
        const p = point(c);
        return prev && p ? Math.round(distanceKm(prev, p)) : 0;
      };
      chosen =
        pool
          .filter((c) => !picked.includes(c) && fitsCap(spend, c))
          .map((c, i) => ({ c, s: activityScore(c, a.what), d: away(c), i }))
          .filter((x) => x.s > 0)
          .sort((x, y) => y.s - x.s || x.d - y.d || x.i - y.i)[0]?.c ?? null;
      if (!chosen) notes.push(`Couldn’t find anywhere for “${a.what}” that fits your answers yet.`);
    }
    if (chosen && !picked.includes(chosen)) {
      picked.push(chosen);
      asked.set(chosen.id, a.what);
      spend += candidateCost(chosen).max ?? 0;
    }
  }

  // 2. Fill the time with the best-scoring rest, mixing topics; with rows given, prefer places
  //    near the stops already chosen.
  const want = Math.min(Math.max(DURATION_STOPS[input.duration], picked.length), 8);
  const anchors = picked.map(point).filter((p): p is { lat: number; lng: number } => !!p);
  const near = (c: RankedCandidate) => {
    const p = point(c);
    if (!anchors.length || !p) return c.score;
    return c.score - Math.min(...anchors.map((x) => distanceKm(x, p))) * 0.5;
  };
  const fill = anchors.length ? [...ranked].sort((a, b) => near(b) - near(a)) : ranked;
  const usedTopics = new Set(picked.map((c) => c.topic).filter(Boolean));
  for (const strict of [true, false]) {
    for (const c of fill) {
      if (picked.length >= want) break;
      if (picked.includes(c)) continue;
      if (strict && c.topic && usedTopics.has(c.topic)) continue;
      if (!fitsCap(spend, c)) continue;
      picked.push(c);
      spend += candidateCost(c).max ?? 0;
      if (c.topic) usedTopics.add(c.topic);
    }
  }
  if (!picked.length) {
    const rejected: Record<string, number> = {};
    for (const c of candidates) {
      const r = rejectReason(c, input) ?? 'other';
      rejected[r] = (rejected[r] ?? 0) + 1;
    }
    return { ok: false, reason: 'no_candidates', rejected };
  }

  // 3. Order: the person's rows keep their order; the rest follow by nearest next stop.
  const ordered: PlanCandidate[] = picked.filter((c) => asked.has(c.id));
  const left = picked.filter((c) => !asked.has(c.id));
  let here =
    (ordered.length ? point(ordered[ordered.length - 1]!) : null) ??
    input.origin ??
    (left[0] ? point(left[0]) : null);
  while (left.length) {
    let best = 0;
    if (here) {
      let bestKm = Infinity;
      left.forEach((c, i) => {
        const p = point(c);
        const km = p ? distanceKm(here!, p) : 50;
        if (km < bestKm) {
          bestKm = km;
          best = i;
        }
      });
    }
    const [next] = left.splice(best, 1);
    if (!next) break;
    ordered.push(next);
    here = point(next) ?? here;
  }

  const travels = ordered.map((c, i) => {
    const next = ordered[i + 1];
    if (!next) return null;
    const a = point(c);
    const b = point(next);
    return a && b ? travelEstimate(distanceKm(a, b)) : 20;
  });
  const travelTotal = travels.reduce<number>((s, t) => s + (t ?? 0), 0);
  const stay = Math.max(
    15,
    Math.round((DURATION_MINUTES[input.duration] - travelTotal) / ordered.length / 15) * 15,
  );

  let clock = input.startTime;
  const items: PlanItem[] = ordered.map((c, i) => {
    const start = clock;
    clock = addMinutes(clock, stay + (travels[i] ?? 0));
    const activity = asked.get(c.id);
    const alternatives = (
      activity
        ? ranked
            .filter((r) => !picked.includes(r) && activityScore(r, activity) > 0)
            .sort((a, b) => activityScore(b, activity) - activityScore(a, activity))
        : ranked.filter((r) => !picked.includes(r) && (r.topic === c.topic || !c.topic))
    )
      .slice(0, 3)
      .map((r) => r.id);
    const why = whyFor(c, input);
    return {
      venueId: c.id,
      venueKind: c.kind,
      name: c.name,
      start,
      durationMinutes: stay,
      travelToNextMinutes: travels[i] ?? null,
      costPerPerson: candidateCost(c),
      why: activity ? `You asked for ${activity} · ${why}`.slice(0, 240) : why,
      alternatives,
      ...(activity ? { activity } : {}),
    };
  });
  const usable = [...ranked, ...ordered.filter((c) => !ranked.some((r) => r.id === c.id))];

  return {
    ok: true,
    candidates: ranked,
    plan: finishPlan(
      {
        title: planTitle(ordered, input),
        summary: planSummary(ordered, input),
        why: planWhy(ordered, input),
        items,
        generatedBy: 'ranker',
        warnings: notes,
      },
      input,
      usable,
    ),
  };
}

function planTitle(stops: readonly PlanCandidate[], input: PlannerInput) {
  const area = stops.find((s) => s.area)?.area;
  const day = new Date(`${input.date}T12:00:00+08:00`).toLocaleDateString('en-SG', {
    weekday: 'long',
    timeZone: 'Asia/Singapore',
  });
  const acts = (input.activities ?? []).map((a) => a.what.trim()).filter(Boolean);
  if (acts.length) {
    const head = acts.slice(0, 2).join(' and ');
    const what = acts.length > 2 ? `${head} and more` : head;
    const title = `${what.charAt(0).toUpperCase()}${what.slice(1)}, ${day}${area ? ` in ${area}` : ''}`;
    return title.length <= 80 ? title : `${title.slice(0, 77)}...`;
  }
  return area ? `${day} around ${area}` : `${day} out`;
}

function planSummary(stops: readonly PlanCandidate[], input: PlannerInput) {
  const names = stops.map((s) => s.name);
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${PLAN_DURATION_LABELS[input.duration]} for ${input.groupSize === 1 ? 'you' : `${input.groupSize} people`}: ${list}.`;
}

function planWhy(stops: readonly PlanCandidate[], input: PlannerInput) {
  const why: string[] = [];
  const acts = input.activities ?? [];
  if (acts.length) {
    const met = acts.filter((a) =>
      stops.some(
        (s) =>
          activityScore(s, a.what) > 0 ||
          (a.where && findNamedPlace(a.where, [s]).kind === 'place'),
      ),
    ).length;
    why.push(
      `Covers ${met} of the ${acts.length} thing${acts.length === 1 ? '' : 's'} you want to do.`,
    );
  }
  const topics = stops.filter((s) => s.topic && input.topics.includes(s.topic)).length;
  if (topics) why.push(`${topics} of ${stops.length} stops match what you picked.`);
  if (input.budget !== 'flexible')
    why.push(
      input.budget === 'free'
        ? 'Every stop is free.'
        : `Keeps to your budget: ${PLAN_BUDGET_LABELS[input.budget].toLowerCase()} ${input.budgetScope === 'group' ? 'for the group' : 'a person'}.`,
    );
  if (input.travelLimit && input.origin)
    why.push(`Every stop is about ${input.travelLimit} minutes or less from ${input.origin.name}.`);
  const hearted = stops.filter((s) => s.heartedByMe || s.friendHearts).length;
  if (hearted) why.push(`${hearted} stop${hearted === 1 ? '' : 's'} hearted by you or friends.`);
  if (!why.length) why.push('Picked for your date, time and travel limit.');
  return why.slice(0, 5);
}

/**
 * Recomputes everything a generator must not decide on its own (costs, travel, warnings, date)
 * from the candidates, so a model can choose and word things but never change the facts.
 */
/** Notes about the person's own rows ("Couldn’t find ..."): kept through every edit. */
const REQUEST_NOTE = /^(Couldn’t find|Heads up:|Nothing in )/;

function finishPlan(
  draft: Pick<GeneratedPlan, 'title' | 'summary' | 'why' | 'items' | 'generatedBy'> & {
    warnings?: readonly string[];
  },
  input: PlannerInput,
  candidates: readonly PlanCandidate[],
): GeneratedPlan {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const items = draft.items.map((it, i) => {
    const c = byId.get(it.venueId)!;
    const after = draft.items[i + 1];
    const next = after ? byId.get(after.venueId) : null;
    const a = point(c);
    const b = next ? point(next) : null;
    return {
      ...it,
      name: c.name,
      venueKind: c.kind,
      costPerPerson: candidateCost(c),
      travelToNextMinutes: next ? (a && b ? travelEstimate(distanceKm(a, b)) : 20) : null,
      alternatives: it.alternatives.filter((id) => byId.has(id) && id !== it.venueId),
    };
  });
  const perPerson = sumCosts(items.map((i) => i.costPerPerson));
  const warnings: string[] = (draft.warnings ?? []).filter((w) => REQUEST_NOTE.test(w));
  if (input.constraints.includes('accessible'))
    warnings.push('Wheelchair access is not recorded for these places yet: check before you go.');
  if (input.constraints.includes('quiet'))
    warnings.push(
      'How crowded a place gets is not recorded: weekday mornings are usually quieter.',
    );
  if (!perPerson.verified) warnings.push('Some costs are estimates from the price band.');
  warnings.push('Travel times are rough estimates by public transport, not live routes.');
  return {
    ...draft,
    items,
    date: input.date,
    totalCostPerPerson: perPerson,
    totalCostGroup: sumCosts(
      items.map((i) => i.costPerPerson),
      input.groupSize,
    ),
    travel: {
      totalMinutes: items.reduce((s, i) => s + (i.travelToNextMinutes ?? 0), 0),
      estimated: true,
    },
    warnings: [...new Set(warnings)].map((w) => w.slice(0, 200)).slice(0, 8),
  };
}

export type ValidationResult = { ok: true; plan: GeneratedPlan } | { ok: false; errors: string[] };

/**
 * Checks a model's answer. Rejects anything that is not the strict shape, any venue id that is
 * not one of the candidates it was given (no invented places), repeats, and plans over budget;
 * then recomputes costs and travel from the stored data.
 */
export function validateGeneratedPlan(
  raw: unknown,
  input: PlannerInput,
  candidates: readonly PlanCandidate[],
): ValidationResult {
  const parsed = generatedPlanSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  const allowed = new Map(
    candidates.filter((c) => rejectReason(c, input) === null).map((c) => [c.id, c]),
  );
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const it of parsed.data.items) {
    if (!allowed.has(it.venueId)) errors.push(`unknown venue ${it.venueId}`);
    if (seen.has(it.venueId)) errors.push(`venue ${it.venueId} used twice`);
    seen.add(it.venueId);
  }
  if (parsed.data.date !== input.date) errors.push('wrong date');
  if (errors.length) return { ok: false, errors };
  const plan = finishPlan(parsed.data, input, [...allowed.values()]);
  const cap = perPersonCap(input);
  if (Number.isFinite(cap) && (plan.totalCostPerPerson.max ?? Infinity) > cap) {
    return { ok: false, errors: ['over budget'] };
  }
  return { ok: true, plan };
}

/** ISO start time of an item on the plan's date, in Singapore time. */
export const itemStartsAt = (date: string, hhmm: string) => `${date}T${hhmm}:00+08:00`;

/** A short, stable key for caching identical requests. */
export function plannerCacheKey(input: PlannerInput): string {
  const sorted = {
    ...input,
    topics: [...input.topics].sort(),
    constraints: [...input.constraints].sort(),
  };
  const s = JSON.stringify(sorted);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `p1-${(h >>> 0).toString(36)}-${s.length}`;
}

/**
 * The cache key as stored in `plan_generations.request_hash`: SHA-256 hex of the canonical
 * answers (the column only accepts 64 hex characters). Uses Web Crypto, present in Deno and Node.
 */
export async function plannerRequestHash(input: PlannerInput): Promise<string> {
  const bytes = new TextEncoder().encode(plannerCacheKey(input) + '\n' + canonicalInput(input));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('');
}

function canonicalInput(input: PlannerInput): string {
  return JSON.stringify({
    ...input,
    topics: [...input.topics].sort(),
    constraints: [...input.constraints].sort(),
  });
}

/** A row of `plan_candidates()` (migration 20261224000002). */
export type CandidateRow = {
  kind: string;
  id: string;
  name: string;
  topic: string | null;
  area: string | null;
  lat: number | null;
  lng: number | null;
  nearest_mrt: string | null;
  walk_minutes: number | null;
  cost_band: string | null;
  weather: string | null;
  photo_path: string | null;
  starts_on: string | null;
  ends_on: string | null;
  hearted_by_me: boolean | null;
  friend_hearts: number | null;
};

export function candidateFromRow(r: CandidateRow): PlanCandidate {
  const band = ['free', 'under_10', 'under_25', 'over_25'].includes(r.cost_band ?? '')
    ? (r.cost_band as CostBand)
    : null;
  const weather = ['indoor', 'sheltered', 'outdoor'].includes(r.weather ?? '')
    ? (r.weather as Weather)
    : null;
  return {
    kind: r.kind === 'event' ? 'event' : 'place',
    id: r.id,
    name: r.name,
    area: r.area,
    lat: r.lat,
    lng: r.lng,
    topic: (r.topic as CategoryKey | null) ?? null,
    tags: [],
    weather,
    costBand: band,
    priceMin: null,
    priceMax: null,
    nearestMrt: r.nearest_mrt,
    walkMinutes: r.walk_minutes,
    startsAt: r.starts_on ? `${r.starts_on}T00:00:00+08:00` : null,
    endsAt: r.ends_on
      ? `${r.ends_on}T23:59:00+08:00`
      : r.starts_on
        ? `${r.starts_on}T23:59:00+08:00`
        : null,
    heartedByMe: !!r.hearted_by_me,
    friendHearts: r.friend_hearts ?? 0,
    hasPhoto: !!r.photo_path,
  };
}

/**
 * The instructions a language model gets. It may only choose from the candidates it is given and
 * must answer with the generatedPlanSchema shape; validateGeneratedPlan checks the answer.
 */
export function modelPrompt(
  input: PlannerInput,
  candidates: readonly RankedCandidate[],
  draft: GeneratedPlan,
) {
  const list = candidates.map((c) => ({
    id: c.id,
    kind: c.kind,
    name: c.name,
    area: c.area,
    topic: c.topic,
    weather: c.weather,
    cost: costText(candidateCost(c)),
    mrt: c.nearestMrt,
    heartedByMe: c.heartedByMe,
    friendHearts: c.friendHearts,
  }));
  return {
    system:
      'You plan outings in Singapore. Choose stops ONLY from the candidate list, by id. ' +
      'Never invent a place, price, opening hour, date or travel time. Answer with one JSON ' +
      'object in exactly the shape of the draft plan and nothing else. Keep generatedBy "model".',
    user: JSON.stringify({
      answers: input,
      candidates: list,
      draft: { ...draft, generatedBy: 'model' },
    }),
  };
}

/**
 * A plan after the person edits it (swap, remove, reorder, change a stay): costs and travel are
 * recomputed from the candidates and the times follow one another from the first start.
 */
export function editedPlan(
  base: GeneratedPlan,
  items: readonly PlanItem[],
  input: PlannerInput,
  candidates: readonly PlanCandidate[],
): GeneratedPlan {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const kept = items.filter((i) => byId.has(i.venueId));
  const stops = kept.map((i) => byId.get(i.venueId)).filter((c): c is PlanCandidate => !!c);
  // The summary names the stops, so it always follows the edit (a model's prose could name a
  // stop that was removed). The planner's own title and reasons are rebuilt the same way; a
  // model's title is kept.
  const words =
    stops.length && base.generatedBy === 'ranker'
      ? { title: planTitle(stops, input), why: planWhy(stops, input) }
      : {};
  const summary = stops.length ? planSummary(stops, input) : base.summary;
  const plan = finishPlan({ ...base, ...words, summary, items: [...kept] }, input, candidates);
  let clock = kept[0]?.start ?? input.startTime;
  return {
    ...plan,
    items: plan.items.map((it) => {
      const start = clock;
      clock = addMinutes(clock, it.durationMinutes + (it.travelToNextMinutes ?? 0));
      return { ...it, start };
    }),
  };
}

/** A stop for a candidate, used when the person swaps in an alternative or adds a stop. */
export function itemFor(c: PlanCandidate, input: PlannerInput, durationMinutes: number): PlanItem {
  return {
    venueId: c.id,
    venueKind: c.kind,
    name: c.name,
    start: input.startTime,
    durationMinutes,
    travelToNextMinutes: null,
    costPerPerson: candidateCost(c),
    why: whyFor(c, input),
    alternatives: [],
  };
}

export type SwapResult =
  | { ok: true; plan: GeneratedPlan; removedId: string; addedId: string }
  | { ok: false; reason: 'no_stop' | 'no_alternative' };

/**
 * Swaps the stop at `index` for the next option that still fits, keeping every other stop, its
 * time slot and its stay. The new stop must pass every hard rule (weather, date, travel), must
 * not already be in the plan, and must keep the whole plan inside the budget. The stop's own
 * alternatives are tried first, then the rest of the ranked candidates, preferring the same topic.
 * Costs, travel and times are then recalculated by `editedPlan`, and the swapped-out stop goes to
 * the back of the new stop's alternatives so swapping again cycles round instead of running out.
 */
export function swapPlanStop(
  plan: GeneratedPlan,
  index: number,
  input: PlannerInput,
  candidates: readonly PlanCandidate[],
): SwapResult {
  const it = plan.items[index];
  if (!it) return { ok: false, reason: 'no_stop' };
  const ranked = rankCandidates(candidates, input);
  const byId = new Map(ranked.map((c) => [c.id, c]));
  const current = candidates.find((c) => c.id === it.venueId);
  const used = new Set(plan.items.map((x) => x.venueId));
  const cap = perPersonCap(input);
  const otherSpend = plan.items.reduce(
    (s, x, j) => (j === index ? s : s + (x.costPerPerson.max ?? Infinity)),
    0,
  );
  const fits = (c: PlanCandidate) =>
    !used.has(c.id) &&
    (!Number.isFinite(cap) || otherSpend + (candidateCost(c).max ?? Infinity) <= cap);

  const order: PlanCandidate[] = [
    ...it.alternatives.map((id) => byId.get(id)).filter((c): c is RankedCandidate => !!c),
    ...ranked.filter((c) => current?.topic && c.topic === current.topic),
    ...ranked,
  ];
  const next = order.find(fits);
  if (!next) return { ok: false, reason: 'no_alternative' };

  // A swapped stop keeps the thing the person asked for when the new place
  // still does it; otherwise the label would claim something untrue.
  const keeps = it.activity && activityScore(next, it.activity) > 0 ? it.activity : null;
  const base = itemFor(next, input, it.durationMinutes);
  const replaced: PlanItem = {
    ...base,
    ...(keeps
      ? { activity: keeps, why: `You asked for ${keeps} · ${base.why}`.slice(0, 240) }
      : {}),
    start: it.start,
    alternatives: [...it.alternatives.filter((id) => id !== next.id), it.venueId].slice(-3),
  };
  const swapped = editedPlan(
    plan,
    plan.items.map((x, j) => (j === index ? replaced : x)),
    input,
    candidates,
  );
  if (Number.isFinite(cap) && (swapped.totalCostPerPerson.max ?? Infinity) > cap) {
    return { ok: false, reason: 'no_alternative' };
  }
  return { ok: true, plan: swapped, removedId: it.venueId, addedId: next.id };
}
