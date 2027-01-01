import { aiPlanner } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  CalendarDays,
  CalendarGrid,
  calendarLimits,
  ChipGroup,
  Clock,
  Text,
  TextField,
} from '@/components';
import { parseTime } from '@/features/plans/timeline';
import { useWeek } from '@/lib/queries';
import { space } from '@/theme';

import { useDraft } from './draftStore';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** Which day, and from when to when. `finish` is left out where the day ends when it ends. */
export function When({
  date,
  today,
  finish = true,
  starts,
}: {
  date: string;
  today: string;
  finish?: boolean;
  /** What happens when no start is typed, said in the box. */
  starts?: string;
}) {
  const { startTime, endTime } = useDraft();
  const ask = useDraft((s) => s.ask);
  const week = useWeek();
  const [choosing, setChoosing] = useState(false);
  const [setting, setTimed] = useState(false);
  const timed = setting || !!startTime || !!endTime;
  const tomorrow = aiPlanner.addDays(today, 1);
  const other = date !== today && date !== tomorrow;
  const label = `${DAY[aiPlanner.weekday(date)]} ${Number(date.slice(8))} ${MONTH[Number(date.slice(5, 7)) - 1]}`;
  const sky = week.data?.find((d) => d.date === date);
  const noon = (d: string) => new Date(`${d}T12:00:00+08:00`);
  const limits = calendarLimits(noon(today));
  return (
    <>
      <View style={styles.tight}>
        <Text variant="overline" tone="secondary">
          Which day
        </Text>
        <ChipGroup
          options={[
            { value: 'today', label: 'Today' },
            { value: 'tomorrow', label: 'Tomorrow' },
            { value: 'other', label: other ? label : 'Choose a day', icon: CalendarDays },
          ]}
          selected={[choosing || other ? 'other' : date === tomorrow ? 'tomorrow' : 'today']}
          multiple={false}
          wrap
          accessibilityLabel="Which day"
          onChange={(v) => {
            if (v[0] === 'today' || v[0] === 'tomorrow') {
              setChoosing(false);
              ask({ date: v[0] === 'today' ? today : tomorrow });
              // Tapping the chosen one again clears it: only "Choose a day" does anything then.
            } else if (v[0] === 'other' || choosing || other) setChoosing((c) => !c);
          }}
        />
        {choosing ? (
          <View style={styles.calendar}>
            <CalendarGrid
              value={noon(date)}
              min={limits.min}
              max={limits.max}
              onChange={(d) => {
                ask({ date: aiPlanner.sgDateOf(d) });
                setChoosing(false);
              }}
            />
          </View>
        ) : null}
        {sky ? (
          <Text variant="caption" tone="secondary">
            {`Weather: ${sky.text.toLowerCase()}${sky.high != null ? `, up to ${sky.high}°` : ''}`}
          </Text>
        ) : null}
      </View>
      <View style={styles.tight}>
        <Text variant="overline" tone="secondary">
          What time
        </Text>
        <ChipGroup
          options={[
            { value: 'flexible', label: 'Flexible' },
            { value: 'set', label: finish ? 'Set the times' : 'Set a time', icon: Clock },
          ]}
          selected={[timed ? 'set' : 'flexible']}
          multiple={false}
          wrap
          accessibilityLabel="What time"
          onChange={(v) => {
            if (!v[0]) return;
            setTimed(v[0] === 'set');
            if (v[0] === 'flexible') ask({ startTime: null, endTime: null });
          }}
        />
        {timed ? null : (
          <Text variant="caption" tone="secondary">
            {finish
              ? 'Any time works for you, so the plan picks hours that suit what you’re doing.'
              : `Any time works for you. Your day is drawn up from ${starts ?? '10am'}, and you can move it.`}
          </Text>
        )}
      </View>
      {timed ? (
        <View style={styles.pair}>
          <TimeBox
            label={finish ? 'Start (optional)' : 'Set off at'}
            value={startTime}
            onChange={(v) => ask({ startTime: v })}
            placeholder={starts}
          />
          {finish ? (
            <TimeBox
              label="Finish by (optional)"
              value={endTime}
              onChange={(v) => ask({ endTime: v })}
              hint={endTime && startTime && endTime <= startTime ? 'next morning' : null}
            />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

const said = (t: string) => {
  const h = Number(t.slice(0, 2));
  return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'am' : 'pm'}`;
};
const toHHMM = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Any time at all, typed how people write it: 7pm, 7.30pm, 19:30. What we read is shown below. */
function TimeBox(props: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  hint?: string | null;
  placeholder?: string;
}) {
  const [typed, setTyped] = useState(props.value ? said(props.value) : '');
  const bad = typed.trim().length > 3 && parseTime(typed) === null;
  return (
    <View style={styles.half}>
      <TextField
        label={props.label}
        value={typed}
        onChangeText={(t) => {
          setTyped(t);
          const m = t.trim() ? parseTime(t) : null;
          props.onChange(m === null ? null : toHHMM(m));
        }}
        placeholder={props.placeholder ?? 'Any, or 7.30pm'}
        maxLength={10}
        autoCapitalize="none"
        autoCorrect={false}
        error={bad ? 'Try 7pm, 7.30pm or 19:30' : null}
        {...(props.value && (props.hint || said(props.value) !== typed.trim())
          ? { hint: [said(props.value), props.hint].filter(Boolean).join(', ') }
          : {})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tight: { gap: space.xs },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  half: { flex: 1, minWidth: 140 },
  calendar: { maxWidth: 380 },
});
