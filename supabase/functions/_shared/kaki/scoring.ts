// GENERATED from packages/shared/src/scoring.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Plan suggestion algorithm (spec section 7.3). Pure and deterministic: the same input always
 * gives the same five places, so the app preview and the create-plan edge function agree.
 */
import type { PlaceCategory, PlaceTag, PriceBand } from './constants.ts';
import { isOpenAt, type OpeningHours } from './hours.ts';
import { interestFit } from './interests.ts';
import { seededRandom } from './random.ts';

export const SUGGESTION_COUNT = 5;
export const MAX_PER_CATEGORY = 2;
/** Fewer strict matches than this and we relax filters (area first, then tags). */
export const MIN_STRICT_MATCHES = 3;
const VISITED_RECENTLY_DAYS = 60;
const FRESH_DAYS = 30;
const DAY_MS = 86_400_000;

export const WEIGHTS = {
  creatorHearted: 3.0,
  overlapRatio: 2.0,
  socialProof: 0.5,
  socialProofCap: 5,
  tagMatch: 1.0,
  /** Full fit with the creator's free-time interests (see interests.ts). */
  interestFit: 1.2,
  shortWalk: 0.8,
  shortWalkMinutes: 8,
  visitedRecently: -1.5,
  freshness: 0.3,
  /** Jitter is in [0, jitterMax): enough to break ties, never enough to beat a real signal. */
  jitterMax: 0.05,
} as const;

export type Candidate = {
  id: string;
  category: PlaceCategory;
  area: string;
  priceBand: PriceBand;
  tags: readonly PlaceTag[];
  status: 'active' | 'closed' | 'hidden';
  walkMinutes: number | null;
  openingHours: OpeningHours | null;
  /** ISO timestamp. */
  createdAt: string;
};

export type ScoringInput = {
  /** Seeds the jitter. The plan id, or a draft id before the plan exists. */
  seed: string;
  /** "Now", injectable for tests. */
  now: Date;
  filters: {
    budgetMax: PriceBand | null;
    areas: readonly string[];
    tags: readonly PlaceTag[];
    startsAt: Date | null;
  };
  places: readonly Candidate[];
  creatorHearts: ReadonlySet<string>;
  /** place id -> ISO date the creator marked it visited. */
  creatorVisits: ReadonlyMap<string, string>;
  /** place id -> ids of friends (in the plan's audience) who hearted it. */
  friendHearts: ReadonlyMap<string, readonly string[]>;
  /** People invited (group members or picked friends), excluding the creator. */
  audienceSize: number;
  /** The creator's interest keys. Optional so older callers keep working. */
  creatorInterests?: readonly string[];
};

export type Relaxed = 'area' | 'tags';

export type ScoreBreakdown = {
  creatorHearted: number;
  friendsWhoHearted: number;
  tagMatchRatio: number;
  interestFit: number;
  shortWalk: boolean;
  visitedRecently: boolean;
  fresh: boolean;
  jitter: number;
};

export type Suggestion = {
  placeId: string;
  score: number;
  /** 0 = matched every filter, 1 = area relaxed, 2 = area and tags relaxed. */
  stage: 0 | 1 | 2;
  breakdown: ScoreBreakdown;
};

export type SuggestionResult = {
  suggestions: Suggestion[];
  /** Filters that were loosened to find enough places, in the order they were relaxed. */
  relaxed: Relaxed[];
  /** True when fewer than 5 diverse places existed and the category cap was lifted to fill. */
  diversityRelaxed: boolean;
};

type Filters = ScoringInput['filters'];

function passesHard(p: Candidate, f: Filters, opts: { area: boolean; tags: boolean }): boolean {
  if (p.status !== 'active') return false;
  if (f.budgetMax !== null && p.priceBand > f.budgetMax) return false;
  if (opts.area && f.areas.length > 0 && !f.areas.includes(p.area)) return false;
  if (opts.tags && !f.tags.every((t) => p.tags.includes(t))) return false;
  // Unknown hours never exclude a place; known-closed hours do.
  if (f.startsAt && isOpenAt(p.openingHours, f.startsAt) === false) return false;
  return true;
}

