import { useEffect } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion, useTheme } from '@/theme';

const layer = (backgroundImage: string) =>
  (Platform.OS === 'web'
    ? { backgroundImage }
    : { experimental_backgroundImage: backgroundImage }) as ViewStyle;

const DARK = {
  a: layer('radial-gradient(60% 42% at 0% 0%, rgba(227,20,31,0.26) 0%, rgba(227,20,31,0) 100%)'),
  b: layer('radial-gradient(55% 40% at 100% 100%, rgba(165,13,22,0.24) 0%, rgba(165,13,22,0) 100%), radial-gradient(46% 30% at 100% 6%, rgba(124,58,237,0.13) 0%, rgba(124,58,237,0) 100%)'), // prettier-ignore
};
const LIGHT = {
  a: layer('radial-gradient(60% 38% at 0% 0%, rgba(227,20,31,0.10) 0%, rgba(227,20,31,0) 100%)'),
  b: layer('radial-gradient(50% 32% at 100% 4%, rgba(124,58,237,0.06) 0%, rgba(124,58,237,0) 100%), radial-gradient(55% 34% at 100% 100%, rgba(184,134,43,0.09) 0%, rgba(184,134,43,0) 100%)'), // prettier-ignore
};

/** Red light in the corners of the page, behind everything. On Home it breathes, very slowly. */
export function Ambient({ alive = false }: { alive?: boolean }) {
  const { dark } = useTheme();
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  const moving = alive && !reduced;
  useEffect(() => {
    if (!moving) return;
    t.set(withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true)); // prettier-ignore
    return () => cancelAnimation(t);
  }, [moving, t]);
  const drift = useAnimatedStyle(() => ({ opacity: 1 - t.get() * 0.45 }));
  const look = dark ? DARK : LIGHT;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      <Animated.View style={[StyleSheet.absoluteFill, look.a, drift]} />
      <View style={[StyleSheet.absoluteFill, look.b]} />
    </View>
  );
}
