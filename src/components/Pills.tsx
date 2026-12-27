import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { palette, radius, useReducedMotion, useTheme } from '@/theme';

import { Sparkles, Star } from './icons';
import { Text } from './primitives/Text';

/**
 * A rating, in gold on near-black so it reads over any photo. Only for a real one: Google's own
 * stars in the planner, or what people here gave a place.
 */
export function RatingPill({
  value,
  from,
  style,
}: {
  value: number;
  /** Whose rating it is, for screen readers. */
  from: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      accessible
      accessibilityLabel={`Rated ${value.toFixed(1)} out of 5 ${from}`}
      style={[styles.pill, styles.dark, style]}
    >
      <Star size={11} color={palette.goldOnDark} fill={palette.goldOnDark} />
      <Text variant="caption" tone="white" style={styles.bold}>
        {value.toFixed(1)}
      </Text>
    </View>
  );
}

/** What the planner made. Nothing else wears it. */
export function AiPill({ label = 'AI', style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.pill, styles.ai, style]}>
      <Sparkles size={11} color={palette.goldOnDark} />
      <Text variant="caption" tone="white" style={styles.bold}>
        {label}
      </Text>
    </View>
  );
}

/** A slow ring round a small red dot: something is waiting or on now. Still with Reduce Motion. */
export function PulseRing({ size }: { size: number }) {
  const reduced = useReducedMotion();
  const { dark } = useTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1));
    return () => cancelAnimation(t);
  }, [reduced, t]);
  const ring = useAnimatedStyle(() => ({
    opacity: (dark ? 0.7 : 0.45) * (1 - t.get()),
    transform: [{ scale: 1 + t.get() * 0.9 }],
  }));
  if (reduced) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: size / 2, backgroundColor: palette.signal },
        ring,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  dark: { backgroundColor: 'rgba(15,13,12,0.80)', borderColor: 'rgba(240,199,102,0.34)' },
  ai: { backgroundColor: palette.violetDeep, borderColor: 'rgba(196,167,255,0.42)' },
  bold: { fontWeight: '700' },
});
