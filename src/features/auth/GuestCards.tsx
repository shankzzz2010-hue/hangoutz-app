import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ArrowRight, Card, PillButton, PressableScale, Text } from '@/components';
import { surfaceStyle } from '@/components/glass';
import { radius, space, useTheme } from '@/theme';

import { useGuest } from './guestMode';

/** Said once, at the top of Home: what being a guest means. */
export function GuestNote() {
  const { dark, colors } = useTheme();
  return (
    <PressableScale
      onPress={() => router.push('/sign-in')}
      accessibilityRole="button"
      style={[surfaceStyle(dark), styles.note]}
    >
      <View style={styles.flex}>
        <Text variant="bodyStrong">You’re looking round as a guest</Text>
        <Text variant="caption" tone="secondary">
          Plans go when you close this. Make a free account to keep them.
        </Text>
      </View>
      <ArrowRight size={18} color={colors.onBackground} />
    </PressableScale>
  );
}

/** Nothing is personal until they ask for it, and then only for this visit. */
export function TryPersonal() {
  const { interests, customInterests, setTastes } = useGuest();
  const n = interests.length + customInterests.length;
  return (
    <Card variant="paper" contentStyle={styles.card}>
      <Text variant="h3" accessibilityRole="header">
        {n ? 'Made for you, for now' : 'Want it to feel like yours?'}
      </Text>
      <Text tone="secondary">
        {n
          ? `Explore and sidequests go by the ${n} ${n === 1 ? 'thing' : 'things'} you picked, until you close this.`
          : 'Pick a few things you like and Explore and sidequests change to suit you. It lasts for this visit.'}
      </Text>
      <View style={styles.row}>
        <PillButton
          label={n ? 'Change them' : 'Try it'}
          size="sm"
          variant="signal"
          onPress={() => router.push({ pathname: '/onboarding/interests', params: { edit: '1' } })}
        />
        {n ? (
          <PillButton
            label="Turn it off"
            size="sm"
            variant="ghost"
            onPress={() => setTastes({ interests: [], customInterests: [] })}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.card,
  },
  card: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs },
});
