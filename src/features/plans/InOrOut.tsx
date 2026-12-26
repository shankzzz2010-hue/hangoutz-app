import { RESPONSE_VALUES, type ResponseValue } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { Check, CircleHelp, Heart, PillButton, Text, X } from '@/components';
import type { LucideIcon } from '@/components/icons';
import type { PlanResponse } from '@/lib/backend';
import { space } from '@/theme';

type Props = {
  value: ResponseValue | null;
  responses: readonly PlanResponse[];
  onChange: (v: ResponseValue) => void;
  busy?: ResponseValue | null;
  disabled?: boolean;
};

const ICON: Record<ResponseValue, LucideIcon> = {
  yes: Check,
  interested: Heart,
  maybe: CircleHelp,
  no: X,
};

/** What you tap, the way you would say it at the table. */
const SAY: Record<ResponseValue, string> = {
  yes: 'I’m in',
  interested: 'Tempted',
  maybe: 'Maybe',
  no: 'I’m out',
};
const LIST: Record<ResponseValue, string> = {
  yes: 'In',
  interested: 'Tempted',
  maybe: 'Maybe',
  no: 'Out',
};

const HEADLINE: Record<ResponseValue, string> = {
  yes: 'You’re in',
  interested: 'You’re tempted',
  maybe: 'You said maybe',
  no: 'You’re out this time',
};

/**
 * I'm in, Tempted, Maybe or I'm out (ADR-051, reworded in ADR-070: friends at a table, not a vote). Changing your mind is one tap. Only the
 * people in the plan see who answered what.
 */
export function InOrOut({ value, responses, onChange, busy = null, disabled = false }: Props) {
  const names = (v: ResponseValue) =>
    responses.filter((r) => r.value === v).map((r) => (r.isMe ? 'You' : r.name));
  return (
    <View style={styles.stack}>
      <Text variant="h3" accessibilityRole="header">
        {value ? HEADLINE[value] : 'Are you in?'}
      </Text>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {RESPONSE_VALUES.map((v) => {
          const n = names(v).length;
          const on = value === v;
          return (
            <PillButton
              key={v}
              label={`${SAY[v]}${n ? ` · ${n}` : ''}`}
              variant={on ? (v === 'no' ? 'ink' : 'signal') : 'ghost'}
              iconLeft={ICON[v]}
              loading={busy === v}
              disabled={disabled}
              selected={on}
              accessibilityLabel={`${SAY[v]}${n ? ` · ${n}` : ''}`}
              onPress={() => !on && onChange(v)}
              style={styles.cell}
            />
          );
        })}
      </View>
      {RESPONSE_VALUES.map((v) => {
        const list = names(v);
        return list.length ? (
          <Text key={v} variant="caption" tone="secondary">
            {`${LIST[v]}: ${list.join(', ')}`}
          </Text>
        ) : null;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  cell: { flexGrow: 1, flexBasis: '45%' },
});
