import { TAG_LABELS, priceBandLabel, type FriendSummary, type PlaceSummary } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { palette, radius, space } from '@/theme';

import { Card } from './Card';
import { CATEGORY_LABEL } from './categoryIcon';
import { FriendStack } from './FriendStack';
import { HeartButton } from './HeartButton';
import { PlaceImage } from './PlaceImage';
import { useSurface } from './primitives/Surface';
import { Text } from './primitives/Text';

type Props = {
  place: PlaceSummary;
  friends?: readonly FriendSummary[];
  friendsTotal?: number;
  hearted: boolean;
  onToggleHeart: (next: boolean) => void | Promise<unknown>;
  onPress?: () => void;
  /** Fixed width for horizontal carousels; omit to fill the parent. */
  width?: number;
  /** Max tag chips shown. */
  maxTags?: number;
  /** Override the photo (e.g. a bundled asset); defaults to `place.photoUrl`. */
};

/** "Clementi · EW23 4 min · $$" */
export function placeMeta(p: PlaceSummary): string {
  const mrt = p.nearestMrtCode
    ? `${p.nearestMrtCode}${p.walkMinutes != null ? ` ${p.walkMinutes} min` : ''}`
    : null;
  return [p.area, mrt, p.priceKnown === false ? null : priceBandLabel(p.priceBand)]
    .filter(Boolean)
    .join(' · ');
}

/** Photo, name, area · MRT · price, tag chips, friend overlap and heart. */
export function PlaceCard({
  place,
  friends = [],
  friendsTotal,
  hearted,
  onToggleHeart,
  onPress,
  width,
  maxTags = 2,
}: Props) {
  const meta = placeMeta(place);
  return (
    <View style={[styles.wrap, width ? { width } : null]}>
      <Card
        variant="paper"
        padding={0}
        onPress={onPress}
        accessibilityLabel={`${place.name}, ${CATEGORY_LABEL[place.category]}, ${meta}`}
        accessibilityHint="Opens place details"
      >
        <PlaceImage place={place} style={styles.photo} iconSize={36} />
        <View style={styles.body}>
          <Text variant="h3" numberOfLines={1}>
            {place.name}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {meta}
          </Text>
          {place.tags.length > 0 ? (
            <View style={styles.tags}>
              {place.tags.slice(0, maxTags).map((t) => (
                <Tag key={t} label={TAG_LABELS[t]} />
              ))}
            </View>
          ) : null}
          <FriendStack friends={friends} total={friendsTotal} size={24} />
        </View>
      </Card>
      {/* Sibling of the card (not a child) so its press doesn't also open the place. */}
      <View style={styles.heart}>
        <HeartButton
          hearted={hearted}
          onToggle={onToggleHeart}
          subject={place.name}
          appearance="overlay"
          size={20}
        />
      </View>
    </View>
  );
}

/** Inside the card, so it follows the card's surface: pale chip on light, dark chip on dark. */
function Tag({ label }: { label: string }) {
  const light = useSurface() === 'light';
  return (
    <View style={[styles.tag, { backgroundColor: light ? palette.paper2 : palette.ink3 }]}>
      <Text variant="caption">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  photo: { aspectRatio: 4 / 3, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  body: { padding: space.md, gap: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  heart: { position: 'absolute', top: space.xs, right: space.xs },
});
