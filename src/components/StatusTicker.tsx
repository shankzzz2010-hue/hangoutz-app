import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { motion, palette, radius, space, useReducedMotion } from '@/theme';

import { SurfaceContext, surfaceColors } from './primitives/Surface';
import { Text } from './primitives/Text';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = {
  title: string;
  caption?: string;
  /** 0..1 fill of the ring. */
  progress: number;
  /** Short text in the ring's centre, e.g. "3". */
  centerLabel?: string;
  variant?: 'paper' | 'ink';
};

const SIZE = 48;
const STROKE = 4;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/** Small status card: red progress ring + title + caption ("Plans in progress · +2 votes since 09:00"). */
export function StatusTicker({ title, caption, progress, centerLabel, variant = 'paper' }: Props) {
  const reduced = useReducedMotion();
  const surface = variant === 'ink' ? 'dark' : 'light';
  const clamped = Math.min(1, Math.max(0, progress));
  const p = useSharedValue(reduced ? clamped : 0);

  useEffect(() => {
    p.set(reduced ? clamped : withSpring(clamped, motion.spring));
  }, [clamped, p, reduced]);

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - p.get()) }));

  return (
    <SurfaceContext.Provider value={surface}>
      <View
        accessible
        accessibilityLabel={`${title}. ${caption ?? ''}. ${Math.round(clamped * 100)} percent`}
        style={[styles.card, { backgroundColor: variant === 'ink' ? palette.ink2 : palette.paper }]}
      >
        <View style={styles.ring}>
          <Svg width={SIZE} height={SIZE} style={{ transform: [{ rotate: '-90deg' }] }}>
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              stroke={surfaceColors[surface].line}
              strokeWidth={STROKE}
              fill="none"
            />
            <AnimatedCircle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              stroke={palette.signal}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${C} ${C}`}
              fill="none"
              animatedProps={ringProps}
            />
          </Svg>
          {centerLabel ? (
            <View style={StyleSheet.absoluteFill}>
              <View style={styles.center}>
                <Text variant="bodyStrong">{centerLabel}</Text>
              </View>
            </View>
          ) : null}
        </View>
        <View style={styles.text}>
          <Text variant="h3" numberOfLines={1}>
            {title}
          </Text>
          {caption ? (
            <Text variant="caption" tone="secondary" numberOfLines={2}>
              {caption}
            </Text>
          ) : null}
        </View>
      </View>
    </SurfaceContext.Provider>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.card,
  },
  ring: { width: SIZE, height: SIZE },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
