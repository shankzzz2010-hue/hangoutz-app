// GENERATED from packages/shared/src/aiplanner/rain.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * rain: when the official forecast says showers, the day changes, not just the packing list. An
 * outdoor stop with no time of its own moves out of the wet hours: by trading places with an indoor
 * stop when the person did not say "then", or by starting before or after the rain.
 */
import { clock12, isOutdoors } from '../context.ts';
import { toHHMM, toMin } from './time.ts';
import type { Plan, Slot, Stop } from './types.ts';

export type Wet = { from: number; to: number; words: string };

export const outdoors = (s: { candidate: Stop['candidate']; title?: string | null }): boolean =>
  isOutdoors({ ...s.candidate, title: s.title ?? null });

/** Minutes of outdoor stops inside the wet hours. */
export function wetMinutes(plan: Plan, wet: Wet, open: Set<string>): number {
  return plan.stops
    .filter((s) => open.has(s.id))
    .reduce((n, s) => {
      const end = toMin(s.start) + s.durationMinutes;
      return n + Math.max(0, Math.min(end, wet.to) - Math.max(toMin(s.start), wet.from));
    }, 0);
}

export type Arrangement = { order: number[]; targets: Map<number, string> };

const free = (s: Slot) =>
  (s.kind === 'activity' || s.kind === 'rest') &&
  !s.time?.target &&
  !s.time?.notBefore &&
  !s.time?.notAfter;

function permutations(xs: number[]): number[][] {
  if (xs.length < 2) return [xs];
  return xs.flatMap((x, i) =>
    permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r]),
  );
}

/** Other ways to run the same day that might keep the outdoor stops dry. */
export function dryArrangements(
  slots: readonly Slot[],
  open: ReadonlySet<number>,
  wet: Wet,
  ordered: boolean,
): Arrangement[] {
  const all = slots.map((_, i) => i);
  const movable = all.filter((i) => free(slots[i]!)).slice(0, 4);
  const orders = ordered
    ? [all]
    : permutations(movable).map((p) => {
        let k = 0;
        return all.map((i) => (movable.includes(i) ? p[k++]! : i));
      });
  // A single outdoor stop with nothing to trade with can still go first or last.
  if (!ordered)
    for (const i of movable.filter((m) => open.has(m))) {
      const rest = all.filter((x) => x !== i);
      orders.push([i, ...rest], [...rest, i]);
    }
  const out: Arrangement[] = [];
  const seen = new Set<string>();
  for (const order of orders) {
    const targets: Array<Map<number, string>> = [new Map()];
    const first = order[0]!;
    const last = order.at(-1)!;
    if (open.has(first) && free(slots[first]!) && wet.from >= 600)
      targets.push(new Map([[first, toHHMM(Math.max(480, wet.from - 180))]]));
    if (open.has(last) && free(slots[last]!) && wet.to <= 19 * 60)
      targets.push(new Map([[last, toHHMM(wet.to)]]));
    for (const t of targets) {
      const key = `${order.join()}|${[...t].join()}`;
      if (!seen.has(key)) out.push({ order, targets: t });
      seen.add(key);
    }
  }
  return out.slice(0, 40);
}

/** What changed, as a friend would say it. */
export function movedText(plan: Plan, wet: Wet, open: Set<string>): string {
  const out = plan.stops.filter((s) => open.has(s.id));
  const shelter = plan.stops.find(
    (s) =>
      !open.has(s.id) && toMin(s.start) < wet.to && toMin(s.start) + s.durationMinutes > wet.from,
  );
  const moved = out.map((s) => `${s.candidate.name} at ${clock12(s.start)}`).join(' and ');
  return `Showers are forecast ${wet.words}, so we put ${moved}${shelter ? `, and ${shelter.candidate.name} while it’s wet` : ' to miss them'}. Bring an umbrella anyway.`;
}
