import type { Met } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { Check, CircleHelp, MapPin, Text, X } from '@/components';
import { palette, space, useTheme } from '@/theme';

const ICON = { yes: Check, near: MapPin, no: X, unknown: CircleHelp } as const;
const SAID = { yes: 'Yes', near: 'Close by', no: 'No', unknown: 'Not known' } as const;

/** Each thing in the person's note and what is really known about it here (ADR-078). */
export function MetList({ met, short = false }: { met?: readonly Met[]; short?: boolean }) {
  const theme = useTheme();
  if (!met?.length) return null;
  // On a small card the unknowns are one line: they are the same words on every card.
  const unknown = met.filter((m) => m.state === 'unknown');
  const rows = short ? met.filter((m) => m.state !== 'unknown') : met;
  return (
    <View style={styles.list}>
      {rows.map((m) => {
        const Icon = ICON[m.state];
        const good = m.state === 'yes' || m.state === 'near';
        return (
          <View key={m.key} style={styles.row}>
            <Icon
              size={14}
              color={
                good
                  ? theme.dark
                    ? palette.success
                    : palette.successText
                  : theme.colors.onBackgroundMuted
              }
              style={styles.icon}
            />
            <Text
              variant="caption"
              style={styles.flex}
              accessibilityLabel={`${SAID[m.state]}: ${m.text}`}
            >
              {m.text}
            </Text>
          </View>
        );
      })}
      {short && unknown.length ? (
        <Text variant="caption" tone="secondary">
          {`Not listed: ${unknown.map((m) => m.label.toLowerCase()).join(', ')}`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.xxs },
  row: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start' },
  icon: { marginTop: 2 },
  flex: { flex: 1, minWidth: 0 },
});
