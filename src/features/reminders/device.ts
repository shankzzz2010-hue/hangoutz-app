/**
 * Local reminders on the phone (spec v2 section 9.4). Scheduled on the device with
 * expo-notifications: no push server, no push token, nothing leaves the phone. Web has its own
 * file (device.web.ts) because browsers can't schedule notifications for later.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { Reminder } from '@/features/activity/buckets';

export const remindersSupported = true;

export type ReminderPermission = 'granted' | 'undetermined' | 'denied';

/** iOS keeps at most 64 pending local notifications per app; leave room for anything else. */
const MAX_SCHEDULED = 48;
const KIND = 'listing-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function reminderPermission(): Promise<ReminderPermission> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** Only ever called from a button the person pressed to turn reminders on. */
export async function askReminderPermission(): Promise<ReminderPermission> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Deadline and event reminders',
      importance: AndroidImportance.DEFAULT,
    });
  }
  const p = await Notifications.requestPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/**
 * Makes the phone's scheduled reminders match `wanted`: keeps ones that are unchanged, cancels
 * ones that no longer apply, schedules new ones. Safe to call as often as the tracker changes.
 */
export async function syncReminders(wanted: readonly Reminder[]): Promise<void> {
  const want = new Map(wanted.slice(0, MAX_SCHEDULED).map((r) => [r.key, r]));
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    const data = n.content.data as { kind?: string; at?: number } | null;
    if (data?.kind !== KIND) continue;
    const r = want.get(n.identifier);
    if (r && data.at === r.at && n.content.title === r.title) want.delete(n.identifier);
    else await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  for (const r of want.values()) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.key,
      content: {
        title: r.title,
        body: r.body,
        data: { kind: KIND, listingId: r.listingId, at: r.at },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.at,
        ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
      },
    });
  }
}

/** Calls back with the listing id when someone taps one of our reminders. */
export function onReminderTap(open: (listingId: string) => void): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((res) => {
    const data = res.notification.request.content.data as { kind?: string; listingId?: unknown };
    if (data?.kind === KIND && typeof data.listingId === 'string') open(data.listingId);
  });
  return () => sub.remove();
}
