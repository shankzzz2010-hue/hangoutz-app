import type { aiPlanner } from '@kaki/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, ChipGroup, PillButton, Text, Trees, Umbrella } from '@/components';
import { palette, radius, space, useTheme } from '@/theme';

import { dayName, SKY } from './sky';

/** One day's forecast in full, and what to do with it: plan it, or see what suits it. */
export function WeatherSheet(props: {
  days: readonly aiPlanner.DayWeather[];
  /** Singapore's date today. */
  today: string;
  /** The day open now, or null when the sheet is shut. */
  date: string | null;
  onDate: (d: string | null) => void;
}) {
  const theme = useTheme();
  const d = props.days.find((x) => x.date === props.date);
  const go = (to: () => void) => () => {
    props.onDate(null);
    to();
  };
  const Icon = d ? SKY[d.sky].icon : null;
  return (
    <BottomSheet visible={!!d} onClose={() => props.onDate(null)} title="Weather">
      {d && Icon ? (
        <View style={styles.body}>
          <ChipGroup
            options={props.days.map((x) => ({
              value: x.date,
              label: dayName(x.date, props.today),
            }))}
            selected={[d.date]}
            multiple={false}
            wrap
            accessibilityLabel="Day"
            onChange={(v) => v[0] && props.onDate(v[0])}
          />
          <View style={styles.big}>
            <Icon size={56} color={theme.colors.onBackground} strokeWidth={1.5} />
            <View style={styles.flex}>
              <Text variant="h1">{d.high != null ? `${d.high}°` : SKY[d.sky].label}</Text>
              <Text tone="secondary">
                {[d.text, d.low != null ? `lowest ${d.low}°` : null].filter(Boolean).join(', ')}
              </Text>
            </View>
          </View>
          {d.parts.map((p) => {
            const Part = SKY[p.sky].icon;
            return (
              <View
                key={p.name}
                style={[
                  styles.part,
                  { backgroundColor: theme.dark ? palette.ink3 : palette.white },
                ]}
              >
                <Part size={24} color={theme.colors.onBackground} strokeWidth={1.75} />
                <Text variant="bodyStrong" style={styles.flex}>
                  {p.name}
                </Text>
                <Text tone="secondary">{p.text}</Text>
              </View>
            );
          })}
          <PillButton
            label={`Plan ${dayName(d.date, props.today).replace('Today', 'today')}`}
            variant="signal"
            onPress={go(() => router.push({ pathname: '/plan/ai', params: { date: d.date } }))}
          />
          <PillButton
            label={d.wet ? 'See indoor places' : 'See outdoor places'}
            iconLeft={d.wet ? Umbrella : Trees}
            variant="ghost"
            onPress={go(() => router.push(d.wet ? '/ideas?go=indoor' : '/ideas?go=outdoor'))}
          />
          <Text variant="caption" tone="secondary">
            Forecast by NEA, from data.gov.sg.
          </Text>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md, paddingBottom: space.md },
  big: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  part: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.sm,
  },
});
