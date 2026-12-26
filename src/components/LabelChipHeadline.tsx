import type { ImageSource } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { palette, radius, space } from '@/theme';

import { Card } from './Card';
import { SurfaceContext } from './primitives/Surface';
import { Text } from './primitives/Text';

type Props = {
  /** One word (or short phrase) per white box, e.g. ['Where', 'We', 'Going']. */
  words: readonly string[];
  variant?: 'display' | 'h1';
  /** If given, renders the full photo card with the chips over it. */
  source?: ImageSource | string | number | null;
  /** Photo card height. */
  height?: number;
  rimLight?: 'left' | 'right' | 'top' | false;
  /** Extra content under the chips (subcopy, a button). */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Each word in its own white rounded box, stacked, over a photo (like "Critical / Care / Move"). */
export function LabelChipHeadline({
  words,
  variant = 'display',
  source,
  height = 420,
  rimLight = 'left',
  children,
  style,
}: Props) {
  const chips = (
    <View
      style={styles.stack}
      accessible
      accessibilityRole="header"
      accessibilityLabel={words.join(' ')}
    >
      {words.map((w, i) => (
        <SurfaceContext.Provider key={`${w}-${i}`} value="light">
          <View style={styles.chip}>
            <Text variant={variant} role="none">
              {w}
            </Text>
          </View>
        </SurfaceContext.Provider>
      ))}
    </View>
  );

  if (source === undefined) return <View style={style}>{chips}</View>;

  return (
    <Card variant="photo" source={source} rimLight={rimLight} minHeight={height} style={style}>
      <View style={styles.content}>
        {chips}
        {children}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { alignItems: 'flex-start', gap: 6 },
  chip: {
    backgroundColor: palette.white,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 6,
  },
  content: { gap: space.md },
});
