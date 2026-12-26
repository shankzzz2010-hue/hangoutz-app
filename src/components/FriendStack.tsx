import type { FriendSummary } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { palette } from '@/theme';

import { Avatar } from './Avatar';
import { useSurface } from './primitives/Surface';
import { Text } from './primitives/Text';

type Props = {
  friends: readonly FriendSummary[];
  /** Total friends who hearted (can exceed `friends.length` if the list is truncated). */
  total?: number;
  /** Trailing phrase. */
  suffix?: string;
  /** Avatars only (the names are said elsewhere); still labelled for screen readers. */
  bare?: boolean;
  size?: number;
};

/** "Aisha, Ben +1 hearted this": names the first two, counts the rest. */
export function friendStackLabel(names: readonly string[], total: number, suffix: string): string {
  const shown = names.slice(0, 2);
  const rest = total - shown.length;
  return `${shown.join(', ')}${rest > 0 ? ` +${rest}` : ''} ${suffix}`;
}

/** Overlapping avatars (max 3) + "+N" + "hearted this". Renders nothing with no friends. */
export function FriendStack({
  friends,
  total,
  suffix = 'hearted this',
  size = 28,
  bare = false,
}: Props) {
  const surface = useSurface();
  const count = total ?? friends.length;
  if (count === 0 || friends.length === 0) return null;

  const ringColor = surface === 'light' ? palette.paper : palette.ink2;
  const firstNames = friends.map((f) => f.displayName.split(' ')[0] ?? f.displayName);
  const label = friendStackLabel(firstNames, count, suffix);
  const extra = count - Math.min(3, friends.length);

  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      <View style={styles.stack}>
        {friends.slice(0, 3).map((f, i) => (
          <View key={f.id} style={{ marginLeft: i === 0 ? 0 : -size * 0.32, zIndex: 3 - i }}>
            <Avatar
              name={f.displayName}
              url={f.avatarUrl}
              seed={f.id}
              size={size}
              ringColor={ringColor}
            />
          </View>
        ))}
        {extra > 0 ? (
          <View
            style={[
              styles.more,
              {
                width: size,
                height: size,
                marginLeft: -size * 0.32,
                borderColor: ringColor,
                backgroundColor: surface === 'light' ? palette.paper2 : palette.ink3,
              },
            ]}
          >
            <Text variant="caption" maxFontSizeMultiplier={1} style={{ fontSize: size * 0.34 }}>
              +{extra}
            </Text>
          </View>
        ) : null}
      </View>
      {bare ? null : (
        <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.label}>
          {label}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stack: { flexDirection: 'row', alignItems: 'center' },
  more: { borderRadius: 999, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  label: { flexShrink: 1 },
});
