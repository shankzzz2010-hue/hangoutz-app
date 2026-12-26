// GENERATED from packages/shared/src/scores.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * scores: every Hangoutz formula in one place (founder metrics, ADR-063). All are 0 to 100.
 *
 * A part nobody knows is left out and the rest are re-weighted: a gap is never a zero, and never
 * made up. Hard rules (place, price limit, date, age, diet, hidden) refuse before any of this runs.
 * Google's stars and review counts are never an input to any of these.
 */
export const clamp100 = (n: number) => Math.max(0, Math.min(100, n));

/** The mean of the known parts by weight, and how much of the weight was known (0 to 1). */
export function blend(parts: ReadonlyArray<readonly [number | null | undefined, number]>): {
  total: number | null;
  coverage: number;
} {
  const all = parts.reduce((n, [, w]) => n + w, 0);
  const known = parts.filter((p): p is readonly [number, number] => p[0] != null);
  const w = known.reduce((n, [, x]) => n + x, 0);
  return {
    total: w ? clamp100(known.reduce((n, [v, x]) => n + clamp100(v) * x, 0) / w) : null,
    coverage: all ? w / all : 0,
  };
}

// Match (HLAS) ----------------------------------------------------------------------------------------

export const HLAS_WEIGHTS = { query: 35, geography: 30, access: 20, suitability: 10, data: 5 };
export const EXCELLENT_MATCH = 90;
/** Below this nothing is shown. */
export const GOOD_MATCH = 75;
export type MatchParts = { [K in keyof typeof HLAS_WEIGHTS]: number | null };
export const matchScore = (p: MatchParts) =>
  blend((Object.keys(HLAS_WEIGHTS) as (keyof MatchParts)[]).map((k) => [p[k], HLAS_WEIGHTS[k]]))
    .total ?? 0;

/** Longest one-way trip most people here would still make, door to door. */
export const ACCEPTABLE_MINUTES = 90;
/** 60% the average person, 40% the worst-off one, so nobody is left with a terrible journey. */
export function journeyScore(
  trips: ReadonlyArray<{ minutes: number; people?: number }>,
  acceptable = ACCEPTABLE_MINUTES,
): number | null {
  if (!trips.length) return null;
  const each = trips.map((t) => 100 * Math.max(0, 1 - t.minutes / acceptable));
  const n = trips.reduce((s, t) => s + (t.people ?? 1), 0);
  const average = trips.reduce((s, t, i) => s + each[i]! * (t.people ?? 1), 0) / n;
  return clamp100(0.6 * average + 0.4 * Math.min(...each));
}

// Desirability (HDS) ----------------------------------------------------------------------------------

export const HDS_WEIGHTS = { licensed: 35, reviews: 20, hangoutz: 30, community: 15 };
/** At least this share of the weight must be known, or it says "Not enough data yet". */
export const HDS_MIN_COVERAGE = 0.3;
/** People needed before an average rating is shown or used. */
export const MIN_RATERS = 5;

export type LikedBy = {
  /** Ratings from a source whose licence allows this. None today. */
  licensed?: { average: number; count: number } | null;
  /** Share of reviews that are positive, from such a source. None today. */
  positiveShare?: { share: number; count: number } | null;
  /** Hangoutz's own ratings, 1 to 5. */
  hangoutz?: { average: number; count: number } | null;
  /** Different people who hearted or saved it, without the viewer and their friends. */
  community?: number | null;
};
/** 1 to 5 stars as 0 to 100, pulled towards the middle when few people rated. */
export const fairRating = (average: number, count: number, pull = 5) =>
  clamp100((((count * average + pull * 3) / (count + pull) - 1) / 4) * 100);

export function desirability(d: LikedBy): { total: number | null; coverage: number } {
  const rated = d.hangoutz && d.hangoutz.count >= MIN_RATERS ? d.hangoutz : null;
  const r = blend([
    [
      d.licensed ? fairRating(d.licensed.average, d.licensed.count, 20) : null,
      HDS_WEIGHTS.licensed,
    ],
    [
      d.positiveShare
        ? (100 * (d.positiveShare.share * d.positiveShare.count + 10)) /
          (d.positiveShare.count + 20)
        : null,
      HDS_WEIGHTS.reviews,
    ],
    [rated ? fairRating(rated.average, rated.count) : null, HDS_WEIGHTS.hangoutz],
    // Nobody yet says nothing about the place, so it is unknown, not bad.
    [d.community ? 50 + (50 * d.community) / (d.community + 10) : null, HDS_WEIGHTS.community],
  ]);
  return { total: r.coverage >= HDS_MIN_COVERAGE ? r.total : null, coverage: r.coverage };
}

// Discovery quality (HEIS) ----------------------------------------------------------------------------

