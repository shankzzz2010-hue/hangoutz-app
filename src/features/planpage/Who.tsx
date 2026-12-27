import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, ChipGroup, PillButton, Text, TextField, UserPlus, X } from '@/components';
import { useFriends, useGroups } from '@/lib/queries';
import { space, useTheme } from '@/theme';

import { isTown, useDraft } from './draftStore';

export function Remove({
  label,
  below,
  onPress,
}: {
  label: string;
  below?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.remove, below && styles.below, pressed && styles.pressed]}
    >
      <X size={20} color={theme.colors.onBackgroundMuted} />
    </Pressable>
  );
}

/** Everyone and where they set off from, so the plan is fair to all of them. */
export function Who({
  own = true,
}: {
  /** Their own start as well as their friends'. */ own?: boolean;
}) {
  const groups = useGroups();
  const friends = useFriends();
  const { from, groupId, others } = useDraft();
  const mine = friends.data?.friends ?? [];
  const free = mine.filter((f) => !others.some((o) => o.id === f.id)).slice(0, 12);
  const ask = useDraft((s) => s.ask);
  const set = (i: number, patch: Partial<(typeof others)[number]>) =>
    ask({ others: others.map((o, n) => (n === i ? { ...o, ...patch } : o)) });
  return (
    <View style={styles.gap}>
      <Text variant="overline" tone="secondary">
        Who is coming, and from where
      </Text>
      {groups.data?.length ? (
        <ChipGroup
          options={[
            { value: '', label: 'No group' },
            ...groups.data.map((g) => ({ value: g.id, label: g.name })),
          ]}
          selected={[groupId ?? '']}
          multiple={false}
          wrap
          accessibilityLabel="Which group is coming"
          onChange={(v) => ask({ groupId: v[0] || null })}
        />
      ) : null}
      {own ? (
        <TextField
          label="You’re coming from (optional)"
          value={from}
          onChangeText={(v) => ask({ from: v, fromTouched: true })}
          maxLength={60}
          placeholder="Town, MRT station or postal code"
        />
      ) : null}
      {others.map((o, i) => {
        const friend = o.id ? mine.find((f) => f.id === o.id) : undefined;
        return (
          <View key={o.id ?? i} style={styles.row}>
            {friend ? (
              <View style={styles.friend}>
                <Avatar
                  name={friend.displayName}
                  url={friend.avatarUrl}
                  seed={friend.id}
                  size={36}
                />
                <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
                  {friend.displayName}
                </Text>
              </View>
            ) : (
              <View style={styles.where}>
                <TextField
                  label="Name"
                  accessibilityLabel={`Friend ${i + 1}, name`}
                  value={o.name}
                  onChangeText={(name) => set(i, { name })}
                  maxLength={30}
                />
              </View>
            )}
            <View style={styles.what}>
              <TextField
                label="Coming from (optional)"
                accessibilityLabel={`${o.name.trim() || `Friend ${i + 1}`}, town or MRT station`}
                value={o.area}
                onChangeText={(area) => set(i, { area })}
                maxLength={40}
                placeholder="Town or MRT station"
                {...(o.area.trim() && !isTown(o.area) && o.area.trim().length > 2
                  ? { error: 'A town or station is enough' }
                  : {})}
              />
            </View>
            <Remove
              below
              label={`Remove ${o.name.trim() || `friend ${i + 1}`}`}
              onPress={() => ask({ others: others.filter((_, n) => n !== i) })}
            />
          </View>
        );
      })}
      {free.length && others.length < 8 ? (
        <ChipGroup
          options={free.map((f) => ({ value: f.id, label: `+ ${f.displayName}` }))}
          selected={[]}
          multiple={false}
          accessibilityLabel="Add a friend"
          onChange={(v) => {
            const f = mine.find((x) => x.id === v[0]);
            if (f) ask({ others: [...others, { id: f.id, name: f.displayName, area: '' }] });
          }}
        />
      ) : null}
      {others.length < 8 ? (
        <PillButton
          size="sm"
          variant="ghost"
          iconLeft={UserPlus}
          label="Add someone else"
          onPress={() => ask({ others: [...others, { name: '', area: '' }] })}
          style={styles.start}
        />
      ) : null}
      <Text variant="caption" tone="secondary">
        Friends on Hangoutz need nothing more: we go by the hearts they share with you. Towns are
        used for this plan only, then forgotten, and the AI never sees them.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.xs },
  pressed: { opacity: 0.6 },
  remove: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  // Beside a field with a label, level with the field itself.
  below: { marginTop: 26 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  what: { flex: 5, minWidth: 0 },
  where: { flex: 5, minWidth: 0 },
  friend: {
    flex: 5,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: 24,
  },
  shrink: { flexShrink: 1 },
  start: { alignSelf: 'flex-start' },
});
