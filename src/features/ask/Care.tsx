import { Linking, StyleSheet, View } from 'react-native';

import { Card, PillButton, Text } from '@/components';
import { space } from '@/theme';

/** Somebody who writes this needs a person, not a day out. */
export function Care() {
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" role="alert">
        That sounds really heavy. You don’t have to carry it alone.
      </Text>
      <Text>
        If you might hurt yourself or are in danger now, call 995. To talk to someone at any hour,
        free, call Samaritans of Singapore on 1767, or the national mindline on 1771. Telling
        someone you trust today helps too.
      </Text>
      <View style={styles.wrap}>
        <PillButton
          label="Call 1767"
          variant="signal"
          onPress={() => void Linking.openURL('tel:1767')}
        />
        <PillButton
          label="Call 1771"
          variant="ink"
          onPress={() => void Linking.openURL('tel:1771')}
        />
      </View>
      <Text variant="caption" tone="secondary">
        What you wrote stays on this page. We don’t save it or send it anywhere.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