export const HEIS_WEIGHTS = {
  novelty: 20,
  local: 15,
  fresh: 15,
  evidence: 15,
  practical: 15,
  unique: 10,
  audience: 5,
  story: 5,
};
export type DiscoveryPart = keyof typeof HEIS_WEIGHTS;
export const DISCOVERY_PART_LABELS: Record<DiscoveryPart, string> = {
  novelty: 'New or unusual',
  local: 'Belongs to Singapore',
  fresh: 'Fresh',
  evidence: 'Checked',
  practical: 'Easy to act on',
  unique: 'Not many like it',
  audience: 'Clear who it is for',
  story: 'Has a story',
};
export type DiscoveryParts = Partial<Record<DiscoveryPart, { score: number; why: string }>>;
/** Every part needs a written reason, or it does not count. No source means no evidence points. */
export function discoveryScore(parts: DiscoveryParts, hasSource: boolean): number {
  const at = (k: DiscoveryPart): number => {
    const p = parts[k];
    if (!p || !p.why.trim() || (k === 'evidence' && !hasSource)) return 0;
    return p.score;
  };
  return blend((Object.keys(HEIS_WEIGHTS) as DiscoveryPart[]).map((k) => [at(k), HEIS_WEIGHTS[k]]))
    .total!;
}

// You (IPS) and friends (FPS) -------------------------------------------------------------------------

export const NEUTRAL = 50;
export type Likes = {
  /** What they did with this very place. Ignoring it is not a dislike: leave it out. */
  direct?: 'liked' | 'disliked' | null;
  /** Places like it they liked, and ones they said are not for them. */
  similarLiked?: number;
  similarDisliked?: number;
  /** 0 to 100: how well its kind and qualities suit their interests and habits. */
  qualities?: number | null;
};
export function personScore(l: Likes): number {
  const up = l.similarLiked ?? 0;
  const down = l.similarDisliked ?? 0;
  return (
    blend([
      [l.direct ? (l.direct === 'liked' ? 100 : 0) : null, 55],
      // "Not for me" weighs twice as much as a like.
      [up || down ? NEUTRAL + 12 * up - 24 * down : null, 30],
      [l.qualities ?? null, 15],
    ]).total ?? NEUTRAL
  );
}
/** Each friend on their own first, then an equal average. Friends with nothing to go on count as 50. */
export function friendsScore(each: readonly number[], people = each.length): number {
  const n = Math.max(people, each.length);
  if (!n) return NEUTRAL;
  return clamp100((each.reduce((a, b) => a + b, 0) + NEUTRAL * (n - each.length)) / n);
}
/** Between -15 and +15. */
export const personalBonus = (ips: number, fps: number) =>
  0.2 * (clamp100(ips) - NEUTRAL) + 0.1 * (clamp100(fps) - NEUTRAL);

// The order -------------------------------------------------------------------------------------------

export const searchScore = (hlas: number, hds: number | null, bonus: number) =>
  clamp100((hds == null ? hlas : 0.65 * hlas + 0.35 * hds) + bonus);
export const exploreScore = (heis: number, hds: number | null, bonus: number) =>
  clamp100((hds == null ? heis : 0.6 * heis + 0.4 * hds) + bonus);

/** Said next to the results: what decides the order, and how much each thing counts. */
export const ORDER_NOTE =
  'How we order these: what you asked for counts 35%, the area 30%, the journey 20%, fitting your plan 10% and how much we know 5%. What you and your friends like can move a place up or down by up to 15 points. Google’s stars are shown but never counted.';

// The Explore page as a whole (EPQS), for admins --------------------------------------------------------

export const EPQS_WEIGHTS = {
  quality: 30,
  variety: 20,
  areas: 15,
  fresh: 10,
  reliable: 10,
  mix: 10,
  personal: 5,
};
export type PageCard = {
  score: number;
  type: string;
  area: string | null;
  fresh: boolean;
  sourced: boolean;
  price: string | null;
  personal: boolean;
};
export function pageScore(cards: readonly PageCard[]): number {
  if (!cards.length) return 0;
  const share = (f: (c: PageCard) => boolean) => (100 * cards.filter(f).length) / cards.length;
  const kinds = (f: (c: PageCard) => string | null, enough: number) =>
    (100 * Math.min(enough, new Set(cards.map(f).filter(Boolean)).size)) / enough;
  return blend([
    [cards.reduce((n, c) => n + c.score, 0) / cards.length, EPQS_WEIGHTS.quality],
    [kinds((c) => c.type, 8), EPQS_WEIGHTS.variety],
    [kinds((c) => c.area, 8), EPQS_WEIGHTS.areas],
    [share((c) => c.fresh), EPQS_WEIGHTS.fresh],
    [share((c) => c.sourced), EPQS_WEIGHTS.reliable],
    [kinds((c) => c.price, 4), EPQS_WEIGHTS.mix],
    [share((c) => c.personal), EPQS_WEIGHTS.personal],
  ]).total!;
}
