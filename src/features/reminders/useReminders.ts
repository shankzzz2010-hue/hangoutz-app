import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { allReminders, type Tracked } from '@/features/activity/buckets';
import { useListings, useMyActivity } from '@/lib/queries';

import {
  askReminderPermission,
  onReminderTap,
  reminderPermission,
  remindersSupported,
  syncReminders,
  type ReminderPermission,
} from './device';

/** Whether reminders can be shown on this device; re-checked when the app comes back. */
export function useReminderPermission() {
  const [permission, setPermission] = useState<ReminderPermission | null>(null);
  useEffect(() => {
    let alive = true;
    const check = () =>
      void reminderPermission().then((p) => {
        if (alive) setPermission(p);
      });
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  const enable = useCallback(async () => {
    const p = await askReminderPermission();
    setPermission(p);
    return p;
  }, []);
  return { supported: remindersSupported, permission, enable };
}

/**
 * Keeps the phone's scheduled reminders in step with My Activity, and opens the listing when a
 * reminder is tapped. Mounted once in the tab layout. Never asks for permission itself.
 */
export function useReminderSync() {
  const { permission } = useReminderPermission();
  const listings = useListings();
  const activity = useMyActivity();

  useEffect(
    () => onReminderTap((id) => router.push({ pathname: '/listing/[id]', params: { id } })),
    [],
  );

  useEffect(() => {
    if (!remindersSupported || permission !== 'granted' || !listings.data || !activity.data) return;
    const byId = new Map(listings.data.map((l) => [l.id, l]));
    const tracked: Tracked[] = [];
    for (const a of activity.data.values()) {
      const listing = byId.get(a.listingId);
      if (listing) tracked.push({ listing, activity: a });
    }
    void syncReminders(allReminders(tracked, Date.now())).catch(() => undefined);
  }, [permission, listings.data, activity.data]);
}
