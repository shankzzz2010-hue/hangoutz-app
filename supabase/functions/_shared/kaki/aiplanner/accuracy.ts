// GENERATED from packages/shared/src/aiplanner/accuracy.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * accuracy: how well a venue answers the request (HLAS), how much people like it (HDS), and how
 * much this person and the friends coming would (PB). The formulas live in `../scores.ts`; this file
 * only works out each part from what is known about the venue. Google's stars and review counts are
 * never read here (ADR-063): they are shown on their own, labelled as Google's.
 */
import {
  clamp100,
  desirability,
  friendsScore,
  journeyScore,
  matchScore,
  personalBonus,
  personScore,
  searchScore,
  blend,
  NEUTRAL,
} from '../scores.ts';
import { distanceKm } from './time.ts';
import { straightLine } from './travel.ts';
import { matchCuisine, matchDish, matchWhat, phraseIn, qualifiersMissing } from './what.ts';
import { interestFits, type SocialContext } from './reasons.ts';
import type { Candidate, Requirements, Scores, Slot } from './types.ts';

type Point = { lat: number; lng: number };
export type AccuracyContext = {
  /** Where people set off from: the start they gave, or the areas a group chose to share. */
  people: Array<Point & { people: number }>;
  /** Where the day is, when no place was asked for. */
  near: Point | null;
  /** True when the venue is inside the place asked for. */
  inside: boolean;
  /** Was a place asked for at all? */
  placeAsked: boolean;
  /** Position in the search engine's own answer, 0 first. */
  order?: number;
  social: SocialContext;
  /** 0..1: how well the kind of venue suits the occasion. */
  occasion?: number;
  /** -1..1: what this person tends to keep or swap out, for this kind of venue. */
  taste?: number | null;
};

/** End to end by MRT is about two hours: the longest one-way trip a day out here can need. */
const LONGEST_TRIP = 120;

export function accuracyOf(
  c: Candidate,
  slot: Slot,
  req: Requirements,
  ctx: AccuracyContext,
): Scores['accuracyParts'] & { total: number; note: string | null } {
  const m = matchWhat(c, slot, req.dietary ?? []);
  const asked = slot.venue ?? slot.dish ?? slot.query ?? slot.title ?? '';
  const missing = qualifiersMissing(c, slot);
  let query = !m.ok ? 0 : m.status === 'verified' ? 96 : m.status === 'estimated' ? 84 : 65;
  if (m.ok && asked && phraseIn(asked, c.name)) query = 100;
  if (m.ok && missing.length) query = Math.min(query, 78);
  // "Preferably Thai": anything passes, but Thai comes first.
  const wished = slot.dish ? matchDish(c, slot.dish) : matchCuisine(c, slot.cuisine);
  if (m.ok && slot.softWhat && !wished.ok) query = Math.min(query, 75);
  if (m.ok) query -= Math.min(6, (ctx.order ?? 0) * 0.5);

  // The place they asked for, or how close it is to the rest of the day when they named none.
  const geography = ctx.placeAsked
    ? ctx.inside
      ? 100
      : 0
    : ctx.near
      ? clamp100(100 - Math.max(0, distanceKm(ctx.near, c) - 1))
      : null;

  const access = journeyScore(
    ctx.people.map((p) => ({
      minutes: straightLine(p, c, req.transport, '').minutes,
      people: p.people,
    })),
    LONGEST_TRIP,
  );

  const cap = req.budgetPerPerson?.max;
  const cheap = req.softPrefs.includes('cheap');
  const suitability = blend([
    [(ctx.occasion ?? 1) * 100, 2],
    [
      cap != null && c.cost
        ? c.cost.min <= cap
          ? // Out to spend a bit: a food court still shows, after places worth the treat.
            (req.budgetPerPerson?.min ?? 0) >= 60 && slot.kind === 'meal' && (c.cost.max ?? 99) < 20
            ? 60
            : 100
          : 0
        : cheap && c.cost
          ? c.cost.min <= 15
            ? 100
            : 30
          : null,
      2,
    ],
    [req.wheelchair ? (c.wheelchair === true ? 100 : 50) : null, 2],
    [c.hours ? (c.hours.open === c.hours.close ? 0 : 100) : null, 1],
  ]).total!;
  // How much a source told us, and how sure it is. Never how many people rated it.
  const data =
    (c.address ? 30 : 0) +
    (c.tags?.length ? 20 : 0) +
    (c.hours ? 20 : 0) +
    (c.cost ? 10 : 0) +
    (c.confidence ?? (c.prov.status === 'verified' ? 1 : 0.5)) * 20;

  return {
    query,
    geography,
    access,
    suitability,
    data,
    total: m.ok ? matchScore({ query, geography, access, suitability, data }) : 0,
    note: missing.length
      ? `Not confirmed as ${missing.join(' ')}`
      : m.ok && m.status !== 'verified'
        ? `Likely match: ${m.how}`
        : null,
  };
}

