import { ScrollView, StyleSheet, View } from 'react-native';

import { FadeUp, PlaceCard, Text } from '@/components';
import type { Place } from '@/lib/backend';
import { layout, space } from '@/theme';

import { usePlaceCards } from './usePlaceCards';

const CARD_WIDTH = 248;

/** A titled horizontal row of place cards. Renders nothing when empty. */
export function PlaceCarousel({
  title,
  caption,
  places,
}: {
  title: string;
  caption?: string;
  places: readonly Place[];
}) {
  const { cardProps } = usePlaceCards();
  if (places.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text variant="h3" accessibilityRole="header">
          {title}
        </Text>
        {caption ? (
          <Text variant="caption" tone="secondary">
            {caption}
          </Text>
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.row}
      >
        {places.map((p, i) => (
          <FadeUp key={p.id} index={i}>
            <PlaceCard {...cardProps(p)} width={CARD_WIDTH} maxTags={2} />
          </FadeUp>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm, marginBottom: space.lg },
  head: { gap: 2 },
  bleed: { marginHorizontal: -layout.screenPadding },
  row: { gap: layout.bentoGap, paddingHorizontal: layout.screenPadding },
});
