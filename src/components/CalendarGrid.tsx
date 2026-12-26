import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { palette, radius } from '@/theme';

import { ChevronLeft, ChevronRight } from './icons';
import { PressableScale } from './primitives/PressableScale';
import { isDarkSurface, useSurface } from './primitives/Surface';
import { Text } from './primitives/Text';

const SG = 8 * 3_600_000;
const DAY = 86_400_000;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Midnight Singapore time for year/month/day, as a real instant. */
const sgDate = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d) - SG);
const parts = (t: Date) => {
  const d = new Date(t.getTime() + SG);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
};

type Props = {
  /** Selected day (any instant on it), Singapore time. */
  value: Date | null;
  onChange: (day: Date) => void;
  min: Date;
  max: Date;
};

/** A month grid in Singapore time. Days outside min..max are disabled. */
export function CalendarGrid({ value, onChange, min, max }: Props) {
  const dark = isDarkSurface(useSurface());
  const start = parts(value ?? min);
  const [view, setView] = useState({ y: start.y, m: start.m });
  const first = sgDate(view.y, view.m, 1);
  const lead = (new Date(first.getTime() + SG).getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const minDay = sgDate(parts(min).y, parts(min).m, parts(min).d).getTime();
  const maxDay = sgDate(parts(max).y, parts(max).m, parts(max).d).getTime();
  const sel = value ? parts(value) : null;
  const canPrev = sgDate(view.y, view.m, 0).getTime() >= minDay;
  const canNext = sgDate(view.y, view.m + 1, 1).getTime() <= maxDay;
  const move = (delta: number) => {
    const n = new Date(Date.UTC(view.y, view.m + delta, 1));
    setView({ y: n.getUTCFullYear(), m: n.getUTCMonth() });
  };
  const ink = dark ? palette.white : palette.ink;

  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <PressableScale
          onPress={() => move(-1)}
          disabled={!canPrev}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          style={[styles.nav, !canPrev && styles.off]}
        >
          <ChevronLeft size={18} color={ink} />
        </PressableScale>
        <Text variant="bodyStrong" accessibilityRole="header" accessibilityLiveRegion="polite">
          {`${MONTHS[view.m]} ${view.y}`}
        </Text>
        <PressableScale
          onPress={() => move(1)}
          disabled={!canNext}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          style={[styles.nav, !canNext && styles.off]}
        >
          <ChevronRight size={18} color={ink} />
        </PressableScale>
      </View>
      <View style={styles.grid}>
        {WEEK.map((w, i) => (
          <View key={`w${i}`} style={styles.cell} accessible={false}>
            <Text variant="caption" tone="secondary">
              {w}
            </Text>
          </View>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <View key={`e${i}`} style={styles.cell} />;
          const t = sgDate(view.y, view.m, d);
          const disabled = t.getTime() < minDay || t.getTime() > maxDay;
          const on = !!sel && sel.y === view.y && sel.m === view.m && sel.d === d;
          return (
            <PressableScale
              key={d}
              onPress={() => onChange(t)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled }}
              accessibilityLabel={`${d} ${MONTHS[view.m]}`}
              style={[styles.cell, styles.day, on && { backgroundColor: palette.signal }]}
            >
              <Text
                variant={on ? 'bodyStrong' : 'body'}
                tone={on ? 'white' : disabled ? 'secondary' : undefined}
                style={disabled ? styles.off : undefined}
              >
                {d}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export const calendarLimits = (now: Date) => ({
  min: now,
  max: new Date(now.getTime() + 180 * DAY),
});

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nav: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
  day: { borderRadius: radius.pill },
  off: { opacity: 0.35 },
});
