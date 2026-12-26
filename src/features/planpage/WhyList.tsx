import type { aiPlanner } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import {
  Check,
  Clock,
  Heart,
  MapPin,
  Sparkles,
  Text,
  Trees,
  Users,
  type LucideIcon,
} from '@/components';
import { palette, radius, space, useTheme } from '@/theme';

const ICON: Record<string, LucideIcon> = {
  near: MapPin,
  after: MapPin,
  friends: Users,
  people: Heart,
  known: Sparkles,
  outdoor: Trees,
  late: Clock,
};

/**
 * Why a place is worth a look, in gold beside the red (ADR-079). How far it is always comes first.
 * Every line is something we know; what we don't know is left out.
 */
export function WhyList({ why }: { why: readonly aiPlanner.Why[] }) {
  const theme = useTheme();
  if (!why.length) return null;
  const ink = theme.dark ? palette.goldOnDark : palette.goldText;
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: theme.dark ? palette.goldDeep : palette.goldSoft,
          borderColor: palette.gold,
        },
      ]}
    >
      {why.map((w, i) => {
        const Icon = ICON[w.key] ?? Check;
        return (
          <View key={w.key} style={styles.row}>
            <Icon size={14} color={ink} style={styles.icon} />
            <Text variant="caption" style={[styles.flex, { color: ink }, i === 0 && styles.bold]}>
              {w.text}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderLeftWidth: 3,
    borderRadius: radius.sm,
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
    gap: space.xxs,
    marginVertical: space.xxs,
  },
  row: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  icon: { marginTop: 2 },
  flex: { flex: 1, minWidth: 0 },
  bold: { fontWeight: '700' },
});
