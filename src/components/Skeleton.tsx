import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { palette, radius as radii, useReducedMotion, useTheme } from '@/theme';

type Props = {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  /** `dark` for placeholders on ink cards. By itself it follows the page. */
  tone?: 'paper' | 'dark';
  style?: StyleProp<ViewStyle>;
};

/** Loading placeholder with a soft paper shimmer sweeping left to right. */
export function Skeleton({
  width = '100%',
  height = 16,
  radius = radii.sm,
  tone: asked,
  style,
}: Props) {
  const reduced = useReducedMotion();
  const theme = useTheme();
  const tone = asked ?? (theme.dark ? 'dark' : 'paper');
  const [w, setW] = useState(0);
  const x = useSharedValue(0);

  useEffect(() => {
    if (reduced || w === 0) {
      cancelAnimation(x);
      return;
    }
    x.set(0);
    x.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1));
    return () => cancelAnimation(x);
  }, [reduced, w, x]);

  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: -w + x.get() * w * 2 }] }));
  const base = tone === 'paper' ? palette.paper2 : palette.ink3;
  const shine = tone === 'paper' ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.06)';

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[
        { width, height, borderRadius: radius, backgroundColor: base, overflow: 'hidden' },
        style,
      ]}
    >
      {!reduced ? (
        <Animated.View style={[StyleSheet.absoluteFill, sweep]}>
          <LinearGradient
            colors={['transparent', shine, 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
