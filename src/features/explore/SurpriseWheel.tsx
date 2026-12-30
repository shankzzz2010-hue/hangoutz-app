import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import { fonts, palette, useReducedMotion, useTheme } from '@/theme';

const R = 150;
/** Dark mode alternates red and near black; light mode red and pink paper, each with its own ink. */
const SLICES = {
  dark: [palette.signalDeep, palette.ink2, palette.signalText, palette.ink3],
  light: [palette.signalDeep, palette.petal, palette.signalText, palette.blush],
};
const at = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(R + r * Math.cos(a)).toFixed(2)} ${(R + r * Math.sin(a)).toFixed(2)}`;
};
/** Two short lines at most: the whole name is under the wheel once it stops. */
export function sliceLines(name: string): string[] {
  const words = name.replace(/\s*[(@|].*$/, '').split(/\s+/);
  const out = [''];
  for (const w of words) {
    const now = `${out.at(-1)} ${w}`.trim();
    if (now.length <= 14 || !out.at(-1)) out[out.length - 1] = now;
    else out.push(w);
  }
  const two = out.slice(0, 2).map((l) => (l.length > 15 ? `${l.slice(0, 14)}…` : l));
  if (out.length > 2 && !two[1]!.endsWith('…')) two[1] = `${two[1]!.slice(0, 13)}…`;
  return two;
}

/**
 * The wheel. It turns a few times and slows to stop with `target` under the pointer; with Reduce
 * Motion it is simply there. The names are drawn for the eye, and the page says the result.
 */
export function SurpriseWheel({
  names,
  spin,
  size,
  onStop,
}: {
  names: readonly string[];
  /** Goes up by one for each spin; `target` is the slice it stops on. */
  spin: { n: number; target: number };
  size: number;
  onStop: () => void;
}) {
  const reduced = useReducedMotion();
  const theme = useTheme();
  const each = 360 / names.length;
  const slices = theme.dark ? SLICES.dark : SLICES.light;
  const turn = useSharedValue(0);
  const [first] = useState(spin.n);
  useEffect(() => {
    if (spin.n === first) return;
    const now = turn.get();
    const stop = (360 - (spin.target * each + each / 2)) % 360;
    const to = (Math.floor(now / 360) + 6) * 360 + stop;
    if (reduced) {
      turn.set(to);
      onStop();
      return;
    }
    turn.set(
      withTiming(to, { duration: 3600, easing: Easing.out(Easing.cubic) }, (done) => {
        if (done) runOnJS(onStop)();
      }),
    );
    // One spin for each press; the rest belongs to that press.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spin.n]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() % 360}deg` }] }));
  return (
    <View
      style={{ width: size, height: size + 14 }}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.wheel, { width: size, height: size }, style]}>
        <Svg width={size} height={size} viewBox={`-6 -6 ${R * 2 + 12} ${R * 2 + 12}`}>
          <Circle cx={R} cy={R} r={R + 3} fill={palette.gold} />
          {names.map((name, i) => {
            const a = i * each;
            const lines = sliceLines(name);
            return (
              <G key={`${name}-${i}`}>
                <Path
                  d={`M${R} ${R} L${at(a, R)} A${R} ${R} 0 0 1 ${at(a + each, R)} Z`}
                  fill={slices[i % slices.length]!}
                  stroke={palette.gold}
                  strokeWidth={1.5}
                />
                {/* Reads outwards from the middle. */}
                <G rotation={a + each / 2 - 90} origin={`${R}, ${R}`}>
                  {lines.map((l, n) => (
                    <SvgText
                      key={n}
                      x={R + R - 12}
                      y={R + 4 + (n - (lines.length - 1) / 2) * 15}
                      fill={!theme.dark && i % 2 ? palette.ink : palette.white}
                      fontSize={12.5}
                      fontFamily={fonts.bodyMedium}
                      textAnchor="end"
                    >
                      {l}
                    </SvgText>
                  ))}
                </G>
              </G>
            );
          })}
          <Circle cx={R} cy={R} r={17} fill={palette.gold} />
          <Circle cx={R} cy={R} r={11} fill={theme.dark ? palette.ink : palette.signal} />
        </Svg>
      </Animated.View>
      <View style={[styles.pointer, { borderTopColor: theme.colors.onBackground }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wheel: { marginTop: 14 },
  pointer: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: 0,
    height: 0,
    borderLeftWidth: 12,
    borderRightWidth: 12,
    borderTopWidth: 24,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});
