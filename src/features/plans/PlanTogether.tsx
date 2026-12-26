import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CalendarPlus, PillButton, Users } from '@/components';
import type { GuestListMode } from '@/lib/backend';
import { space } from '@/theme';

/** Start a plan from a mutual heart, with the friends who share it already invited. */
export function startMutualPlan(placeId: string, friendIds: string[], mode: GuestListMode) {
  router.push({
    pathname: '/plan/new',
    params: { placeId, invitees: friendIds.join(','), mode, only: '1' },
  });
}

/**
 * Two ways to act on a mutual heart: propose it yourself (you pick who comes) or put it to
 * decide together (everyone in it has a say on the place and on who else joins).
 */
export function PlanTogether({
  placeId,
  friendIds,
  size = 'sm',
}: {
  placeId: string;
  friendIds: string[];
  size?: 'sm' | 'md';
}) {
  return (
    <View style={styles.row}>
      <PillButton
        label="Propose a plan"
        size={size}
        variant="signal"
        iconLeft={CalendarPlus}
        accessibilityHint="You pick who comes"
        onPress={() => startMutualPlan(placeId, friendIds, 'creator')}
      />
      <PillButton
        label="Decide together"
        size={size}
        variant="ink"
        iconLeft={Users}
        accessibilityHint="Everyone has a say on the place and on who else joins"
        onPress={() => startMutualPlan(placeId, friendIds, 'vote')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
