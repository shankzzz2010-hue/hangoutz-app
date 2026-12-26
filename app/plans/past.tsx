import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { EmptyState, LoadingCards, QueryView, Screen, ScreenHeader, Text } from '@/components';
import { planDashboard } from '@/features/plans/lifecycle';
import { PlanGrid } from '@/features/plans/PlansSection';
import { usePlans } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { space } from '@/theme';

/** Past plans (founder request 2026-12-18): everything that already happened or was set aside. */
export default function PastPlans() {
  const plans = usePlans();
  const now = useNow();
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Past plans' }} />
      <ScreenHeader title="Past plans" fallback="/plans" />
      <QueryView query={plans} loading={<LoadingCards count={3} />}>
        {(list) => {
          const d = planDashboard(list, now);
          if (!d.past.length && !d.archived.length) {
            return (
              <EmptyState
                headline="No past plans yet"
                body="Plans you were in show up here once they are over."
              />
            );
          }
          return (
            <View style={styles.stack}>
              {d.past.length ? <PlanGrid plans={d.past} now={now} /> : null}
              {d.archived.length ? (
                <View style={styles.stack}>
                  <Text variant="h3" accessibilityRole="header">
                    Archived
                  </Text>
                  <Text variant="caption" tone="secondary">
                    Cancelled plans and ones that didn’t go ahead. Nothing is deleted.
                  </Text>
                  <PlanGrid plans={d.archived} now={now} />
                </View>
              ) : null}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: space.md } });
