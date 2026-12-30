import { priceBandLabel, type FriendSummary, type PlaceSummary } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { palette, space } from '@/theme';

import { CATEGORY_LABEL } from './categoryIcon';
import { HeartButton } from './HeartButton';
import { PlaceImage } from './PlaceImage';
import { PressableScale } from './primitives/PressableScale';
import { Text } from './primitives/Text';

export type TileBadge = { label: string; tone: 'signal' | 'paper' | 'ink' };

type Props = {
  place: PlaceSummary;
  friends?: readonly FriendSummary[];
  friendsTotal?: number;
  hearted: boolean;
  onToggleHeart: (next: boolean) => void | Promise<unknown>;
  onPress?: () => void;
  /** Corner badge, e.g. "3 FRIENDS" or "NEW". */
  badge?: TileBadge | null;
  /** Extra line under the meta, e.g. "1.2 km away". */
  extra?: string | null;
  width?: number;
};

/**
 * Compact listing tile (Eventbrite / Meetup density): 16:9 photo with a corner badge, then
 * plain text on the canvas: name, area · MRT, price, and who hearted it.
 */
export function PlaceTile({
  place,
  friends = [],
  friendsTotal,
  hearted,
  onToggleHeart,
  onPress,
  badge,
  extra,
  width,
}: Props) {
  const mrt = place.nearestMrtCode
    ? `${place.nearestMrtCode}${place.walkMinutes != null ? ` · ${place.walkMinutes} min walk` : ''}`
    : null;
  const total = friendsTotal ?? friends.length;
  const who =
    total > 0
      ? `${friends
          .slice(0, 2)
          .map((f) => f.displayName)
          .join(', ')}${total > 2 ? ` +${total - 2}` : ''} hearted`
      : null;
  return (
    <View style={[styles.wrap, width ? { width } : null]}>
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        // No label: screen readers and voice control use the words on the tile.
        accessibilityHint="Opens place details"
        style={styles.gap}
      >
        <View style={styles.photoWrap}>
          <PlaceImage place={place} style={styles.photo} />
          {badge ? (
            <View style={[styles.badge, BADGE_BG[badge.tone]]}>
              <Text
                variant="overline"
                tone={badge.tone === 'paper' ? 'ink' : 'white'}
                style={styles.badgeText}
              >
                {badge.label}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.textRow}>
          <Text variant="bodyStrong" numberOfLines={2} style={styles.flex}>
            {place.name}
          </Text>
        </View>
        <Text variant="caption" numberOfLines={1} style={styles.meta}>
          {[place.area, mrt].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {[
            CATEGORY_LABEL[place.category],
            place.priceKnown === false ? null : priceBandLabel(place.priceBand),
            extra,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {who ? (
          <Text variant="caption" tone="accent" numberOfLines={1}>
            {who}
          </Text>
        ) : null}
      </PressableScale>
      <View style={styles.heart}>
        <HeartButton
          hearted={hearted}
          onToggle={onToggleHeart}
          subject={place.name}
          appearance="overlay"
          size={18}
        />
      </View>
    </View>
  );
}

const BADGE_BG = StyleSheet.create({
  signal: { backgroundColor: palette.signal },
  paper: { backgroundColor: palette.paper },
  ink: { backgroundColor: palette.signalDeep },
});

const styles = StyleSheet.create({
  wrap: { position: 'relative', flex: 1 },
  gap: { gap: 3 },
  photoWrap: { borderRadius: 12, overflow: 'hidden', backgroundColor: palette.blushDeep },
  photo: { width: '100%', aspectRatio: 16 / 10 },
  badge: {
    position: 'absolute',
    top: space.xs,
    left: space.xs,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 13, lineHeight: 16 },
  textRow: { flexDirection: 'row', marginTop: space.xxs },
  flex: { flex: 1 },
  meta: { fontFamily: 'Inter_600SemiBold' },
  heart: { position: 'absolute', top: 2, right: 2 },
});