const VAGUE = /^(restaurant|other|activity|shop|shopping|food_court)$/;
const similarTo = (tags: string[], c: Candidate) =>
  tags.some((t) => c.cuisine.includes(t) || (t === c.category && !VAGUE.test(t)));

/** What this person and the friends coming would think of it, from what each chose to share. */
export function tasteFor(
  c: Candidate,
  slot: Slot,
  s: SocialContext,
  kept: number | null = null,
): { bonus: number; basis: Scores['basis'] } {
  const mine = s.ownHearts ?? [];
  const interest = s.ownInterests.some((i) => interestFits(i, c, slot));
  const own = {
    direct: mine.some((h) => h.candidateId === c.id) ? ('liked' as const) : null,
    similarLiked: mine.filter((h) => h.candidateId !== c.id && similarTo(h.tags, c)).length,
    qualities:
      kept != null || interest ? clamp100(NEUTRAL + (interest ? 30 : 0) + (kept ?? 0) * 50) : null,
  };
  // Each friend on their own, then an equal average. In a group, only the people going count.
  const theirs = new Map<string, { direct: 'liked' | null; similarLiked: number }>();
  for (const h of s.hearts) {
    if (s.going != null && !h.inGroup) continue;
    const exact = h.candidateId === c.id;
    if (!exact && !similarTo(h.tags, c)) continue;
    const f = theirs.get(h.friendId) ?? { direct: null, similarLiked: 0 };
    if (exact) f.direct = 'liked';
    else f.similarLiked++;
    theirs.set(h.friendId, f);
  }
  const friends = [...theirs.values()].map((f) => personScore(f));
  return {
    bonus: personalBonus(personScore(own), friendsScore(friends, s.going ?? friends.length)),
    basis: [
      ...(own.direct || own.similarLiked || own.qualities != null ? (['you'] as const) : []),
      ...(friends.length ? (['friends'] as const) : []),
    ],
  };
}

export function scoresFor(
  c: Candidate,
  slot: Slot,
  req: Requirements,
  ctx: AccuracyContext,
): Scores {
  const { total, note, ...parts } = accuracyOf(c, slot, req, ctx);
  const hds = desirability(
    ctx.social.liked?.get(c.id) ??
      (c.catalogueId ? ctx.social.liked?.get(c.catalogueId) : null) ??
      {},
  );
  const { bonus, basis } = tasteFor(c, slot, ctx.social, ctx.taste);
  const r = (n: number) => Math.round(n);
  const rn = (n: number | null) => (n == null ? null : r(n));
  return {
    accuracy: r(total),
    accuracyParts: {
      query: r(parts.query),
      geography: rn(parts.geography),
      access: rn(parts.access),
      suitability: r(parts.suitability),
      data: r(parts.data),
    },
    desirability: rn(hds.total),
    bonus: Math.round(bonus * 10) / 10,
    basis,
    final: Math.round(searchScore(total, hds.total, bonus) * 10) / 10,
    note,
  };
}

/** One outlet per chain and no doubles, so five choices are five different places. */
export function distinct<T extends { candidate: Candidate }>(
  xs: T[],
  sameBrandIsFine = false,
): T[] {
  const seen = new Set<string>();
  return xs.filter(({ candidate: c }) => {
    const brand = c.name
      .toLowerCase()
      .split(/\s+[@|(–-]\s*|\s+at\s+|\s*[@|(]/)[0]!
      .replace(/[^\p{L}\p{N}]+/gu, '');
    if (sameBrandIsFine || !brand) return true;
    if (seen.has(brand)) return false;
    seen.add(brand);
    return true;
  });
}
