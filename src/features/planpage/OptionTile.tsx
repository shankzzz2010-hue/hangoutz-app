import type { aiPlanner } from '@kaki/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Check, Heart, MapPin, PillButton, PressableScale, Text } from '@/components';
import { googleMapsSearchUrl, googlePlaceUrl, openExternalUrl } from '@/lib/share';
import { palette, radius, space, useTheme } from '@/theme';

import { costOf } from './draftPage';
import { MetList } from './MetList';
import { STOP_ICON, stopWash } from './PlanPage';
import { stars } from './StopSheet';

export const openPhotos = (c: aiPlanner.Candidate) =>
  openExternalUrl(
    c.provider === 'google_places'
      ? googlePlaceUrl(c.providerId, c.name)
      : googleMapsSearchUrl(`${c.name} ${c.address ?? 'Singapore'}`),
  );

/** The place's own photo, or its colour and icon. */
export function PlaceArt({ c, height }: { c: aiPlanner.Candidate; height: number }) {
  const [broken, setBroken] = useState(false);
  const Icon = STOP_ICON[c.category];
  return (
    <LinearGradient colors={stopWash(c.category)} style={[styles.art, { height }]}>
      {c.photoUrl && !broken ? (
        <Image
          source={c.photoUrl}
          onError={() => setBroken(true)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={120}
          accessible={false}
          accessibilityLabel=""
        />
      ) : (
        <Icon size={Math.min(40, height / 2)} color="rgba(255,255,255,0.9)" strokeWidth={1.5} />
      )}
    </LinearGradient>
  );
}

/** One place among all of them: tap to like it, tap again to take that back (ADR-078). */
export function OptionTile({
  c,
  type,
  near,
  on,
  basis,
  onPress,
}: {
  c: aiPlanner.Candidate;
  type: string;
  near: string | null;
  on: boolean;
  basis: `${number}%`;
  onPress: () => void;
}) {
  const theme = useTheme();
  const cost = costOf(c.cost);
  const rated = stars(c);
  return (
    <View style={{ width: basis, padding: space.xs / 2 }}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.raised,
            borderColor: on ? palette.signal : theme.colors.line,
          },
        ]}
      >
        <PressableScale
          onPress={onPress}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          aria-checked={on}
          accessibilityLabel={`${c.name}. ${[type, cost, near].filter(Boolean).join(', ')}`}
          style={styles.grow}
        >
          <View>
            <PlaceArt c={c} height={92} />
            <View style={[styles.heart, on && styles.heartOn]}>
              <Heart size={18} color={palette.white} fill={on ? palette.white : 'transparent'} />
            </View>
          </View>
          <View style={styles.body}>
            <Text variant="bodyStrong" numberOfLines={2}>
              {c.name}
            </Text>
            <Text variant="caption" tone="secondary">
              {[type, cost].filter(Boolean).join(' · ')}
            </Text>
            {near ? (
              <Text variant="caption" tone="secondary">
                {near}
              </Text>
            ) : null}
            <MetList met={c.met} short />
            {rated || c.attribution ? (
              <Text variant="caption" tone="secondary">
                {rated ?? c.attribution}
              </Text>
            ) : null}
          </View>
        </PressableScale>
        <PillButton
          size="sm"
          variant="ghost"
          iconLeft={MapPin}
          label="Photos"
          accessibilityLabel={`Photos of ${c.name} on Google Maps`}
          onPress={() => openPhotos(c)}
          style={styles.photos}
        />
      </View>
    </View>
  );
}

/** One of the places they liked, in the last round: choosing one lets go of the others. */
export function FinalRow({
  c,
  type,
  near,
  on,
  best,
  onPress,
}: {
  c: aiPlanner.Candidate;
  type: string;
  near: string | null;
  on: boolean;
  /** Why it is the one we would take, when there is a choice. */
  best: string | null;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={`${c.name}. ${[best, type, costOf(c.cost), near].filter(Boolean).join(', ')}`}
      style={[
        styles.final,
        {
          backgroundColor: theme.colors.raised,
          borderColor: on ? palette.signal : theme.colors.line,
        },
      ]}
    >
      <View style={styles.thumb}>
        <PlaceArt c={c} height={72} />
      </View>
      <View style={styles.flex}>
        {best ? (
          <Text variant="caption" tone="accent">
            {best}
          </Text>
        ) : null}
        <Text variant="bodyStrong">{c.name}</Text>
        <Text variant="caption" tone="secondary">
          {[type, costOf(c.cost), near].filter(Boolean).join(' · ')}
        </Text>
        <MetList met={c.met} />
        {stars(c) ? (
          <Text variant="caption" tone="secondary">
            {stars(c)}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.radio,
          { borderColor: on ? palette.signal : theme.colors.line },
          on && styles.radioOn,
        ]}
      >
        {on ? <Check size={14} color={palette.white} strokeWidth={3} /> : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  grow: { flexGrow: 1 },
  art: { alignItems: 'center', justifyContent: 'center' },
  card: { flexGrow: 1, borderRadius: radius.card, borderWidth: 2, overflow: 'hidden' },
  body: { padding: space.sm, paddingBottom: 0, gap: 2 },
  photos: { alignSelf: 'flex-start', margin: space.xs },
  heart: {
    position: 'absolute',
    top: space.xs,
    right: space.xs,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(19,18,17,0.55)',
  },
  heartOn: { backgroundColor: palette.signal },
  final: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 2,
    borderRadius: radius.card,
    padding: space.sm,
  },
  thumb: { width: 72, borderRadius: radius.sm, overflow: 'hidden' },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: palette.signal },
});
