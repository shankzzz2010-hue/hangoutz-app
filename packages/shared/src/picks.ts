/**
 * picks: how "Our picks" weighs close against good (founder, 2027-01-02, ADR-118). "How far?" sets
 * the balance and nothing else here: Close by is 65 parts distance, If it's worth it is 65 parts how
 * good, Anywhere is half and half.
 */
import type { DiscoverContext, Judged } from './discover.ts';
import type { Reach } from './near.ts';
import { nichenessOf } from './nicheness.ts';

export const PICK_WEIGHTS: Readonly<Record<Reach, { near: number; good: number }>> = {
  close: { near: 65, good: 35 },
  auto: { near: 35, good: 65 },
  far: { near: 50, good: 50 },
};
/** Every this many kilometres halves how close it counts as. */
const HALF_KM = 4;

export type PickContext = Pick<
  DiscoverContext,
  'hearts' | 'popular' | 'ratings' | 'friends' | 'because'
>;

/**
 * How good we know a place to be, out of 100: what is special about it, whether someone checked it,
 * and what people here think. Only what we hold: never Google's stars. `personal` false leaves out
 * everything about the person asking.
 */
export function goodness(j: Judged, ctx: PickContext, personal = true): number {
  const c = j.card;
  const people = ctx.ratings.get(c.key);
  const liked = Math.min(15, 5 * (ctx.hearts.get(c.key) ?? 0)) + (ctx.popular.has(c.key) ? 15 : 0);
  const rated = people?.people ? (people.average - 3) * Math.min(10, 4 * people.people) : 0;
  const mine = personal
    ? Math.min(20, 10 * (ctx.friends.get(c.key)?.length ?? 0)) +
      4 * (ctx.because.get(c.key)?.strength ?? 0)
    : 0;
  return Math.max(
    0,
    Math.min(
      100,
      0.45 * nichenessOf(j, ctx).total +
        (c.facts?.hiddenGem ? 10 : 0) +
        (c.facts?.why && c.facts.whySource ? 15 : 0) +
        (c.photo === 2 ? 10 : 0) +
        (c.openData ? 0 : 10) +
        // It keeps a website: small, but it tells a going concern from a name on a list.
        (c.link ? 6 : 0) +
        (c.sure ? 4 : 0) +
        liked +
        rated +
        mine,
    ),
  );
}

/** The same places, best first for how far they would go. Without a distance, by how good alone. */
export function pickOrder<T>(
  pool: readonly T[],
  o: { reach: Reach; good: (t: T) => number; metres: (t: T) => number | null },
): T[] {
  if (pool.length < 2) return [...pool];
  const w = PICK_WEIGHTS[o.reach];
  const good = pool.map(o.good);
  const low = good.reduce((a, b) => Math.min(a, b), Infinity);
  // Places nothing tells apart are not pulled apart: a small difference stays a small one.
  const span = Math.max(40, good.reduce((a, b) => Math.max(a, b), 0) - low);
  const scored = pool.map((t, i) => {
    const m = o.metres(t);
    const near = m == null ? 0 : 0.5 ** (m / 1000 / HALF_KM);
    return { t, i, score: w.near * near + (w.good * (good[i]! - low)) / span };
  });
  const sorted = scored.sort((a, b) => b.score - a.score || a.i - b.i).map((s) => s.t);
  if (o.reach !== 'close') return sorted;
  // "Close by" never reaches past twice the closest (or 3 km) until nothing nearer is left.
  const far = (t: T) => o.metres(t) ?? 0;
  const most = Math.max(3000, 2 * pool.reduce((n, t) => Math.min(n, far(t)), Infinity));
  return [
    ...sorted.filter((t) => far(t) <= most),
    ...sorted.filter((t) => far(t) > most).sort((a, b) => far(a) - far(b)),
  ];
}
