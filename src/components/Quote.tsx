import { StyleSheet, View } from 'react-native';

import { Text, type TextProps } from './primitives/Text';

/** Someone's own words. The opening mark hangs in the margin, so every line starts on one edge. */
export function Quote({ children, ...text }: Omit<TextProps, 'children'> & { children: string }) {
  return (
    <View style={styles.wrap}>
      <Text {...text} style={styles.mark} aria-hidden importantForAccessibility="no">
        “
      </Text>
      <Text {...text}>{`${children}”`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  mark: { position: 'absolute', left: -8, top: 0 },
});
