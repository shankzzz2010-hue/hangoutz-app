import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, Card, Checkbox, EyeOff, PillButton, Text, useToast } from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useCloseFriends, useFriends, useSetCloseFriend } from '@/lib/queries';
import { space, useTheme } from '@/theme';

/** Your close friends list. Only you can read it: the database refuses everyone else (ADR-067). */
export function CloseFriendsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const friends = useFriends();
  const close = useCloseFriends();
  const set = useSetCloseFriend();
  const list = friends.data?.friends ?? [];
  const on = new Set(close.data ?? []);
  const { colors } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Close friends">
      <View style={styles.stack}>
        <View style={styles.row}>
          <EyeOff size={18} color={colors.onBackground} />
          <Text tone="secondary" style={styles.flex}>
            Only you can see this list. Nobody is told they were added or removed.
          </Text>
        </View>
        {list.length ? (
          list.map((f) => (
            <Checkbox
              key={f.id}
              label={f.displayName}
              checked={on.has(f.id)}
              onChange={(next) =>
                set.mutate(
                  { id: f.id, on: next },
                  { onError: (e: unknown) => toast(errorMessage(e)) },
                )
              }
            />
          ))
        ) : (
          <Text>Add a friend first, then they show up here.</Text>
        )}
        <PillButton label="Done" variant="signal" fullWidth onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

/** The way in from the Friends page. */
export function CloseFriendsCard() {
  const friends = useFriends();
  const close = useCloseFriends();
  const [open, setOpen] = useState(false);
  if (!friends.data?.friends.length || !close.data) return null;
  const n = close.data.length;
  return (
    <Card variant="paper" contentStyle={styles.stack}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text variant="h3" accessibilityRole="header">
            Close friends
          </Text>
          <Text variant="caption" tone="secondary">
            {n
              ? `${n} on your list. Only you can see it.`
              : 'Pick a few people for messages you don’t want to send everyone. Only you see the list.'}
          </Text>
        </View>
        <PillButton
          label={n ? 'Edit' : 'Choose'}
          accessibilityLabel={n ? 'Edit close friends' : 'Choose close friends'}
          size="sm"
          variant="ghost"
          onPress={() => setOpen(true)}
        />
      </View>
      <CloseFriendsSheet visible={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