export function scorePlace(
  p: Candidate,
  input: ScoringInput,
): { score: number; breakdown: ScoreBreakdown } {
  const W = WEIGHTS;
  const creatorHearted = input.creatorHearts.has(p.id) ? 1 : 0;
  const friendsWhoHearted = input.friendHearts.get(p.id)?.length ?? 0;
  const planTags = input.filters.tags;
  const tagMatchRatio =
    planTags.length === 0 ? 0 : planTags.filter((t) => p.tags.includes(t)).length / planTags.length;
  const shortWalk = p.walkMinutes !== null && p.walkMinutes <= W.shortWalkMinutes;
  const fit = interestFit(input.creatorInterests ?? [], p);

  const visitedOn = input.creatorVisits.get(p.id);
  const visitedRecently =
    visitedOn !== undefined &&
    input.now.getTime() - new Date(visitedOn).getTime() <= VISITED_RECENTLY_DAYS * DAY_MS;
  const fresh = input.now.getTime() - new Date(p.createdAt).getTime() <= FRESH_DAYS * DAY_MS;
  const jitter = seededRandom(`${input.seed}:${p.id}`)() * W.jitterMax;

  const score =
    W.creatorHearted * creatorHearted +
    W.overlapRatio * (friendsWhoHearted / Math.max(1, input.audienceSize)) +
    W.socialProof * Math.min(friendsWhoHearted, W.socialProofCap) +
    W.tagMatch * tagMatchRatio +
    W.interestFit * fit +
    W.shortWalk * (shortWalk ? 1 : 0) +
    W.visitedRecently * (visitedRecently ? 1 : 0) +
    W.freshness * (fresh ? 1 : 0) +
    jitter;

  return {
    score,
    breakdown: {
      creatorHearted,
      friendsWhoHearted,
      tagMatchRatio,
      interestFit: fit,
      shortWalk,
      visitedRecently,
      fresh,
      jitter,
    },
  };
}

/** Top 5 places: strict matches first, at most 2 per category, relaxing filters when needed. */
export function suggestPlaces(input: ScoringInput, count = SUGGESTION_COUNT): SuggestionResult {
  const f = input.filters;
  const stages: { area: boolean; tags: boolean }[] = [
    { area: true, tags: true },
    { area: false, tags: true },
    { area: false, tags: false },
  ];

  const relaxed: Relaxed[] = [];
  const stageOf = new Map<string, 0 | 1 | 2>();
  for (let s = 0; s < stages.length; s++) {
    for (const p of input.places) {
      if (!stageOf.has(p.id) && passesHard(p, f, stages[s]!)) stageOf.set(p.id, s as 0 | 1 | 2);
    }
    const enough = stageOf.size >= Math.min(MIN_STRICT_MATCHES, count);
    if (enough) break;
    // Relaxing a filter the user didn't set changes nothing, so don't report it.
    const next = stages[s + 1];
    if (!next) break;
    if (s === 0 && f.areas.length > 0) relaxed.push('area');
    if (s === 1 && f.tags.length > 0) relaxed.push('tags');
  }

  const ranked: Suggestion[] = input.places
    .filter((p) => stageOf.has(p.id))
    .map((p) => {
      const { score, breakdown } = scorePlace(p, input);
      return { placeId: p.id, score, stage: stageOf.get(p.id)!, breakdown };
    })
    .sort((a, b) => a.stage - b.stage || b.score - a.score || a.placeId.localeCompare(b.placeId));

  const categoryOf = new Map(input.places.map((p) => [p.id, p.category]));
  const picked: Suggestion[] = [];
  const perCategory = new Map<string, number>();
  for (const s of ranked) {
    if (picked.length >= count) break;
    const cat = categoryOf.get(s.placeId)!;
    const n = perCategory.get(cat) ?? 0;
    if (n >= MAX_PER_CATEGORY) continue;
    perCategory.set(cat, n + 1);
    picked.push(s);
  }

  let diversityRelaxed = false;
  if (picked.length < count) {
    const chosen = new Set(picked.map((s) => s.placeId));
    for (const s of ranked) {
      if (picked.length >= count) break;
      if (chosen.has(s.placeId)) continue;
      picked.push(s);
      diversityRelaxed = true;
    }
  }

  return { suggestions: picked, relaxed, diversityRelaxed };
}

/** Plain-English note for the UI when filters were loosened. */
export function relaxedMessage(result: Pick<SuggestionResult, 'relaxed'>): string | null {
  const r = result.relaxed;
  if (r.length === 0) return null;
  if (r.length === 2) return 'Not enough matches, so we looked beyond your areas and vibe tags.';
  return r[0] === 'area'
    ? 'Not enough matches in your areas, so we looked in other areas too.'
    : 'Not enough matches for every vibe tag, so some picks match only a few.';
}
