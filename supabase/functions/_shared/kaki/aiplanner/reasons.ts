// GENERATED from packages/shared/src/aiplanner/reasons.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * reasons: "because Z hearted X". Built only from stored data the viewer may see (accepted
 * friends whose hearts are visible to them, enforced by RLS when the data is read), never by a
 * model. At most two per card, friend reasons first. A friend who hides their hearts from
 * recommendations is never named; they can only count towards "2 friends".
 */
import { INTERESTS } from '../interests.ts';
import type { LikedBy } from '../scores.ts';
import { cuisineMatches } from './retrieve.ts';
import type { Candidate, Reason, Requirements, Slot } from './types.ts';

export type FriendHeart = {
  friendId: string;
  /** null when the friend hid their hearts from recommendations: count, never name. */
  friendName: string | null;
  /** Exact place key: `catalogue:<uuid>` or `google_places:<place id>`. */
  candidateId: string;
  /** Kinds/cuisines of the hearted place, for "similar" reasons. */
  tags: string[];
  inGroup: boolean;
  placeName: string;
};

export type SocialContext = {
  hearts: FriendHeart[];
  /** Interest key -> how many friends picked it, out of those who may be counted. */
  groupInterests: Array<{ interest: string; count: number; groupSize: number }>;
  ownInterests: string[];
  /** The person's own hearts, for places like them. */
  ownHearts?: Array<{ candidateId: string; tags: string[]; placeName: string }>;
  /** In a group plan: how many friends are going. Those we know nothing about count as neutral. */
  going?: number;
  /** Hangoutz's own ratings and how many different people like it, by candidate id. */
  liked?: Map<string, LikedBy>;
};

export const EMPTY_SOCIAL: SocialContext = { hearts: [], groupInterests: [], ownInterests: [] };

const interestWords = (key: string) =>
  (INTERESTS.find((i) => i.key === key)?.label ?? key.replace(/_/g, ' ')).toLowerCase();

/** Kinds specific enough to call two places similar. "Restaurant" is not. */
const kindOf = (c: Candidate) =>
  /^(restaurant|other|activity|shop|food_court)$/.test(c.category) ? null : c.category;

/** An interest counts only when the stop itself is about it: "board games" for a board game cafe. */
export function interestFits(key: string, c: Candidate, slot: Slot | null): boolean {
  const it = INTERESTS.find((i) => i.key === key);
  const names = [key.replace(/_/g, ' '), ...(it ? [it.label, ...(it.aka ?? [])] : [])].map((n) =>
    n.toLowerCase().replace(/s$/, ''),
  );
  const about = [slot?.title, slot?.query, slot?.dish, slot?.kind, c.category, ...c.cuisine]
    .filter((x): x is string => !!x)
    .map((x) => x.toLowerCase().replace(/_/g, ' '));
  return names.some(
    (n) => n.length > 2 && about.some((a) => new RegExp(`\\b${escape(n)}s?\\b`).test(a)),
  );
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const listNames = (names: string[]) =>
  names.length <= 2
    ? names.join(' and ')
    : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

export function buildReasons(
  c: Candidate,
  slot: Slot | null,
  req: Requirements,
  ctx: SocialContext,
  practical: string[] = [],
): Reason[] {
  const out: Reason[] = [];
  const exact = ctx.hearts.filter((h) => h.candidateId === c.id);
  if (exact.length) {
    const named = exact.filter((h) => h.friendName).map((h) => h.friendName!);
    const hidden = exact.length - named.length;
    const text = named.length
      ? `${listNames(named)}${hidden ? ` and ${hidden} more friend${hidden > 1 ? 's' : ''}` : ''} hearted this`
      : `${exact.length} friend${exact.length > 1 ? 's' : ''} hearted this`;
    out.push({
      type: 'friend_hearted',
      text,
      friendIds: exact.filter((h) => h.friendName).map((h) => h.friendId),
    });
  }
  const top = ctx.groupInterests
    .filter((g) => g.count >= 2 && interestFits(g.interest, c, slot))
    .sort((a, b) => b.count - a.count)[0];
  if (top) {
    out.push({
      type: 'group_mutual',
      text: `${top.count} of your ${top.groupSize} friends like ${interestWords(top.interest)}`,
    });
  }
  if (!exact.length) {
    const similar = ctx.hearts.find(
      (h) =>
        h.friendName && h.placeName && h.tags.some((t) => c.cuisine.includes(t) || t === kindOf(c)),
    );
    if (similar) {
      out.push({
        type: 'friend_hearted_similar',
        text: `Similar to ${similar.placeName}, which ${similar.friendName} hearted`,
        friendIds: [similar.friendId],
      });
    }
  }
  const mine = (ctx.ownHearts ?? []).find(
    (h) => h.placeName && h.tags.some((t) => c.cuisine.includes(t) || t === kindOf(c)),
  );
  if (mine)
    out.push({ type: 'own_interest', text: `Similar to ${mine.placeName}, which you hearted` });
  const own = ctx.ownInterests.find((i) => interestFits(i, c, slot));
  if (own) out.push({ type: 'own_interest', text: `You like ${interestWords(own)}` });
  if (slot?.kind === 'meal' && slot.cuisine?.length && cuisineMatches(c, slot.cuisine)) {
    out.push({
      type: 'request_match',
      text: `You asked for ${slot.cuisine.map((x) => x[0]!.toUpperCase() + x.slice(1)).join(' or ')} food`,
    });
  } else if (slot?.kind === 'movie' && slot.title) {
    out.push({ type: 'request_match', text: `You asked for ${slot.title}` });
  }
  for (const p of practical) out.push({ type: 'practical', text: p });
  if (
    req.budgetPerPerson &&
    req.budgetPerPerson.max < 5000 &&
    c.cost &&
    c.cost.max != null &&
    c.cost.max <= req.budgetPerPerson.max
  )
    out.push({ type: 'practical', text: `Fits your $${req.budgetPerPerson.max} budget` });
  return out.slice(0, 2);
}
