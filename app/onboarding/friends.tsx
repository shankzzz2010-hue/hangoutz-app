import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ArrowRight, Overline, PillButton, Screen, Text } from '@/components';
import { onboardingFlag } from '@/features/auth/onboardingFlag';
import { FindFriends } from '@/features/friends/FindFriends';
import { space } from '@/theme';

export default function FindFriendsStep() {
  async function finish() {
    await onboardingFlag.clear();
    router.replace('/');
  }
  return (
    <Screen>
      <Overline parts={['Welcome', 'One step']} />
      <Text variant="h1" accessibilityRole="header" style={styles.title}>
        Find your people
      </Text>
      <Text tone="secondary" style={styles.sub}>
        Search by their exact username, or share yours. Friends who aren’t here yet can still vote
        on your plans from a link.
      </Text>
      <View style={styles.stack}>
        <FindFriends />
        <PillButton
          label="Done"
          variant="signal"
          size="lg"
          iconRight={ArrowRight}
          fullWidth
          onPress={finish}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: space.xxs },
  sub: { marginTop: space.xs, marginBottom: space.lg },
  stack: { gap: space.md },
});
