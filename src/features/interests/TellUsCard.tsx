import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, PillButton, Text } from '@/components';
import { kv } from '@/lib/storage';
import { space } from '@/theme';

const KEY = 'kaki.interests.card.closed';

/** Shown to people who joined before the interest tiles, until they pick some or close it. */
export function TellUsCard() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    void kv.get(KEY).then((v) => setOpen(v !== '1'));
  }, []);
  if (!open) return null;
  return (
    <Card variant="paper" contentStyle={styles.card}>
      <Text variant="h3" accessibilityRole="header">
        Tell us what you like
      </Text>
      <Text tone="secondary">
        Pick a few things you enjoy and Explore will start with places that suit you.
      </Text>
      <View style={styles.row}>
        <PillButton
          label="Pick interests"
          size="sm"
          variant="signal"
          onPress={() => router.push({ pathname: '/onboarding/interests', params: { edit: '1' } })}
        />
        <PillButton
          label="Not now"
          size="sm"
          variant="ghost"
          onPress={() => {
            setOpen(false);
            void kv.set(KEY, '1');
          }}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs },
});
