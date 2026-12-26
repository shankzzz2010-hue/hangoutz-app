import { StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';

import { useTheme } from '@/theme';

import { glassStyle } from './glass';
import { Text } from './primitives/Text';

/**
 * The page's big title, small, once the big one has scrolled away. It sits over the page and never
 * takes a tap, and it is hidden from screen readers, which have the real heading already.
 */
export function CollapsingBar({ title, y }: { title: string; y: SharedValue<number> }) {
  const { dark, colors } = useTheme();
  const bar = useAnimatedStyle(() => {
    const t = interpolate(y.get(), [36, 68], [0, 1], Extrapolation.CLAMP);
    return { opacity: t, transform: [{ translateY: (1 - t) * -6 }] };
  });
  return (
    <Animated.View
      style={[styles.bar, glassStyle(dark), { borderBottomColor: colors.line }, bar]}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      aria-hidden
    >
      <View style={styles.in}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  in: { height: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 72 },
});
