import { whenLabel, type FriendSummary, type OpportunitySummary } from '@kaki/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { palette, space } from '@/theme';

import { FriendStack } from './FriendStack';
import { RepresentativeLabel } from './PlaceImage';
import { PressableScale } from './primitives/PressableScale';
import { Text } from './primitives/Text';

type Props = {
  item: OpportunitySummary;
  now: number;
  friends?: readonly FriendSummary[];
  friendsTotal?: number;
  onPress?: () => void;
};

/**
 * Compact listing tile for grids (two or three across): photo, title, when, and who is
 * interested. The full OpportunityCard is for the main feed.
 */
export function ListingTile({ item, now, friends = [], friendsTotal, onPress }: Props) {
  const [failed, setFailed] = useState<{ url: string | null; count: number }>({
    url: null,
    count: 0,
  });
  const failures = failed.url === item.imageUrl ? failed.count : 0;
  const src =
    failures === 0 ? (item.imageThumbUrl ?? item.imageUrl) : failures === 1 ? item.imageUrl : null;
  const when = whenLabel(item, now) ?? item.locationName ?? item.area;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[item.title, when].filter(Boolean).join(', ')}
      accessibilityHint="Opens the listing"
      style={styles.gap}
    >
      <View style={styles.photoWrap}>
        {src ? (
          <Image
            source={src}
            onError={() => setFailed({ url: item.imageUrl, count: failures + 1 })}
            style={styles.photo}
            contentFit="cover"
            transition={150}
            accessibilityLabel=""
          />
        ) : (
          <View style={styles.photo} />
        )}
        {src && item.imageRepresentative ? <RepresentativeLabel style={styles.label} /> : null}
      </View>
      <Text variant="bodyStrong" numberOfLines={2}>
        {item.title}
      </Text>
      {when ? (
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {when}
        </Text>
      ) : null}
      {friends.length ? (
        <FriendStack friends={friends} total={friendsTotal} suffix="interested" size={22} />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 3 },
  photoWrap: { borderRadius: 12, overflow: 'hidden', backgroundColor: palette.blushDeep },
  photo: { width: '100%', aspectRatio: 4 / 3 },
  label: { position: 'absolute', left: space.xs, bottom: space.xs },
});
