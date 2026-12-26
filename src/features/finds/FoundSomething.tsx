import { StyleSheet, View } from 'react-native';

import { Card, Compass, Text } from '@/components';
import { palette, space } from '@/theme';

/** The big way in for "you do not have this yet". */
export function FoundSomething({ onPress }: { onPress: () => void }) {
  return (
    <Card
      variant="paper"
      onPress={onPress}
      accessibilityLabel="Found something new? Tell us in a minute. We check it, then everyone can go."
      contentStyle={styles.row}
    >
      <Compass size={28} color={palette.signal} />
      <View style={styles.text}>
        <Text variant="h3">Found something new?</Text>
        <Text tone="secondary">Tell us in a minute. We check it, then everyone can go.</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1, gap: space.xxs },
});
