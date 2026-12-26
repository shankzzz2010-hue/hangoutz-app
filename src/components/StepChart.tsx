import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { palette, radius, space } from '@/theme';

import { SurfaceContext } from './primitives/Surface';
import { Text } from './primitives/Text';

type Point = { x: number; y: number };

type Props = {
  /** x in 0..1 across the window, y = cumulative count (see stepSeries). */
  points: readonly Point[];
  /** Where "now" is in the window, 0..1. */
  nowX: number;
  label: string;
  readout: string;
  startLabel: string;
  endLabel: string;
  accessory?: ReactNode;
  height?: number;
};

const GLOW = [
  { width: 10, opacity: 0.12 },
  { width: 5, opacity: 0.28 },
  { width: 2.25, opacity: 1 },
] as const;
const PAD_X = space.lg;
const PLOT_H = 110;

/**
 * Answers over the voting window, drawn honestly: starts at 0, rises in straight steps as people
 * say yes, stops at "now". The empty space to the right is the time still left.
 */
export function StepChart({
  points,
  nowX,
  label,
  readout,
  startLabel,
  endLabel,
  accessory,
  height = 230,
}: Props) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const maxY = Math.max(4, ...points.map((p) => p.y));
  const plotW = Math.max(0, width - PAD_X * 2);
  const X = (x: number) => PAD_X + x * plotW;
  const Y = (y: number) => PLOT_H - (y / maxY) * (PLOT_H - 8) + 4;
  const d = points
    .map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`)
    .join(' ');
  const last = points.at(-1) ?? { x: 0, y: 0 };

  return (
    <SurfaceContext.Provider value="dark">
      <View
        onLayout={onLayout}
        style={[styles.card, { height }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${label}. ${readout}. From ${startLabel} to ${endLabel}.`}
      >
        <View style={styles.topRow}>
          <View style={styles.readout}>
            <Text variant="overline" tone="secondary">
              {label}
            </Text>
            <Text variant="data">{readout}</Text>
          </View>
          {accessory}
        </View>
        {width > 0 ? (
          <Svg width={width} height={PLOT_H + 8} style={styles.plot}>
            {[0, 0.5, 1].map((g) => (
              <Line
                key={g}
                x1={PAD_X}
                x2={width - PAD_X}
                y1={Y(maxY * g)}
                y2={Y(maxY * g)}
                stroke={palette.white}
                strokeOpacity={g === 0 ? 0.25 : 0.08}
                strokeWidth={1}
              />
            ))}
            <Line
              x1={X(nowX)}
              x2={X(nowX)}
              y1={4}
              y2={PLOT_H + 4}
              stroke={palette.white}
              strokeOpacity={0.3}
              strokeDasharray="2 4"
            />
            {GLOW.map((g) => (
              <Path
                key={g.width}
                d={d}
                stroke={palette.signal}
                strokeWidth={g.width}
                strokeOpacity={g.opacity}
                strokeLinejoin="miter"
                strokeLinecap="square"
                fill="none"
              />
            ))}
            <Path
              d={`M${X(last.x) - 5} ${Y(last.y)} a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0`}
              fill={palette.white}
            />
          </Svg>
        ) : null}
        <View style={styles.axis}>
          <Text variant="caption" tone="secondary">
            {startLabel}
          </Text>
          <Text variant="caption" tone="secondary">
            {endLabel}
          </Text>
        </View>
      </View>
    </SurfaceContext.Provider>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: palette.ink,
    paddingVertical: space.lg,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: PAD_X,
  },
  readout: { gap: 4, flexShrink: 1 },
  plot: { marginTop: space.sm },
  axis: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: PAD_X },
});
