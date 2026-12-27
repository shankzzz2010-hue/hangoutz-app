import { aiPlanner } from '@kaki/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Skeleton, SurfaceContext, Sweep, Text } from '@/components';
import { lift, surfaceStyle } from '@/components/glass';
import { useWeek } from '@/lib/queries';
import { palette, radius, space, useTheme } from '@/theme';

import { dayName, SKY } from './sky';
import { WeatherSheet } from './WeatherSheet';

/** One plain line about today: what to do with it, only from what the forecast says. */
export function todayLine(d: aiPlanner.DayWeather): string {
  const wet = d.parts.filter((p) => p.sky === 'storm' || p.sky === 'rain').map((p) => p.name);
  const dry = d.parts.filter((p) => p.sky !== 'storm' && p.sky !== 'rain').map((p) => p.name);
  const when = (names: string[]) => names.map((n) => (n === 'Night' ? 'tonight' : `this ${n.toLowerCase()}`)).join(' and '); // prettier-ignore
  if (!d.parts.length) return d.text;
  if (!wet.length) return 'Looks dry. Good for being outside.';
  if (!dry.length) return 'Wet all day. Pick something indoors.';
  return `Wet ${when(wet)}, drier ${when(dry)}.`;
}

/**
 * The weather beside "Describe your day" (ADR-077): today by its parts, then the next days. Tap
 * it anywhere for the whole forecast, or a day for that day. From data.gov.sg (NEA), and it says so.
 */
export function WeatherCard() {
  const theme = useTheme();
  const week = useWeek();
  const [open, setOpen] = useState<string | null>(null);
  const days = week.data ?? [];
  const today = days[0];
  if (!week.isPending && !today) return null;
  const sg = aiPlanner.sgDateOf(new Date(week.dataUpdatedAt || 0));

  return (
    <SurfaceContext value={theme.dark ? 'dark' : 'light'}>
      <View
        {...lift}
        // Taps land on the button under the words, or on a day.
        pointerEvents="box-none"
        style={[surfaceStyle(theme.dark), styles.card]}
      >
        {theme.dark ? <Sweep corner /> : null}
        {today ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(today.date)}
            accessibilityRole="button"
            accessibilityLabel="Weather: see the whole forecast"
          />
        ) : null}
        <View style={styles.head} pointerEvents="none">
          <Text variant="h3" accessibilityRole="header" style={styles.flex}>
            Weather
          </Text>
          <Text variant="caption" tone="secondary">
            NEA, data.gov.sg
          </Text>
        </View>
        {today ? (
          <>
            <Text tone="secondary" style={styles.still}>
              {today.date === sg ? todayLine(today) : today.text}
            </Text>
            {today.parts.length ? (
              <View style={styles.parts} pointerEvents="none">
                {today.parts.map((p) => {
                  const Icon = SKY[p.sky].icon;
                  return (
                    <View
                      key={p.name}
                      accessible
                      accessibilityLabel={`${p.name}: ${p.text}`}
                      style={[
                        styles.part,
                        { backgroundColor: theme.dark ? palette.ink3 : palette.paper },
                      ]}
                    >
                      <Icon size={24} color={theme.colors.onBackground} strokeWidth={1.75} />
                      <View style={styles.flex}>
                        <Text variant="caption" tone="secondary" numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text variant="caption" numberOfLines={1}>
                          {SKY[p.sky].label}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
            <View style={styles.days} pointerEvents="box-none">
              {days.map((d) => {
                const Icon = SKY[d.sky].icon;
                const name = dayName(d.date, sg);
                return (
                  <Pressable
                    key={d.date}
                    onPress={() => setOpen(d.date)}
                    accessibilityRole="button"
                    accessibilityLabel={`${name}: ${d.text}${d.high != null ? `, up to ${d.high} degrees` : ''}`}
                    style={({ pressed }) => [
                      styles.day,
                      { borderColor: theme.colors.line },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text variant="caption">{name}</Text>
                    <Icon
                      size={24}
                      color={d.wet ? theme.colors.onBackgroundMuted : theme.colors.onBackground}
                      strokeWidth={1.75}
                    />
                    <Text variant="caption" style={styles.num}>
                      {d.high != null ? `${d.high}°` : SKY[d.sky].label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text variant="caption" tone="secondary" style={styles.still}>
              Tap a day to see it and plan it.
            </Text>
          </>
        ) : (
          <View style={styles.wait}>
            <Skeleton height={24} />
            <Skeleton height={56} />
            <Skeleton height={88} />
          </View>
        )}
      </View>
      <WeatherSheet days={days} today={sg} date={open} onDate={setOpen} />
    </SurfaceContext>
  );
}

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    flexBasis: 300,
    minHeight: 292,
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.card,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  parts: { flexDirection: 'row', gap: space.xs },
  part: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    padding: space.xs,
    borderRadius: radius.sm,
  },
  days: { flexDirection: 'row', gap: space.xs, marginTop: 'auto' },
  day: {
    flex: 1,
    minWidth: 0,
    minHeight: 88,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: space.xs,
    borderWidth: 1,
    borderRadius: radius.sm,
  },
  still: { pointerEvents: 'none' },
  num: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  wait: { gap: space.sm },
});
