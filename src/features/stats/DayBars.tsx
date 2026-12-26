import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Text } from '@/components';
import { palette, space, useTheme } from '@/theme';

export type DayCount = { day: string; n: number };

const H = 120;
const R = 3;

const label = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/**
 * One number a day for thirty days: thin bars from zero, one colour, and the day under your finger
 * read out in words above. Each measure has its own chart, because their sizes have nothing to do
 * with each other.
 */
export function DayBars({ title, days, unit }: { title: string; days: DayCount[]; unit: string }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(4, ...days.map((d) => d.n));
  const slot = days.length ? width / days.length : 0;
  const bar = Math.max(2, slot - 2);
  const total = days.reduce((n, d) => n + d.n, 0);
  const on = at == null ? null : (days[at] ?? null);
  const find = (x: number) =>
    setAt(slot ? Math.max(0, Math.min(days.length - 1, Math.floor(x / slot))) : null);
  return (
    <View style={styles.box}>
      <Text variant="h3" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="caption" tone="secondary" accessibilityLiveRegion="polite">
        {on
          ? `${label(on.day)}: ${on.n} ${on.n === 1 ? unit : `${unit}s`}`
          : `Last 30 days. Tallest day ${Math.max(0, ...days.map((d) => d.n))}.`}
      </Text>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${title}: ${total} over 30 days. The table below has every day.`}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        onPointerMove={(e) => find(e.nativeEvent.offsetX)}
        onPointerDown={(e) => find(e.nativeEvent.offsetX)}
        onPointerLeave={() => setAt(null)}
        style={styles.plot}
      >
        <Svg width={width} height={H} pointerEvents="none">
          <Rect x={0} y={H - 1} width={width} height={1} fill={colors.line} />
          {days.map((d, i) => {
            const h = d.n ? Math.max(3, (d.n / top) * (H - 6)) : 0;
            const x = i * slot + 1;
            const r = Math.min(R, h, bar / 2);
            return h ? (
              <Path
                key={d.day}
                d={`M${x} ${H - 1}V${H - 1 - h + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${H - 1}z`}
                fill={palette.signal}
                opacity={at == null || at === i ? 1 : 0.35}
              />
            ) : null;
          })}
        </Svg>
      </View>
      <View style={styles.ends}>
        <Text variant="caption" tone="secondary">
          {days[0] ? label(days[0].day) : ''}
        </Text>
        <Text variant="caption" tone="secondary">
          Today
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xxs },
  plot: { height: H, marginTop: space.xs },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
});
