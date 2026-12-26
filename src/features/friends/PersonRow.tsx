import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar, Text } from '@/components';
import type { Person } from '@/lib/backend';
import { palette, space } from '@/theme';

/** Avatar, name and @username (or a caption), with trailing actions. */
export function PersonRow({
  person,
  caption,
  dark,
  children,
}: {
  person: Person;
  caption?: string;
  dark?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={styles.person}>
      <Avatar
        name={person.displayName}
        url={person.avatarUrl}
        seed={person.id}
        size={40}
        ringColor={dark ? palette.ink : palette.paper}
      />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {person.displayName}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {caption ?? `@${person.username}`}
        </Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Buttons drop under the name on a small phone, rather than squeeze it to three letters.
  person: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.sm,
    rowGap: space.xs,
    minHeight: 48,
  },
  flex: { flexGrow: 1, flexShrink: 1, flexBasis: 96 },
});
