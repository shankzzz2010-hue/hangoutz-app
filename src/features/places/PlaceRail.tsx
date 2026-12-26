import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ArrowRight, PlaceTile, Text, type TileBadge } from '@/components';
import type { Place } from '@/lib/backend';
import { layout, space, useTheme } from '@/theme';

import { usePlaceCards } from './usePlaceCards';

/**
 * One titled row of place cards that scrolls sideways, with a "see all" arrow: the unit the
 * grouped views are built from (ADR-050). A row shows a handful, never the whole group.
 */
export function PlaceRail({
  title,
  caption,
  places,
  max = 10,
  onSeeAll,
  badge,
  extra,
  tileWidth = 210,
  right,
}: {
  title: string;
  caption?: string | null;
  places: readonly Place[];
  max?: number;
  onSeeAll?: () => void;
  badge?: (p: Place) => TileBadge | null;
  extra?: (p: Place) => string | null;
  tileWidth?: number;
  /** Replaces the arrow, e.g. a count. */
  right?: ReactNode;
}) {
  const theme = useTheme();
  const { cardProps } = usePlaceCards();
  if (places.length === 0) return null;
  const shown = places.slice(0, max);
  const head = (
    <View style={styles.headText}>
      <Text variant="h3" accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      {caption ? (
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View style={styles.wrap}>
      {onSeeAll ? (
        <Pressable
          onPress={onSeeAll}
          accessibilityRole="button"
          accessibilityLabel={`${title}: see all ${places.length}`}
          style={styles.head}
        >
          {head}
          {right ?? (
            <View style={[styles.arrow, { backgroundColor: theme.colors.raised }]}>
              <ArrowRight size={16} color={theme.colors.onBackground} />
            </View>
          )}
        </Pressable>
      ) : (
        <View style={styles.head}>
          {head}
          {right}
        </View>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
      >
        {shown.map((p) => (
          <View key={p.id} style={{ width: tileWidth }}>
            <PlaceTile {...cardProps(p)} badge={badge?.(p) ?? null} extra={extra?.(p) ?? null} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: layout.minTouch,
  },
  headText: { flex: 1, gap: 2 },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rail: { gap: space.md, paddingRight: space.md },
});
