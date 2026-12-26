/**
 * The live chart: answers over the voting window (default 24 hours). It starts at 0 when the
 * plan is created and steps up in straight lines, one step per "yes", until now. Nothing is
 * smoothed or invented; the rest of the window stays empty until it happens.
 */
export type StepPoint = { x: number; y: number };

export type StepSeries = {
  /** x in 0..1 across the window, y = cumulative count. Ends at "now" (or the window's end). */
  points: StepPoint[];
  total: number;
  /** Where "now" sits in the window, 0..1. */
  nowX: number;
};

const DAY = 86_400_000;

export function stepSeries(
  times: readonly string[],
  start: string,
  end: string | null,
  now: number,
): StepSeries {
  const t0 = Date.parse(start);
  const t1 = end ? Math.max(Date.parse(end), t0 + 60_000) : t0 + DAY;
  const span = t1 - t0;
  const clampX = (t: number) => Math.min(1, Math.max(0, (t - t0) / span));
  const nowX = clampX(now);
  const sorted = times
    .map(Date.parse)
    .filter((t) => Number.isFinite(t) && t <= now)
    .sort((a, b) => a - b);
  const points: StepPoint[] = [{ x: 0, y: 0 }];
  let y = 0;
  for (const t of sorted) {
    const x = clampX(t);
    points.push({ x, y }); // flat up to the moment...
    y += 1;
    points.push({ x, y }); // ...then straight up
  }
  points.push({ x: Math.max(nowX, points.at(-1)!.x), y });
  return { points, total: y, nowX };
}

/**
 * The chart's "now": the clock, but never earlier than the latest answer. Screens refresh the
 * clock once a minute, so without this an answer that just arrived sits after "now" and is not
 * drawn (the chart said "1 person in" next to "Yes · 4").
 */
export function chartNow(times: readonly string[], now: number): number {
  let latest = now;
  for (const t of times) {
    const v = Date.parse(t);
    if (Number.isFinite(v) && v > latest) latest = v;
  }
  return latest;
}

/** "3 yes in the first 6h · 18h left" style readout. */
export function windowReadout(total: number, end: string | null, now: number): string {
  const left = end ? Date.parse(end) - now : null;
  const tail =
    left === null
      ? ''
      : left <= 0
        ? ' · Deadline passed'
        : left < 3_600_000
          ? ' · Deadline within the hour'
          : ` · ${Math.round(left / 3_600_000)}h to the deadline`;
  return `${total} going${tail}`;
}

/** Answers since 09:00 Singapore time today (for the Plans tab caption). */
export function sinceNine(times: readonly string[], now: number): number {
  const sg = new Date(now + 8 * 3_600_000);
  const nine = Date.UTC(sg.getUTCFullYear(), sg.getUTCMonth(), sg.getUTCDate(), 9) - 8 * 3_600_000;
  const from = now >= nine ? nine : nine - DAY;
  return times.filter((t) => Date.parse(t) >= from).length;
}
