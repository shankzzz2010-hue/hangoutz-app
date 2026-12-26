import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { motion, useReducedMotion } from '@/theme';

type Props = {
  children: ReactNode;
  /** Position in a list: each step delays the entrance by 40ms. */
  index?: number;
  style?: StyleProp<ViewStyle>;
};

/** Card entrance: 8px fade-up, staggered 40ms (section 5.5). Instant under reduced motion. */
export function FadeUp({ children, index = 0, style }: Props) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      progress.set(1);
      return;
    }
    progress.set(
      withDelay(
        index * motion.staggerMs,
        withTiming(1, { duration: motion.enterMs, easing: Easing.out(Easing.cubic) }),
      ),
    );
  }, [index, progress, reduced]);

  const animated = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * motion.enterOffset }],
  }));

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
