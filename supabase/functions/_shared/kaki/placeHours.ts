// GENERATED from packages/shared/src/placeHours.ts by scripts/sync-functions-shared.mjs. Do not edit.
import { PUBLIC_HOLIDAYS } from './context.ts';
import {
  DAYS,
  isOpenAt,
  parseHHMM,
  singaporeClock,
  type Day,
  type OpeningHours,
  type TimeRange,
} from './hours.ts';

/**
 * Opening hours we may keep (ADR-106): from OpenStreetMap and from venues' own websites, in
 * `public/open-hours.json`. Google's are never in it: its terms forbid storing them.
 * A week is written Monday first, days split by "|": "0900-2200|...|-" where "-" is closed and ""
 * is not known. A place that is not in the file has hours nobody gave us, and we say so.
 */
export type HoursSource = 'osm' | 'own_site';
export type HoursFile = {
  about: string;
  weeks: string[];
  /** Place id (our own places: their slug), its week, where from, and the month it was last checked or edited ("2026-11"). */
  rows: [id: string, week: number, source: 0 | 1, on: string, holiday?: 'c' | 'u'][];
};
export type KnownHours = { hours: OpeningHours; source: HoursSource; on: string };

const ORDER: readonly Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const colon = (s: string) => `${s.slice(0, 2)}:${s.slice(2)}`;

export function readWeek(week: string): OpeningHours {
  const out: OpeningHours = {};
  week.split('|').forEach((d, i) => {
    if (!d || !ORDER[i]) return;
    out[ORDER[i]] =
      d === '-'
        ? []
        : d.split(',').map((r): TimeRange => [colon(r.slice(0, 4)), colon(r.slice(5, 9))]);
  });
  return out;
}

export function readHoursFile(file: HoursFile): Map<string, KnownHours> {
  const weeks = file.weeks.map(readWeek);
  return new Map(
    file.rows.map(([id, w, s, on, ph]) => [id, { hours: ph ? { ...weeks[w]!, ph: ph === 'c' ? 'closed' : 'usual' } : weeks[w]!, source: s ? 'own_site' : 'osm', on }]), // prettier-ignore
  );
}

/** Open from midnight to midnight, every day we know of, and we know every day. */
export const allDay = (h: OpeningHours | null | undefined): boolean =>
  !!h && DAYS.every((d) => h[d]?.some(([o, c]) => o === '00:00' && c === '24:00'));

/** The periods of one weekday (0 Sunday), for the planner. Null when that day is not known. */
export function periodsOn(h: OpeningHours, dow: number): TimeRange[] | null {
  const d = h[DAYS[dow]!];
  return d ? [...d] : null;
}

/** A day's hours as the planner keeps them. OpenStreetMap's are a good guide, never a proof. */
export function plannerHours(k: KnownHours, dow: number, date?: string) {
  // Noon of the day asked about, in Singapore.
  const on = date ? onDate(k.hours, new Date(`${date}T04:00:00Z`)) : null;
  if (on && !on.sure) return null;
  const day = periodsOn(on?.hours ?? k.hours, dow);
  if (!day) return null;
  const [first, ...more] = day.map(([open, c]) => ({ open, close: c === '24:00' ? '23:59' : c }));
  return {
    ...(first ?? { open: '00:00', close: '00:00' }), // The same twice is how the planner says shut.
    ...(more.length ? { more } : {}),
    prov: {
      source: k.source === 'osm' ? ('osm' as const) : ('catalogue' as const),
      sourceUrl: k.source === 'osm' ? 'https://www.openstreetmap.org/copyright' : null,
      fetchedAt: k.on,
      status: k.source === 'osm' ? ('estimated' as const) : ('verified' as const),
    },
  };
}

/** When somebody wants it open: right now, never shut, or at this minute of the night. */
export type OpenWhen = 'now' | 'allday' | number;

/**
 * The hours as they stand on one day. On a public holiday a place that shuts is shut, one that says
 * it keeps its hours or never shuts is as usual, and of any other we only know the usual.
 */
function onDate(h: OpeningHours, at: Date): { hours: OpeningHours; sure: boolean } {
  const date = new Date(at.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
  if (!PUBLIC_HOLIDAYS[date] || h.ph === 'usual' || allDay(h)) return { hours: h, sure: true };
  return h.ph === 'closed'
    ? { hours: { ...h, [DAYS[singaporeClock(at).day]!]: [] }, sure: true }
    : { hours: h, sure: false };
}
/** Open at this moment, public holidays counted. Null when nobody told us. */
export function openAt(h: OpeningHours | null | undefined, at: Date): boolean | null {
  if (!h) return null;
  const d = onDate(h, at);
  return d.sure ? isOpenAt(d.hours, at) : null;
}

/** True or false when we know, null when nobody told us. */
export function openFor(
  h: OpeningHours | null | undefined,
  when: OpenWhen,
  now: Date,
): boolean | null {
  if (!h) return null;
  if (when === 'allday') return DAYS.some((d) => h[d] === undefined) ? null : allDay(h);
  if (when === 'now') return openAt(h, now);
  const { minutes } = singaporeClock(now);
  return openAt(h, new Date(now.getTime() + ((when - minutes + 1440) % 1440) * 60_000));
}

/** "10pm", "9.30am", "midnight". */
const clock = (s: string) => {
  const m = parseHHMM(s) ?? 0;
  if (m % 1440 === 0) return 'midnight';
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}${m % 60 ? `.${String(m % 60).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
};

/** One short line for a card: "Open until 10pm", "Opens at 11am", "Closed today". Null when unknown. */
export function hoursNow(week: OpeningHours | null | undefined, now: Date): string | null {
  const day = week ? onDate(week, now) : null;
  const said = day && line(day.hours, now);
  return !said || day.sure ? said : `Usually ${said.charAt(0).toLowerCase()}${said.slice(1)}`;
}
function line(h: OpeningHours, now: Date): string | null {
  const open = isOpenAt(h, now);
  if (!h || open === null) return null;
  if (allDay(h)) return 'Open 24 hours';
  const { day, minutes } = singaporeClock(now);
  const at = (s: string) => parseHHMM(s) ?? 0;
  const today = h[DAYS[day]!] ?? [];
  if (open) {
    const mine =
      today.find(([o, c]) => minutes >= at(o) && (at(c) <= at(o) || minutes < at(c))) ??
      h[DAYS[(day + 6) % 7]!]?.find(([o, c]) => at(c) <= at(o) && minutes < at(c));
    // Until midnight, and open again from it: nobody is being sent home.
    const on = mine && at(mine[1]) % 1440 === 0 && h[DAYS[(day + 1) % 7]!]?.find(([o]) => at(o) === 0); // prettier-ignore
    const end = on ? on[1] : mine?.[1];
    return end ? (on && at(end) === 1440 ? 'Open now' : `Open until ${clock(end)}`) : 'Open now';
  }
  const next = today.map(([o]) => o).sort().find((o) => at(o) > minutes); // prettier-ignore
  return next ? `Opens at ${clock(next)}` : today.length ? 'Closed now' : 'Closed today';
}
