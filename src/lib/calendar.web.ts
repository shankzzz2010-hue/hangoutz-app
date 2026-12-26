import type { CalendarEvent } from './calendar';

const stamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** Web: open a prefilled Google Calendar event in a new tab (no account linking needed). */
/** On web the event only opens in Google Calendar; the user saves it there. */
export const CALENDAR_SAVED_MESSAGE = 'Opened in Google Calendar. Save it there to add it.';

export async function addToCalendar(e: CalendarEvent): Promise<'saved' | 'dismissed'> {
  const end = new Date(e.start.getTime() + 2 * 3_600_000);
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${stamp(e.start)}/${stamp(end)}`,
    location: e.location,
    details: e.notes ?? '',
    ctz: 'Asia/Singapore',
  });
  window.open(`https://calendar.google.com/calendar/render?${q.toString()}`, '_blank', 'noopener');
  return 'saved';
}

export type { CalendarEvent };
