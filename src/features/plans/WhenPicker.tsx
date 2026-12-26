import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CalendarGrid, calendarLimits, ChipGroup, Text, TextField } from '@/components';
import { space } from '@/theme';

import { formatDay, sgStartOfDay } from './time';
import { atSgTime, parseTime, timeText, tonightMinutes, weekendDays } from './timeline';

const TIMES = [
  { value: '10:00', label: '10am' },
  { value: '12:30', label: '12:30pm' },
  { value: '15:00', label: '3pm' },
  { value: '19:00', label: '7pm' },
  { value: '21:30', label: '9:30pm' },
];

type Props = {
  /** ISO instant, or null for "not decided". */
  value: string | null;
  onChange: (iso: string | null) => void;
  /** "Now", injectable so screens and tests agree. */
  now: number;
  label?: string;
  /** For a message to friends: Tonight, Tomorrow, This weekend, a day, or not sure yet. */
  casual?: boolean;
};

/**
 * When: Today / Tomorrow / Pick a date (a calendar, not a scroll wheel), then a time you can
 * type ("7:30pm") or tap. Always Singapore time.
 */
export function WhenPicker({ value, onChange, now, label = 'When', casual = false }: Props) {
  const today = sgStartOfDay(new Date(now));
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const day = value ? sgStartOfDay(new Date(value)) : null;
  const which = !day
    ? null
    : day.getTime() === today.getTime()
      ? 'today'
      : day.getTime() === tomorrow.getTime()
        ? 'tomorrow'
        : 'pick';
  const [picking, setPicking] = useState(which === 'pick');
  // Null until typed in, so a time set from outside (read from a message) shows here too.
  const [draft, setTyped] = useState<string | null>(null);
  const typed = draft ?? timeText(value);
  const [weekend, setWeekend] = useState(false);
  const weekendOptions = weekendDays(now);
  const minutes = value ? parseTime(timeText(value)) : null;
  const typedMinutes = parseTime(typed);
  const typedError = typed.trim() && typedMinutes === null ? 'Try 7pm or 19:30' : null;

  function set(nextDay: Date | null, mins: number | null) {
    if (!nextDay) return onChange(null);
    onChange(atSgTime(nextDay, mins ?? 19 * 60).toISOString());
  }

  const { min, max } = calendarLimits(new Date(now));

  return (
    <View style={styles.stack}>
      <Text variant="overline" tone="secondary">
        {label}
      </Text>
      <ChipGroup
        multiple={false}
        wrap={casual}
        options={[
          { value: 'today', label: casual ? 'Tonight' : 'Today' },
          { value: 'tomorrow', label: 'Tomorrow' },
          ...(casual ? [{ value: 'weekend', label: 'This weekend' }] : []),
          {
            value: 'pick',
            label: which === 'pick' && day && !weekend ? formatDay(day) : 'Pick a date',
          },
          ...(casual ? [{ value: 'unsure', label: 'Not sure yet' }] : []),
        ]}
        selected={
          picking
            ? ['pick']
            : weekend && day
              ? ['weekend']
              : which
                ? [which]
                : casual
                  ? ['unsure']
                  : []
        }
        onChange={(v) => {
          const k = v[0];
          setWeekend(k === 'weekend');
          setPicking(k === 'pick');
          if (k === 'pick') return;
          if (!k || k === 'unsure') {
            setTyped(null);
            return set(null, null);
          }
          const mins = minutes ?? typedMinutes;
          if (k === 'weekend') return set(weekendOptions[0]!, mins ?? 15 * 60);
          if (k === 'tomorrow') return set(tomorrow, mins);
          if (!casual) return set(today, mins);
          // Tonight never starts in the past: seven, or soon when it is already later.
          const soon = tonightMinutes(now);
          if (mins !== null && atSgTime(today, mins).getTime() > now) return set(today, mins);
          setTyped(null);
          set(today, soon);
        }}
        accessibilityLabel={`${label}: day`}
      />
      {casual && weekend && day && weekendOptions.length > 1 ? (
        <ChipGroup
          multiple={false}
          options={weekendOptions.map((d) => ({ value: String(d.getTime()), label: formatDay(d) }))}
          selected={[String(day.getTime())]}
          onChange={(v) => {
            if (v[0]) set(new Date(Number(v[0])), minutes ?? typedMinutes);
          }}
          accessibilityLabel="Which day this weekend"
        />
      ) : null}
      {picking ? (
        <CalendarGrid
          value={day}
          min={min}
          max={max}
          onChange={(d) => set(d, minutes ?? typedMinutes)}
        />
      ) : null}
      {day ? (
        <View style={styles.stack}>
          <TextField
            label="Time"
            value={typed}
            onChangeText={(t) => {
              setTyped(t);
              const m = parseTime(t);
              if (m !== null) set(day, m);
            }}
            placeholder="e.g. 7:30pm"
            autoCapitalize="none"
            autoCorrect={false}
            error={typedError}
          />
          <ChipGroup
            multiple={false}
            options={TIMES}
            selected={TIMES.filter((t) => parseTime(t.value) === minutes).map((t) => t.value)}
            onChange={(v) => {
              const m = v[0] ? parseTime(v[0]) : null;
              if (m === null) return;
              setTyped(v[0]!);
              set(day, m);
            }}
            accessibilityLabel={`${label}: quick times`}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xs },
});
