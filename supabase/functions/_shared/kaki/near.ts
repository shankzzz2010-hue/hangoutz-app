// GENERATED from packages/shared/src/near.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * near: which places come first when there are more than anyone will read (ADR-098). The rule is the
 * founder's: fifty at a time; at least thirty of them round where the person is, or round the middle
 * when friends are coming; the thing itself before anything like it; and "50 more" only ever adds.
 * One rule for every activity, in sidequests and in Describe your day.
 */

/** How many at a time, and how many when there is little of it in all of Singapore. */
export const BATCH = 50;
export const SMALL_BATCH = 20;
/** Fewer than this in the whole country is a rare thing. */
export const COMMON = 80;
/** Of each batch, this much is simply the closest there is. */
const CLOSE = 0.6;
/** And this much of it is beyond doubt (ADR-097). */
const BEYOND_DOUBT = 0.2;

export const batchSize = (inSingapore: number) =>
  inSingapore > 0 && inSingapore < COMMON ? SMALL_BATCH : BATCH;

/**
 * How far something is worth going for, in the kilometres that halve its score (ADR-100). It follows
 * from how far apart they are in Singapore: a cafe is on every corner, and nobody minds crossing the
 * island for the one shop that has it. People can say otherwise, and nothing is ever turned away.
 */
export type Reach = 'auto' | 'close' | 'far';
export const patienceFor = (inSingapore: number, reach: Reach = 'auto'): number => {
  const own = Math.min(40, Math.max(3, 2.5 * Math.sqrt(730 / Math.max(1, inSingapore))));
  return reach === 'far' ? 120 : reach === 'close' ? Math.max(1, own / 8) : own;
};
/** Match times distance, out of 100: what decides the order. */
export const wishScore = (match: number, km: number, patience: number) =>
  100 * match * 0.5 ** (km / patience);

export type NearRules<T> = {
  /** Kilometres from where they are, or from the middle. */
  km: (t: T) => number;
  /** 2 the thing itself beyond doubt, 1 the thing itself, 0 only like it. */
  grade: (t: T) => 0 | 1 | 2;
  /** How well it answers what was asked, up to 1. Half as good is as bad as one `patience` further. */
  match?: (t: T) => number;
  /** Kilometres that halve a score: `patienceFor()`. */
  patience?: number;
  /** What sort of thing it is, so a broad wish gets some of each. */
  sort: (t: T) => string;
  /** A chain's outlets are one name. */
  brand: (t: T) => string;
  /** Worth a slightly longer trip: something they like, or something unusual. */
  special?: (t: T) => boolean;
  /** How much of a batch those get: a fifth, unless they are what was asked for. */
  share?: number;
  /** Kilometres added to one that is only like it, the less like it the more. */
  apart?: (t: T) => number;
  size: number;
  /** Batches worked out with care; what is after them is simply the closest first. */
  batches?: number;
};

/** Everything, in the order to show it. Nothing is dropped, and a longer look only goes further down. */
export function nearFirst<T>(all: readonly T[], r: NearRules<T>): T[] {
  const km = new Map(all.map((t) => [t, r.km(t)]));
  const grade = new Map(all.map((t) => [t, r.grade(t)]));
  // The order of `wishScore()`, in kilometres: a weaker match waits as if it were further away.
  const patience = r.patience ?? 3;
  const less = (t: T) => patience * Math.log2(1 / Math.max(0.02, r.match?.(t) ?? 1));
  const cost = (t: T) => km.get(t)! + less(t) + (grade.get(t) === 2 ? 0 : 0.7);
  const by = (f: (t: T) => number) => (a: T, b: T) => f(a) - f(b);
  let left = all.filter((t) => grade.get(t)! > 0).sort(by(cost));
  const like = all
    .filter((t) => grade.get(t) === 0)
    .sort(by((t) => km.get(t)! + (r.apart?.(t) ?? 0)));
  const out: T[] = [];
  for (let n = 0; left.length && n < (r.batches ?? 4); n++) {
    const size = Math.min(r.size, left.length);
    const close = Math.ceil(size * CLOSE);
    const batch = new Set<T>();
    const brands = new Set<string>();
    const add = (t: T) => {
      batch.add(t);
      brands.add(r.brand(t));
    };
    // Round here: as far as it takes to have enough to choose from, and no further.
    const reach = cost(left[Math.min(left.length, Math.ceil(close * 1.5)) - 1]!);
    const here = left.filter((t) => cost(t) <= reach);
    /** Names not on the list yet, the closest outlet of each; the others after them. */
    const fresh = (ts: readonly T[]) => {
      const had = new Set(brands);
      const again: T[] = [];
      const one = ts.filter((t) => {
        const b = r.brand(t);
        if (!had.has(b)) return !!had.add(b);
        again.push(t);
        return false;
      });
      return [...one, ...again];
    };
    // Beyond doubt is worth going a little further for, never and never past the same thing round the corner (ADR-107).
    const worth = Math.min(...left.map((t) => km.get(t)!)) * 1.5 + 0.7;
    for (const t of turns(fresh(here.filter((x) => grade.get(x) === 2 && km.get(x)! <= worth)), r.sort).slice(0, Math.ceil(size * BEYOND_DOUBT))) add(t); // prettier-ignore
    for (const t of turns(fresh(here.filter((x) => !batch.has(x))), r.sort)) {
      if (batch.size >= close) break;
      add(t);
    }
    const first = [...batch];
    // The rest may go a little further for something they like or have never seen, then the closest.
    const more = left.filter((t) => !batch.has(t));
    const further = more.filter((t) => cost(t) <= Math.max(reach * 2.5, reach + 3));
    const liked = r.special ? turns(fresh(further.filter(r.special)), r.sort) : [];
    const wide: T[] = [];
    for (const t of [
      ...liked.slice(0, Math.ceil(size * (r.share ?? 0.2))),
      ...turns(fresh(further), r.sort),
      ...more,
    ]) {
      // prettier-ignore
      if (batch.size >= size) break;
      if (batch.has(t)) continue;
      add(t);
      wide.push(t);
    }
    const doubtless = Math.ceil(size * BEYOND_DOUBT);
    const sure = first.filter((t) => grade.get(t) === 2 && km.get(t)! <= worth).sort(by(cost)).slice(0, doubtless); // prettier-ignore
    out.push(
      ...sure,
      ...first.filter((t) => !sure.includes(t)).sort(by(cost)),
      ...wide.sort(by(cost)),
    );
    left = left.filter((t) => !batch.has(t));
  }
  return [...out, ...left, ...like];
}

/** One of each sort, then round again. With one sort, the order given. */
function turns<T>(ts: readonly T[], sort: (t: T) => string): T[] {
  const queues = new Map<string, T[]>();
  for (const t of ts) {
    const q = queues.get(sort(t));
    if (q) q.push(t);
    else queues.set(sort(t), [t]);
  }
  if (queues.size < 2) return [...ts];
  const qs = [...queues.values()];
  return Array.from({ length: Math.max(...qs.map((q) => q.length)) }, (_, i) =>
    qs.flatMap((q) => q[i] ?? []),
  ).flat();
}
