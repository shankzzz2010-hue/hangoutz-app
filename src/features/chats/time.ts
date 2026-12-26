import { formatDay, formatTime, sgStartOfDay } from '@/features/plans/time';

const DAY = 86_400_000;

/** "9:30 PM" today, "Mon" this week, "12 Dec" before that. Singapore time, like plans. */
export function formatChatTime(iso: string, now: number): string {
  const at = new Date(iso);
  const today = sgStartOfDay(new Date(now)).getTime();
  if (at.getTime() >= today) return formatTime(at);
  const day = formatDay(at); // "Mon 12 Dec"
  if (at.getTime() >= today - 6 * DAY) return day.split(' ')[0]!;
  return day.slice(day.indexOf(' ') + 1);
}
