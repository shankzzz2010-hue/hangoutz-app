// GENERATED from packages/shared/src/hours.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Opening hours as stored in `places.opening_hours`:
 *   { mon: [["08:00","22:00"]], fri: [["18:00","02:00"]], sun: [] }
 * A missing day means "unknown", an empty array means "closed". A range whose end is at or
 * before its start runs past midnight into the next day (supper spots).
 * Singapore has no daylight saving, so local time is always UTC+8.
 */
export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Day = (typeof DAYS)[number];
export type TimeRange = readonly [string, string];
export type OpeningHours = Partial<Record<Day, readonly TimeRange[]>> & {
  /** What a public holiday does: shut, or the same as any day. Not known when left out. */
  ph?: 'closed' | 'usual';
};

const SG_OFFSET_MIN = 8 * 60;
const HHMM = /^([01]\d|2[0-4]):([0-5]\d)$/;

export function parseHHMM(s: string): number | null {
  const m = HHMM.exec(s);
  if (!m) return null;
  const mins = Number(m[1]) * 60 + Number(m[2]);
  return mins <= 24 * 60 ? mins : null;
}

/** Day index (0 = Sunday) and minutes since local midnight, in Singapore time. */
export function singaporeClock(date: Date): { day: number; minutes: number } {
  const local = new Date(date.getTime() + SG_OFFSET_MIN * 60_000);
  return { day: local.getUTCDay(), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

/**
 * true / false when hours are known for the relevant days, null when unknown
 * (scoring treats unknown as "don't filter out").
 */
export function isOpenAt(hours: OpeningHours | null | undefined, date: Date): boolean | null {
  if (!hours) return null;
  const { day, minutes } = singaporeClock(date);
  const today = hours[DAYS[day]!];
  const yesterday = hours[DAYS[(day + 6) % 7]!];
  if (today === undefined && yesterday === undefined) return null;

  for (const [o, c] of today ?? []) {
    const open = parseHHMM(o);
    const close = parseHHMM(c);
    if (open === null || close === null) continue;
    if (close > open ? minutes >= open && minutes < close : minutes >= open) return true;
  }
  // Late ranges from yesterday that spill past midnight.
  for (const [o, c] of yesterday ?? []) {
    const open = parseHHMM(o);
    const close = parseHHMM(c);
    if (open === null || close === null) continue;
    if (close <= open && minutes < close) return true;
  }
  if (today === undefined) return null;
  return false;
}

/** "Open late" filter: open at 22:30 on at least one day. */
export function opensLate(hours: OpeningHours | null | undefined): boolean {
  if (!hours) return false;
  return DAYS.some((d) =>
    (hours[d] ?? []).some(([o, c]) => {
      const open = parseHHMM(o);
      const close = parseHHMM(c);
      if (open === null || close === null) return false;
      return close <= open || close >= 22 * 60 + 30;
    }),
  );
}

const LABEL: Record<Day, string> = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
};

/** Rows for the place detail page, Monday first: [{ day: 'Mon', text: '08:00–22:00' }]. */
export function formatHours(
  hours: OpeningHours | null | undefined,
): { day: string; text: string }[] {
  if (!hours) return [];
  const order: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  return order
    .filter((d) => hours[d] !== undefined)
    .map((d) => {
      const ranges = hours[d] ?? [];
      return {
        day: LABEL[d],
        text: ranges.length ? ranges.map(([o, c]) => `${o}–${c}`).join(', ') : 'Closed',
      };
    });
}
