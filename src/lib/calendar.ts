import { createEventInCalendarAsync, requestCalendarPermissionsAsync } from 'expo-calendar/legacy';
import { Platform } from 'react-native';

export type CalendarEvent = { title: string; start: Date; location: string; notes?: string };

/** iOS 17+ shows the system "new event" sheet with no calendar permission at all. */
const needsPermission = Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) < 17;

/**
 * Opens the phone's own "new event" sheet, prefilled. The OS handles saving, so we never
 * read the calendar (PDPA: collect only what we need). Android uses a system intent (no
 * permission; READ/WRITE_CALENDAR are blocked in app.json). Only iOS 16 asks, because the
 * OS requires it there before showing the sheet.
 */
/** What to tell the user after addToCalendar resolved 'saved'. */
export const CALENDAR_SAVED_MESSAGE = 'Added to your calendar';

export async function addToCalendar(e: CalendarEvent): Promise<'saved' | 'dismissed'> {
  if (needsPermission) {
    const { granted } = await requestCalendarPermissionsAsync();
    if (!granted) return 'dismissed';
  }
  const r = await createEventInCalendarAsync({
    title: e.title,
    startDate: e.start,
    endDate: new Date(e.start.getTime() + 2 * 3_600_000),
    location: e.location,
    notes: e.notes,
    timeZone: 'Asia/Singapore',
  });
  return r.action === 'saved' ? 'saved' : 'dismissed';
}
