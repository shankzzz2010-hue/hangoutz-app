import { StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import { Card } from './Card';
import { IconBadge } from './IconBadge';
import type { LucideIcon } from './icons';
import { Text } from './primitives/Text';

/** A browse tile: icon, name and how many live listings it has. */
export function CategoryCard({
  icon,
  label,
  count,
  onPress,
  variant = 'paper',
}: {
  icon: LucideIcon;
  label: string;
  /** Live listings in this category; null when unknown. */
  count: number | null;
  onPress?: () => void;
  variant?: 'paper' | 'ink';
}) {
  return (
    <Card
      variant={variant}
      onPress={onPress}
      padding={space.md}
      minHeight={112}
      contentStyle={styles.body}
      accessibilityLabel={`${label}${count === null ? '' : `, ${count} listings`}`}
    >
      <IconBadge icon={icon} />
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {label}
        </Text>
        {count !== null ? (
          <Text variant="caption" tone="secondary">
            {count === 0 ? 'None yet' : `${count} listed`}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'space-between', gap: space.sm },
  text: { gap: 2 },
});
