import { chainName, type aiPlanner } from '@kaki/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Check,
  Heart,
  KindArt,
  kindIcon,
  MapPin,
  PillButton,
  PressableScale,
  RatingPill,
  Text,
} from '@/components';
import { lift, surfaceStyle } from '@/components/glass';
import { openMap } from '@/features/map/openMap';
import { palette, radius, space, useTheme } from '@/theme';

import { costOf } from './draftPage';
import { MetList } from './MetList';
import { STOP_ICON, stopWash } from './PlanPage';
import { WhyList } from './WhyList';
import { stars } from './StopSheet';

export const openPhotos = (c: aiPlanner.Candidate) =>
  openMap({
    name: c.name,
    address: c.address,
    ...(c.provider === 'google_places' ? { googleId: c.providerId } : { lat: c.lat, lng: c.lng }),
  });

/** The place's own photo, or its colour and icon. */
export function PlaceArt({ c, height }: { c: aiPlanner.Candidate; height: number }) {
  const [broken, setBroken] = useState(false);
  const art = kindIcon(c.tags) ?? { icon: STOP_ICON[c.category], hue: stopWash(c.category)[0] };
  return (
    <KindArt {...art} size={Math.min(32, height / 2.6)} style={{ height }}>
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
      ) : null}
    </KindArt>
  );
}

/** One place among all of them: tap to like it, tap again to take that back (ADR-078). */
export function OptionTile({
  c,
  type,
  near,
  why = [],
  on,
  basis,
  branches = 1,
  onPress,
}: {
  c: aiPlanner.Candidate;
  type: string;
  near: string | null;
  /** For the first few: what is good about it, in gold. */
  why?: readonly aiPlanner.Why[];
  on: boolean;
  basis: `${number}%`;
  /** It stands for this many branches, and opens them (ADR-111). */
  branches?: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const cost = costOf(c.cost);
  const rated = stars(c);
  return (
    <View style={{ width: basis, padding: space.xs / 2 }}>
      <View
        {...lift}
        style={[
          surfaceStyle(theme.dark),
          styles.card,
          { borderColor: on ? palette.signal : theme.colors.line },
        ]}
      >
        <PressableScale
          onPress={onPress}
          {...(branches > 1
            ? {
                accessibilityRole: 'button' as const,
                accessibilityHint: `Opens all ${branches} branches`,
              }
            : {
                accessibilityRole: 'checkbox' as const,
                accessibilityState: { checked: on },
                'aria-checked': on,
              })}
          accessibilityLabel={`${c.name}. ${[type, cost, ...(why.length ? why.map((w) => w.text) : [near])].filter(Boolean).join(', ')}`}
          style={styles.grow}
        >
          <View>
            <PlaceArt c={c} height={104} />
            {c.rating ? (
              <RatingPill value={c.rating} from="on Google Maps" style={styles.rated} />
            ) : null}
            <View style={[styles.heart, !theme.dark && styles.heartLight, on && styles.heartOn]}>
              <Heart
                size={18}
                color={on || theme.dark ? palette.white : palette.signalText}
                fill={on ? palette.white : 'transparent'}
              />
            </View>
          </View>
          <View style={styles.body}>
            <Text variant="bodyStrong" numberOfLines={2}>
              {branches > 1 ? chainName(c.name) : c.name}
            </Text>
            {branches > 1 ? (
              <Text variant="caption" tone="accent" style={styles.bold}>
                {`${branches} branches. Tap to choose one`}
              </Text>
            ) : null}
            <Text variant="caption" tone="secondary">
              {[type, cost].filter(Boolean).join(' · ')}
            </Text>
            <WhyList why={why} />
            {near && !why.length ? (
              <Text variant="caption" tone="secondary">
                {near}
              </Text>
            ) : null}
            <MetList
              met={
                why.length ? c.met?.filter((m) => m.state === 'no' || m.state === 'unknown') : c.met
              }
              short
            />
            {(rated && !why.some((w) => w.key === 'google')) || (!rated && c.attribution) ? (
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
          label="Map"
          accessibilityLabel={`${c.name} on Google Maps`}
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
  why = [],
  onPress,
}: {
  c: aiPlanner.Candidate;
  type: string;
  near: string | null;
  on: boolean;
  why?: readonly aiPlanner.Why[];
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
          {[type, costOf(c.cost), why.length ? null : near].filter(Boolean).join(' · ')}
        </Text>
        <WhyList why={why} />
        <MetList
          met={why.length ? c.met?.filter((m) => m.state === 'no' || m.state === 'unknown') : c.met}
        />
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
  bold: { fontWeight: '700' },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  grow: { flexGrow: 1 },
  card: { flexGrow: 1, borderRadius: radius.card, borderWidth: 2, overflow: 'hidden' },
  body: { padding: space.sm, paddingBottom: 0, gap: 2 },
  photos: { alignSelf: 'flex-start', margin: space.xs },
  rated: { position: 'absolute', left: space.xs, bottom: space.xs },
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
  heartLight: { backgroundColor: 'rgba(255,250,250,0.92)' },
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
