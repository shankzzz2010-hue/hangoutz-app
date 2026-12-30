import { priceBandLabel, type FriendSummary, type PlaceSummary } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { palette, radius, space } from '@/theme';

import { CATEGORY_LABEL } from './categoryIcon';
import { HeartButton } from './HeartButton';
import { PlaceImage } from './PlaceImage';
import { PressableScale } from './primitives/PressableScale';
import { SurfaceContext } from './primitives/Surface';
import { Text } from './primitives/Text';

type Props = {
  place: PlaceSummary;
  friends?: readonly FriendSummary[];
  friendsTotal?: number;
  hearted: boolean;
  onToggleHeart: (next: boolean) => void | Promise<unknown>;
  onPress?: () => void;
  width?: number;
};

/** One-line place card for overlays (the map): thumbnail, name, area · MRT, heart. */
export function PlaceMini({
  place,
  friendsTotal = 0,
  hearted,
  onToggleHeart,
  onPress,
  width,
}: Props) {
  const mrt = place.nearestMrtCode
    ? `${place.nearestMrtCode}${place.walkMinutes != null ? ` ${place.walkMinutes} min` : ''}`
    : null;
  return (
    <SurfaceContext.Provider value="light">
      <View style={[styles.card, width ? { width } : null]}>
        <PressableScale
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${place.name}, ${place.area}`}
          style={styles.row}
        >
          <PlaceImage place={place} style={styles.thumb} iconSize={22} showLabel={false} />
          <View style={styles.text}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {place.name}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {[
                place.area,
                mrt,
                place.priceKnown === false ? null : priceBandLabel(place.priceBand),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Text variant="caption" tone={friendsTotal ? 'accent' : 'secondary'} numberOfLines={1}>
              {friendsTotal
                ? `${friendsTotal} friend${friendsTotal === 1 ? '' : 's'} hearted`
                : CATEGORY_LABEL[place.category]}
            </Text>
          </View>
        </PressableScale>
        <HeartButton hearted={hearted} onToggle={onToggleHeart} subject={place.name} size={20} />
      </View>
    </SurfaceContext.Provider>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.paper,
    borderRadius: radius.card - 4,
    padding: space.xs,
    paddingRight: space.xxs,
    shadowColor: palette.ink,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  thumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: palette.blushDeep },
  text: { flex: 1, gap: 2 },
});
