import type { PlanStop, PlanSuggestion, StopChange } from '@/lib/backend';

import { formatDay, formatTime, sgStartOfDay } from './time';

/** More than half of everyone who answered. */
export function needed(electorate: number): number {
  return Math.floor(electorate / 2) + 1;
}

export function whenLabel(iso: string | null | undefined): string {
  if (!iso) return 'Time to be decided';
  const d = new Date(iso);
  return `${formatDay(d)} · ${formatTime(d)}`;
}

export function shortTime(iso: string | null | undefined): string {
  return iso ? formatTime(new Date(iso)) : 'Any time';
}

export type ChangeLine = {
  field: 'Time' | 'Place' | 'Note';
  from: string | null;
  to: string | null;
};

/** The fields an edit changes, as before/after text ("tracked changes"). */
export function changeLines(change: StopChange, stop: PlanStop | undefined): ChangeLine[] {
  const out: ChangeLine[] = [];
  if ('startsAt' in change) {
    out.push({
      field: 'Time',
      from: stop ? whenLabel(stop.startsAt) : null,
      to: whenLabel(change.startsAt),
    });
  }
  if (change.location) {
    out.push({ field: 'Place', from: stop?.location.name ?? null, to: change.location.name });
  }
  if ('note' in change) {
    out.push({ field: 'Note', from: stop?.note ?? null, to: change.note ?? null });
  }
  return out;
}

/** One sentence for lists, toasts and screen readers. */
export function describeSuggestion(sg: PlanSuggestion, stops: readonly PlanStop[]): string {
  const stop = stops.find((x) => x.id === sg.stopId);
  const name = stop?.location.name ?? 'a stop';
  if (sg.kind === 'remove') return `${sg.authorName} suggests removing ${name}`;
  if (sg.kind === 'add') {
    const p = sg.proposed;
    return `${sg.authorName} suggests adding ${p?.location?.name ?? 'a stop'}${
      p?.startsAt ? ` at ${shortTime(p.startsAt)}` : ''
    }`;
  }
  const lines = changeLines(sg.proposed ?? {}, stop);
  const what = lines
    .map((l) =>
      l.field === 'Time'
        ? `the time to ${shortTime(sg.proposed?.startsAt)}`
        : l.field === 'Place'
          ? `the place to ${l.to}`
          : l.to
            ? `the note to “${l.to}”`
            : 'removing the note',
    )
    .join(' and ');
  return `${sg.authorName} suggests changing ${what} for ${name}`;
}

/** Accepts 19:30, 7:30pm, 7pm, 730pm, 0730. Returns minutes after midnight, or null. */
export function parseTime(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, '').replace('.', ':');
  const m = /^(\d{1,2})(?::?(\d{2}))?(am|pm)?$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ap = m[3];
  if (min > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    if (ap === 'pm' && h !== 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
  } else if (h > 23) return null;
  return h * 60 + min;
}

/** "19:30" style text for a time input, in Singapore time. */
export function timeText(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(Date.parse(iso) + 8 * 3_600_000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** The instant for a Singapore day (any instant on it) and minutes after midnight. */
export function atSgTime(day: Date, minutes: number): Date {
  return new Date(sgStartOfDay(day).getTime() + minutes * 60_000);
}

/** Minutes after midnight for "tonight": seven, or the next half hour at least 30 minutes away. */
export function tonightMinutes(now: number): number {
  const since = (now - sgStartOfDay(new Date(now)).getTime()) / 60_000;
  return Math.max(19 * 60, Math.min(Math.ceil((since + 30) / 30) * 30, 23 * 60 + 45));
}

/** Saturday and Sunday of this weekend: both, or only what is left of it. */
export function weekendDays(now: number): Date[] {
  const today = sgStartOfDay(new Date(now));
  const weekday = new Date(today.getTime() + 8 * 3_600_000).getUTCDay();
  const plus = (days: number) => new Date(today.getTime() + days * 86_400_000);
  if (weekday === 0) return [today];
  return [plus(6 - weekday), plus(7 - weekday)];
}
