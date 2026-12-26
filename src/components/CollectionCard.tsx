import type { PlaceCategory } from '@kaki/shared';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { palette, radius, space, useTheme } from '@/theme';

import { PlaceImage } from './PlaceImage';
import { Text } from './primitives/Text';

type Cover = {
  id: string;
  category: PlaceCategory;
  photoUrl?: string | null;
  photoThumbUrl?: string | null;
  photoRepresentative?: boolean;
};

/**
 * A collection of places: a collage cover (one large photo, two small), its name, one line on
 * what is inside, and a count. Used for place groups on Ideas and for people's collections on
 * Saved (ADR-050). The whole card is one button; nothing inside it is pressable.
 */
export function CollectionCard({
  title,
  blurb,
  count,
  covers,
  fallback = 'outdoor',
  footer,
  onPress,
  accessibilityLabel,
}: {
  title: string;
  blurb?: string | null;
  count: number;
  covers: readonly Cover[];
  /** Category icon to show when there is no photo at all. */
  fallback?: PlaceCategory;
  /** Small extra line under the count, e.g. avatars of who it is shared with. */
  footer?: ReactNode;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const [a, b, c] = covers;
  const blank = { category: fallback } as const;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${title}, ${count} place${count === 1 ? '' : 's'}`}
      style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}
    >
      <View style={[styles.collage, { backgroundColor: theme.colors.raised }]}>
        <PlaceImage place={a ?? blank} style={styles.big} showLabel={false} iconSize={32} />
        <View style={styles.side}>
          <PlaceImage
            place={b ?? a ?? blank}
            style={styles.small}
            showLabel={false}
            iconSize={20}
          />
          <PlaceImage
            place={c ?? a ?? blank}
            style={styles.small}
            showLabel={false}
            iconSize={20}
          />
        </View>
      </View>
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        {blurb ? (
          <Text variant="caption" tone="secondary" numberOfLines={2}>
            {blurb}
          </Text>
        ) : null}
        <Text variant="caption" tone="secondary" style={styles.count}>
          {count === 1 ? '1 place' : `${count} places`}
        </Text>
        {footer}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: space.xs },
  pressed: { opacity: 0.85 },
  collage: {
    flexDirection: 'row',
    gap: 3,
    aspectRatio: 4 / 3,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  big: { flex: 2, height: '100%', backgroundColor: palette.paper2 },
  side: { flex: 1, gap: 3 },
  small: { flex: 1, width: '100%', backgroundColor: palette.paper2 },
  text: { gap: 2 },
  count: { fontFamily: 'Inter_600SemiBold' },
});
