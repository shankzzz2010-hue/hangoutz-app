import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabBarSpace } from '@/components/navScroll';

import { FLOATING_SPACE, FloatingTabs } from './FloatingTabs';

type Bar = Parameters<typeof FloatingTabs>[0];
const TO: Record<string, Href> = {
  home: '/home',
  ideas: '/ideas',
  plans: '/plans',
  community: '/community',
  profile: '/profile',
};
const state = (index: number) =>
  ({
    index,
    routes: Object.keys(TO).map((name) => ({ key: name, name })),
  }) as unknown as Bar['state'];
const STATE = { ideas: state(1), plans: state(2) };
const EMITTER = { emit: () => ({ defaultPrevented: false }) } as unknown as Bar['emitter'];

/**
 * The tab bar on the planning pages, which sit above the tabs (ADR-078): making a plan is never a
 * room without a door. Nothing is lost by leaving: an unfinished plan waits under Plans.
 */
export function WithTabs({
  children,
  at = 'plans',
}: {
  children: ReactNode;
  at?: keyof typeof STATE;
}) {
  const insets = useSafeAreaInsets();
  return (
    <TabBarSpace value={FLOATING_SPACE + insets.bottom}>
      <View style={styles.fill}>
        {children}
        <FloatingTabs
          above
          state={STATE[at]}
          emitter={EMITTER}
          navigateToTab={(name) => router.dismissTo(TO[name]!)}
        />
      </View>
    </TabBarSpace>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
