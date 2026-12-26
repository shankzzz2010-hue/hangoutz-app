import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { fonts, glow, palette, radius, useReducedMotion } from '@/theme';

import { Text } from './primitives/Text';

type Props = {
  label?: string;
  /** Red glow behind the badge: use on dark cards only. */
  glowing?: boolean;
};

/** Red pill with a pulsing white dot and "LIVE". Static under reduced motion. */
export function LiveBadge({ label = 'Live', glowing = false }: Props) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      cancelAnimation(pulse);
      pulse.set(0);
      return;
    }
    pulse.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1));
    return () => cancelAnimation(pulse);
  }, [pulse, reduced]);

  const ring = useAnimatedStyle(() => ({
    opacity: 0.7 * (1 - pulse.get()),
    transform: [{ scale: 1 + pulse.get() * 1.6 }],
  }));

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}: updating in real time`}
      style={[styles.badge, glowing && glow]}
    >
      <View style={styles.dotWrap}>
        <Animated.View style={[styles.dot, styles.ring, ring]} />
        <View style={styles.dot} />
      </View>
      <Text variant="overline" tone="white" style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    height: 24,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: palette.signal,
  },
  dotWrap: { width: 6, height: 6, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.white },
  ring: { position: 'absolute' },
  label: { fontFamily: fonts.bodySemi },
});
