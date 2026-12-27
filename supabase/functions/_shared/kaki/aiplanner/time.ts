// GENERATED from packages/shared/src/aiplanner/time.ts by scripts/sync-functions-shared.mjs. Do not edit.
/** Clock helpers for the planner. All times are Singapore wall-clock HH:MM (UTC+8, no DST). */

export const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Past midnight reads as the next day's clock: a day may run to 2am (ADR-082). */
export const toHHMM = (minutes: number): string => {
  const m = Math.max(0, Math.round(minutes)) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** When the day ends, in minutes from its midnight. "2am" after a 7pm start is the next morning. */
export const endMinutes = (start: string | null | undefined, end: string): number => {
  const e = toMin(end);
  return e <= (start ? toMin(start) : 5 * 60) ? e + 1440 : e;
};

/** The start of each stop in minutes that only go up, so 00:30 comes after 23:00. */
export function runningStarts(stops: ReadonlyArray<{ start: string }>): number[] {
  let day = 0;
  let was = -1;
  return stops.map((s) => {
    const m = toMin(s.start);
    // Back by more than half a day can only be midnight. Less is a stop out of order, and stays so.
    if (was >= 0 && m + day < was - 720) day += 1440;
    was = m + day;
    return was;
  });
}

/** Rounds up to the next 5 minutes, so times read like a person wrote them. */
export const ceil5 = (minutes: number): number => Math.ceil(minutes / 5) * 5;

/** The Singapore calendar date (YYYY-MM-DD) of an instant. */
export function sgDateOf(now: Date): string {
  return new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** Day of week (0 = Sunday) of a YYYY-MM-DD date. */
export const weekday = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The next given weekday strictly after today (next Saturday on a Saturday is a week away). */
export function nextWeekday(today: string, dow: number, includeToday = false): string {
  const diff = (dow - weekday(today) + 7) % 7;
  return addDays(today, diff === 0 && !includeToday ? 7 : diff);
}

export const DAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
