import { StyleSheet, View } from 'react-native';

import { Card, Sparkles, Text } from '@/components';
import { isDemo } from '@/lib/backend';
import { palette, space } from '@/theme';

/**
 * Shown while no Supabase keys are configured. The places and events are a snapshot of the real
 * ones; people, plans and groups are samples. Changes are stored only on this device.
 */
export function DemoBanner({ compact }: { compact?: boolean }) {
  if (!isDemo) return null;
  return (
    <Card variant="ink" padding={space.md} style={styles.card}>
      <View style={styles.row}>
        <Sparkles size={18} color={palette.signalOnDark} />
        <Text variant="caption" tone="secondary" style={styles.text}>
          {compact
            ? 'Demo: real places and events, sample people. Saved on this device only.'
            : 'Demo: the places and events are real; the people, plans and groups are made up for the demo. Nothing leaves this device. Tap Explore the demo, or sign in with any email and the code 123456.'}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flex: 1 },
});
