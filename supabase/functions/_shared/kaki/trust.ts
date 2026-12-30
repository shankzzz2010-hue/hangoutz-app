// GENERATED from packages/shared/src/trust.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * The first fifth of a long list must be right; the rest may be anything that fits (founder,
 * 2026-12-30, ADR-097). One test for every list, so Explore, a sidequest and a planned day agree.
 */
export const HEAD = 0.2;
/** Even a short list opens with a few that are beyond doubt, when there are any. */
const LEAST = 4;

/** Older than this and the open data's word that it is still there is not enough for the top. */
const FRESH_DAYS = 400;
export type OpenRecord = {
  confidence: number;
  checked_on: string | null;
  /** Its pin is where OneMap puts its address. */
  spot_ok?: boolean | null;
  closed?: string | null;
};
/** It is there, it is open and it is where we say, as far as anyone can know from the record. */
export const solid = (r: OpenRecord, now: string): boolean =>
  !!r.spot_ok &&
  !r.closed &&
  r.confidence >= 0.9 &&
  !!r.checked_on &&
  Date.parse(now) - Date.parse(r.checked_on) <= FRESH_DAYS * 86_400_000;

/**
 * The best ones that are beyond doubt fill the first fifth, then the ones that are at least exactly
 * the thing; nothing else changes place. `grade`: 2 beyond doubt, 1 the thing itself, 0 neither.
 */
export function headFirst<T>(list: readonly T[], grade: (t: T) => 0 | 1 | 2): T[] {
  const n = Math.max(LEAST, Math.ceil(list.length * HEAD));
  const g = new Map(list.map((t) => [t, grade(t)]));
  const head = [2, 1].flatMap((want) => list.filter((t) => g.get(t) === want)).slice(0, n);
  const led = new Set(head);
  return [...head, ...list.filter((t) => !led.has(t))];
}
