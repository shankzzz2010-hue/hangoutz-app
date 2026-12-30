import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ArrowRight, Check, PillButton, SurfaceContext, Sweep, Text } from '@/components';
import { heroSurface } from '@/components/glass';
import { palette, radius, space, useTheme } from '@/theme';

const WITH = [
  'Keep your plans, and open them on any device',
  'Heart places and save them for later',
  'Add friends, chat and decide together',
  'Explore that learns what you like, and remembers',
];

/** Why an account is worth making, where a guest reaches for something that needs one. */
export function JoinCard({ title, body }: { title: string; body: string }) {
  const { dark } = useTheme();
  return (
    <SurfaceContext value={dark ? 'dark' : 'light'}>
      <View style={[heroSurface(dark), styles.card]}>
        {dark ? <Sweep /> : null}
        <Text variant="h2" accessibilityRole="header">
          {title}
        </Text>
        <Text>{body}</Text>
        <View style={styles.list}>
          {WITH.map((w) => (
            <View key={w} style={styles.row}>
              <Check size={18} color={dark ? palette.signalOnDark : palette.signalText} />
              <Text style={styles.flex}>{w}</Text>
            </View>
          ))}
        </View>
        <PillButton
          label="Make a free account"
          variant="signal"
          size="lg"
          iconRight={ArrowRight}
          onPress={() => router.push('/sign-in')}
          style={styles.start}
        />
      </View>
    </SurfaceContext>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, overflow: 'hidden', padding: space.lg, gap: space.sm },
  list: { gap: space.xs, marginVertical: space.xs },
  row: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start' },
  flex: { flex: 1, minWidth: 0 },
  start: { alignSelf: 'flex-start' },
});
