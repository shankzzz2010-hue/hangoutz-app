import type { PlaceCategory } from '@kaki/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { palette } from '@/theme';

import { CATEGORY_ICON, CATEGORY_TINT } from './categoryIcon';
import { Text } from './primitives/Text';

/**
 * A place's photo, or (until one is uploaded) a tile in its topic's colour with its icon.
 * A representative photo (the kind of place, not this exact one) is always labelled as such,
 * so nothing looks like a photo of a venue that it is not (ADR-046).
 */
export function PlaceImage({
  place,
  style,
  iconSize = 28,
  showLabel = true,
}: {
  place: {
    photoUrl?: string | null;
    photoThumbUrl?: string | null;
    photoRepresentative?: boolean;
    category: PlaceCategory;
  };
  style?: StyleProp<ViewStyle>;
  iconSize?: number;
  /** Show "Representative photo" on representative photos; off only for tiny thumbnails. */
  showLabel?: boolean;
}) {
  // Try the light card copy first, then the full photo, then the full photo once more (a busy
  // storage server can time out); only after that fall back to the category tile.
  const sources = [
    place.photoThumbUrl,
    place.photoUrl,
    place.photoUrl ? `${place.photoUrl}?retry=1` : null,
  ].filter((u): u is string => !!u);
  // Lists recycle this component, so the failure count belongs to one photo, not the slot.
  const [failed, setFailed] = useState({ photo: place.photoUrl, count: 0 });
  const attempt = failed.photo === place.photoUrl ? failed.count : 0;
  const source = sources[attempt];
  if (source) {
    const image = (
      <Image
        source={source}
        onError={() => setFailed({ photo: place.photoUrl, count: attempt + 1 })}
        style={place.photoRepresentative ? StyleSheet.absoluteFill : (style as never)}
        contentFit="cover"
        transition={150}
        accessible={false}
        accessibilityLabel=""
      />
    );
    if (!place.photoRepresentative) return image;
    return (
      <View style={[styles.frame, style]}>
        {image}
        {showLabel ? <RepresentativeLabel style={styles.corner} /> : null}
      </View>
    );
  }
  const Icon = CATEGORY_ICON[place.category];
  return (
    <LinearGradient
      colors={CATEGORY_TINT[place.category] ?? CATEGORY_TINT.other}
      style={[styles.tile, style]}
      accessible={false}
    >
      <Icon size={iconSize} color={palette.white} strokeWidth={1.5} />
    </LinearGradient>
  );
}

/**
 * "Representative photo" pill for a photo of the kind of place or event, not this one (ADR-046).
 * Place it over the photo; `style` positions it.
 */
export function RepresentativeLabel({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.label, style]}>
      <Text variant="caption" tone="white" style={styles.labelText}>
        Representative photo
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  frame: { overflow: 'hidden', backgroundColor: palette.paper2 },
  corner: { position: 'absolute', left: 8, bottom: 8 },
  label: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: palette.scrim,
  },
  labelText: { fontSize: 13, lineHeight: 16 },
});
