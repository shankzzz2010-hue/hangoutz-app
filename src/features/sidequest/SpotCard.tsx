import { COST_BAND_LABELS, kindLabel, type CostBand } from '@kaki/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Check, KindArt, kindIcon, PressableScale, Text } from '@/components';
import { lift, surfaceStyle } from '@/components/glass';
import { worthLine } from '@/features/explore/discoverCards';
import { formatDistance } from '@/features/places/nearMe';
import { topicLook } from '@/features/explore/topicStyle';
import type { ExploreJudged } from '@/features/explore/useExplore';
import { palette, radius, space, useTheme } from '@/theme';

/** One of the places: tap to pick it, "Details" to read about it first. */
export function SpotCard(props: {
  judged: ExploreJudged;
  why: string | null;
  /** Not the thing they asked for, only like it. */
  similar: boolean;
  /** Metres from them, or from the middle, and which. Null when we do not know. */
  far: number | null;
  of: string | null;
  shared: ReadonlySet<string>;
  width: number;
  on: boolean;
  onPick: () => void;
  onOpen: () => void;
}) {
  const { judged, why, on, width } = props;
  const { card } = judged;
  const { colors, dark } = useTheme();
  const [broken, setBroken] = useState(false);
  const look = topicLook(card.topic);
  const art = kindIcon(card.niche?.key, card.placeKind, card.kinds) ?? { icon: look.icon, hue: look.tint[0] }; // prettier-ignore
  const place = card.item.kind === 'place' ? card.item.place : null;
  const photo = place && !place.photoRepresentative ? (place.photoThumbUrl ?? place.photoUrl) : null; // prettier-ignore
  const kind = judged.lane ?? card.niche?.label ?? kindLabel(card.placeKind) ?? 'Place';
  const line = worthLine(card, props.shared);
  const height = Math.round(width * 0.52);
  return (
    <View
      {...lift}
      style={[
        styles.card,
        surfaceStyle(dark),
        { width },
        on && { borderColor: palette.signal, borderWidth: 2 },
      ]}
    >
      <PressableScale
        onPress={props.onPick}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        aria-checked={on}
        style={styles.open}
      >
        <View style={{ height }}>
          {photo && !broken ? (
            <Image
              source={photo}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={120}
              accessible={false}
              accessibilityLabel=""
              onError={() => setBroken(true)}
            />
          ) : (
            <KindArt icon={art.icon} hue={art.hue} size={28} style={StyleSheet.absoluteFill} />
          )}
          <View style={[styles.tick, !dark && styles.light, on && styles.ticked]}>
            {on ? <Check size={16} color={palette.white} strokeWidth={3} /> : null}
          </View>
        </View>
        <View style={styles.body}>
          {why ? (
            <Text variant="caption" tone="accent" numberOfLines={3} style={styles.bold}>
              {why}
            </Text>
          ) : null}
          <Text variant="h3" numberOfLines={3}>
            {card.name}
          </Text>
          {line && line !== why ? (
            <Text variant="caption" numberOfLines={3}>
              {line}
            </Text>
          ) : null}
          <Text variant="caption" tone="secondary">
            {[
              props.far == null
                ? null
                : `${formatDistance(props.far)}${props.of ? ` from ${props.of}` : ''}`,
              props.similar ? `Similar: ${kind.toLowerCase()}` : kind,
              card.area,
              card.costBand ? COST_BAND_LABELS[card.costBand as CostBand] : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </PressableScale>
      <PressableScale
        onPress={props.onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Details of ${card.name}`}
        style={[styles.details, { borderTopColor: colors.line }]}
      >
        <Text variant="caption" style={styles.bold}>
          Details
        </Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, overflow: 'hidden' },
  open: { flexGrow: 1 },
  body: { padding: space.sm, gap: 3 },
  bold: { fontWeight: '700' },
  tick: {
    position: 'absolute',
    right: space.xs,
    top: space.xs,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: palette.white,
    backgroundColor: 'rgba(17,18,20,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  light: { borderColor: palette.signalText, backgroundColor: 'rgba(255,250,250,0.92)' },
  ticked: { borderColor: palette.white, backgroundColor: palette.signal },
  details: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
