import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Card, PillButton, Text } from '@/components';
import { useMyPublicPlans } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { space } from '@/theme';

import { stateLine, usedLine } from './SharedInspo';

/** On your own finished or confirmed plan: pass the day on, or the private thank-you for it. */
export function GiveCard({ planId }: { planId: string }) {
  const now = useNow();
  const mine = useMyPublicPlans();
  if (!mine.data) return null;
  const shared = mine.data.find((m) => m.planId === planId);
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {shared ? 'You shared this day' : 'Give someone a good day'}
      </Text>
      <Text tone="secondary">
        {shared
          ? (usedLine(shared.used) ?? stateLine(shared, now))
          : 'Share your plan so someone else can try it. We remove your name, friends, start point and date.'}
      </Text>
      {shared ? null : (
        <PillButton
          label="See what they would see"
          size="sm"
          style={styles.start}
          onPress={() => router.push({ pathname: '/give/[id]', params: { id: planId } })}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.xs }, start: { alignSelf: 'flex-start' } });
