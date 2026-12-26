/**
 * Plan times are always Singapore time (UTC+8, no daylight saving), whatever the device's
 * zone, so a link opened abroad still shows the real meet-up time. Manual maths rather than
 * Intl time zones: identical on Hermes, browsers and the server renderer.
 */
const SG_OFFSET_MS = 8 * 3_600_000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A Date whose UTC fields read as Singapore wall-clock time. */
function sg(date: Date): Date {
  return new Date(date.getTime() + SG_OFFSET_MS);
}

/** Midnight (Singapore) of the given instant's Singapore day, as a real instant. */
export function sgStartOfDay(date: Date): Date {
  const d = sg(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - SG_OFFSET_MS);
}

export function formatDay(date: Date): string {
  const d = sg(date);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function formatTime(date: Date): string {
  const d = sg(date);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** ['Sat 14 Dec', '2:00 PM'] for an Overline, or ['Date to be decided']. */
export function planWhen(iso: string | null): string[] {
  if (!iso) return ['Date to be decided'];
  const d = new Date(iso);
  return [formatDay(d), formatTime(d)];
}

export type DayOption = { value: string; label: string; start: Date };

/** Today and the next 13 days, labelled "Today", "Tomorrow", then "Sat 14 Dec". */
export function dayOptions(now: Date, count = 14): DayOption[] {
  const today = sgStartOfDay(now);
  return Array.from({ length: count }, (_, i) => {
    const start = new Date(today.getTime() + i * 86_400_000);
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatDay(start);
    return { value: start.toISOString().slice(0, 10) + `#${i}`, label, start };
  });
}

export const TIME_SLOTS = [
  { value: '10:00', label: 'Morning 10am' },
  { value: '12:30', label: 'Lunch 12:30' },
  { value: '14:00', label: 'Afternoon 2pm' },
  { value: '16:00', label: 'Tea 4pm' },
  { value: '19:00', label: 'Dinner 7pm' },
  { value: '21:30', label: 'Supper 9:30pm' },
] as const;
export type TimeSlot = (typeof TIME_SLOTS)[number]['value'];

export function combine(day: Date, slot: TimeSlot): Date {
  const [h, m] = slot.split(':').map(Number) as [number, number];
  return new Date(day.getTime() + (h * 60 + m) * 60_000);
}

/** "Saturday hangout" style default from the chosen day and time. */
export function defaultTitle(start: Date | null): string {
  if (!start) return 'Weekend hangout';
  const d = sg(start);
  const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
    d.getUTCDay()
  ];
  const h = d.getUTCHours();
  const kind = h >= 21 ? 'supper' : h >= 18 ? 'dinner' : h >= 12 && h < 14 ? 'lunch' : 'hangout';
  return `${day} ${kind}`;
}

/** "in 3h", "in 2 days", "ended" */
export function timeLeft(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return 'Voting closed';
  const h = Math.round(ms / 3_600_000);
  if (h < 1) return 'Closes within the hour';
  if (h < 48) return `Closes in ${h}h`;
  return `Closes in ${Math.round(h / 24)} days`;
}
