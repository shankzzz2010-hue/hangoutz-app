import { aiPlanner } from '@kaki/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CloudSun, Skeleton, SurfaceContext, Text } from '@/components';
import { disc, heroSurface, lift } from '@/components/glass';
import { useWeek } from '@/lib/queries';
import { palette, radius, space, useTheme } from '@/theme';

import { FlowPiece, useFlowBox, useNarrow } from './Flow';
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
  const { box, onLayout } = useFlowBox();
  const { dark, colors } = useTheme();
  const small = useNarrow();
  const look = disc(dark);
  const ink = colors.onBackground;
  const tile = dark ? 'rgba(42,39,36,0.86)' : palette.blush;
  const week = useWeek();
  const [open, setOpen] = useState<string | null>(null);
  const days = week.data ?? [];
  const today = days[0];
  const TodayIcon = today ? SKY[today.sky].icon : CloudSun;
  if (!week.isPending && !today) return null;
  const sg = aiPlanner.sgDateOf(new Date(week.dataUpdatedAt || 0));

  return (
    <>
      <SurfaceContext value={dark ? 'dark' : 'light'}>
        <View
          {...lift}
          onLayout={onLayout}
          // Taps land on the button under the words, or on a day.
          pointerEvents="box-none"
          style={[heroSurface(dark), styles.card, small && styles.third]}
        >
          {dark ? <FlowPiece box={box} /> : null}
          {today ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setOpen(today.date)}
              accessibilityRole="button"
              accessibilityLabel="Weather: see the whole forecast"
            />
          ) : null}
          <View
            style={[styles.disc, { backgroundColor: look.backgroundColor }]}
            pointerEvents="none"
          >
            <TodayIcon size={small ? 21 : 24} color={look.icon} />
          </View>
          <Text
            variant={small ? 'h3' : 'h2'}
            accessibilityRole="header"
            style={[styles.still, small && styles.titleSmall]}
          >
            Weather
          </Text>
          {today && small ? (
            <>
              <Text variant="caption" style={[styles.still, styles.grow]}>
                {today.date === sg ? todayLine(today) : today.text}
              </Text>
              <View style={[styles.now, { backgroundColor: tile }]} pointerEvents="none">
                <TodayIcon size={26} color={look.icon} strokeWidth={2} />
                {today.high != null ? <Text variant="h3">{`${today.high}°C`}</Text> : null}
                <Text variant="caption" numberOfLines={1}>
                  {SKY[today.sky].label}
                </Text>
              </View>
            </>
          ) : today ? (
            <>
              <Text style={styles.still}>{today.date === sg ? todayLine(today) : today.text}</Text>
              {today.parts.length ? (
                <View style={styles.parts} pointerEvents="none">
                  {today.parts.map((p) => {
                    const Icon = SKY[p.sky].icon;
                    return (
                      <View
                        key={p.name}
                        accessible
                        accessibilityLabel={`${p.name}: ${p.text}`}
                        style={[styles.part, { backgroundColor: tile }]}
                      >
                        <Icon
                          size={24}
                          color={dark ? palette.white : palette.signalText}
                          strokeWidth={1.75}
                        />
                        <View style={styles.flex}>
                          <Text variant="caption" numberOfLines={1}>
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
                        { borderColor: dark ? palette.lineDark : palette.lineLight },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text variant="caption">{name}</Text>
                      <Icon
                        size={24}
                        color={d.wet ? colors.onBackgroundMuted : ink}
                        strokeWidth={1.75}
                      />
                      <Text variant="caption" style={styles.num}>
                        {d.high != null ? `${d.high}°` : SKY[d.sky].label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text variant="caption" style={styles.still}>
                Tap a day to see it and plan it. From NEA, data.gov.sg.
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
      </SurfaceContext>
      <WeatherSheet days={days} today={sg} date={open} onDate={setOpen} />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1.5,
    minHeight: 292,
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  disc: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  third: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
  },
  titleSmall: { fontSize: 17, lineHeight: 20 },
  grow: { flexGrow: 1 },
  now: { alignItems: 'center', gap: 2, padding: space.xs, borderRadius: radius.sm + 4 },
  flex: { flex: 1, minWidth: 0 },
  parts: { flexDirection: 'row', gap: space.xs },
  part: { flex: 1, minWidth: 0, gap: space.xxs, padding: space.xs, borderRadius: radius.sm },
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
