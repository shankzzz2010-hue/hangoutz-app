import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  ChevronRight,
  EmptyState,
  LoadingCards,
  PressableScale,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
} from '@/components';
import { Requests } from '@/features/friends/FriendsPanels';
import { planDashboard } from '@/features/plans/lifecycle';
import { planWhen } from '@/features/plans/time';
import { useFriends, usePlans } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { palette, space } from '@/theme';

/**
 * Notifications (founder request 2026-12-18): what is waiting on you. Friend requests and plan
 * invitations you haven't answered, both real and from the database; nothing else is invented.
 */
export default function Notifications() {
  const friends = useFriends();
  const plans = usePlans();
  const now = useNow();
  const invites = plans.data ? planDashboard(plans.data, now).invitations : [];
  const none = !friends.data?.incoming.length && !friends.data?.outgoing.length && !invites.length;
  return (
    <Screen>
      <ScreenHeader title="Notifications" fallback="/community" />
      <QueryView query={friends} loading={<LoadingCards count={2} height={72} />}>
        {(o) => (
          <View style={styles.stack}>
            <Requests incoming={o.incoming} outgoing={o.outgoing} />
            {invites.length ? (
              <Card variant="paper" contentStyle={styles.stack}>
                <Text variant="h3" accessibilityRole="header">
                  Plan invitations
                </Text>
                {invites.map((p) => (
                  <PressableScale
                    key={p.id}
                    onPress={() => router.push({ pathname: '/plan/[id]', params: { id: p.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.host?.displayName ?? 'Someone'} invited you to ${p.title}. Open plan`}
                    style={styles.row}
                  >
                    <View style={styles.flex}>
                      <Text variant="bodyStrong">
                        {`${p.host?.displayName ?? 'Someone'} invited you to ${p.title}`}
                      </Text>
                      <Text variant="caption" tone="secondary">
                        {p.startsAt ? planWhen(p.startsAt).join(' · ') : 'Time to be decided'}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={palette.mutedInk} />
                  </PressableScale>
                ))}
              </Card>
            ) : null}
            {none ? (
              <EmptyState
                headline="All caught up"
                body="Friend requests and plan invitations show up here."
              />
            ) : null}
          </View>
        )}
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52 },
  flex: { flex: 1 },
});
