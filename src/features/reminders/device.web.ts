/**
 * Browsers can't schedule a notification for a later date without a push server, so on web
 * reminders are off and the app says they work in the phone app. Same exports as device.ts.
 */
import type { Reminder } from '@/features/activity/buckets';

export const remindersSupported = false;

export type ReminderPermission = 'granted' | 'undetermined' | 'denied';

export async function reminderPermission(): Promise<ReminderPermission> {
  return 'denied';
}
export async function askReminderPermission(): Promise<ReminderPermission> {
  return 'denied';
}
export async function syncReminders(_wanted: readonly Reminder[]): Promise<void> {}
export function onReminderTap(_open: (listingId: string) => void): () => void {
  return () => undefined;
}
