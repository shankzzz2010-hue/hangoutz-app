import { PUBLIC_REPORT_REASONS } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { Card, PillButton, Text } from '@/components';
import { usePublicPlanActions, usePublicPlanQueue } from '@/lib/queries';
import { space } from '@/theme';

import { SharedPlanView } from './SharedPlanView';

/** Shared plans to read, one at a time, in the weekly review. Who shared it is never shown. */
export function PlanChecks({
  busy,
  act,
}: {
  busy: boolean;
  act: (what: Promise<unknown>, done: string) => Promise<void>;
}) {
  const queue = usePublicPlanQueue(true);
  const { review } = usePublicPlanActions();
  const x = queue.data?.[0];
  if (!x) return null;
  const why = x.reports.map((r) => PUBLIC_REPORT_REASONS.find((p) => p.value === r)?.label ?? r);
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {`Shared plans to read: ${queue.data!.length}`}
      </Text>
      <Text variant="caption" tone="secondary">
        {[
          x.waiting ? 'Not up yet.' : 'It is up now.',
          why.length ? `Reported: ${why.join(', ')}.` : '',
          'Check that no person, home or date can be told from it, and open any Google Maps stop.',
        ].join(' ')}
      </Text>
      <SharedPlanView plan={x.plan} heading="h2" />
      <View style={styles.row}>
        <PillButton
          label="Good to share"
          disabled={busy}
          onPress={() => void act(review(x.id, true), 'It is up')}
        />
        <PillButton
          label="Take down"
          variant="ghost"
          disabled={busy}
          onPress={() => void act(review(x.id, false), 'Taken down')}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
