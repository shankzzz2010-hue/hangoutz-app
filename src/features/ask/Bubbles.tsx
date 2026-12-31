import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { surfaceStyle } from '@/components/glass';
import { palette, radius, space, useTheme } from '@/theme';

/** What they said, on the right. */
export function Said({ children }: { children: string }) {
  return (
    <View style={[styles.bubble, styles.said]}>
      <Text tone="white" style={styles.bold}>
        {children}
      </Text>
    </View>
  );
}
/** What we say back, on the left. Read out when it changes. */
export function Reply({ children }: { children: ReactNode }) {
  const { dark } = useTheme();
  return (
    <View
      style={[styles.bubble, styles.reply, surfaceStyle(dark)]}
      accessibilityLiveRegion="polite"
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '92%', borderRadius: radius.card, padding: space.sm, paddingHorizontal: space.md, gap: space.xs }, // prettier-ignore
  said: { alignSelf: 'flex-end', backgroundColor: palette.signalDeep, borderBottomRightRadius: 6 },
  reply: { alignSelf: 'flex-start', borderBottomLeftRadius: 6 },
  bold: { fontWeight: '600' },
});
