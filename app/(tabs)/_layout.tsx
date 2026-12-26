import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabBarSpace } from '@/components/navScroll';
import { FLOATING_SPACE, FloatingTabs } from '@/features/nav/FloatingTabs';
import { useReminderSync } from '@/features/reminders/useReminders';

/**
 * Five tabs (founder spec 2026-12-17, ADR-051): Home, Explore (places, events and collections),
 * Plans, Friends and Profile, in a floating bar over the page (ADR-077). Route names stay (ideas,
 * community) so older links keep working. `index` redirects to Home. Planning, picking, chatting
 * and posting open above the tabs, so there is nothing to tap away to.
 */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  useReminderSync();
  return (
    <TabBarSpace value={FLOATING_SPACE + insets.bottom}>
      <Tabs tabBar={(props) => <FloatingTabs {...props} />} screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="home" options={{ title: 'Home' }} />
        <Tabs.Screen name="ideas" options={{ title: 'Explore' }} />
        <Tabs.Screen name="plans" options={{ title: 'Plans' }} />
        <Tabs.Screen name="community" options={{ title: 'Friends' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
        <Tabs.Screen name="index" options={{ href: null }} />
      </Tabs>
    </TabBarSpace>
  );
}
