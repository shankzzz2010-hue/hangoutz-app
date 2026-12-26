import {
  aiPlanner,
  publicFacts,
  publicTitle,
  STOP_WORD,
  type PublicDay,
  type PublicStop,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExternalLink, PlaceImage, PressableScale, Text } from '@/components';
import type { Listing, Place } from '@/lib/backend';
import { useListings, usePlaces } from '@/lib/queries';
import { googlePlaceUrl, openExternalUrl } from '@/lib/share';
import { palette, radius, space, useTheme } from '@/theme';

export type KnownStop = { stop: PublicStop; place?: Place; listing?: Listing; name: string };

/** The stops of a shared plan with what we hold about each. A place only Google lists has no name here. */
export function useKnownStops(stops: readonly PublicStop[]): KnownStop[] {
  const places = usePlaces().data;
  const listings = useListings().data;
  return useMemo(
    () =>
      stops.map((stop) => {
        const place = places?.find((p) => p.id === stop.place_id);
        const listing = listings?.find((l) => l.id === stop.listing_id);
        return {
          stop,
          place,
          listing,
          name: place?.name ?? listing?.title ?? STOP_WORD[stop.kind],
        };
      }),
    [stops, places, listings],
  );
}

export const vibeLabel = (key: string | null) =>
  aiPlanner.VIBES.find((v) => v.key === key)?.label ?? null;

/** A shared plan, whole. The preview and the public page both draw this, so they cannot differ. */
export function SharedPlanView({
  plan,
  heading = 'h1',
}: {
  plan: PublicDay;
  heading?: 'h1' | 'h2';
}) {
  const known = useKnownStops(plan.stops);
  const vibe = vibeLabel(plan.vibe);
  return (
    <View style={styles.stack}>
      <View style={styles.tight}>
        <Text variant="caption" tone="secondary">
          Shared by someone on Hangoutz
        </Text>
        <Text variant={heading} accessibilityRole="header">
          {publicTitle(
            plan,
            known.map((k) => k.name),
          )}
        </Text>
        <Text tone="secondary">{[publicFacts(plan), vibe].filter(Boolean).join(' · ')}</Text>
      </View>
      {plan.note ? <Text>{plan.note}</Text> : null}
      {known.map((k, i) => (
        <Stop key={i} n={i + 1} known={k} />
      ))}
    </View>
  );
}

function Stop({ n, known: { stop, place, listing, name } }: { n: number; known: KnownStop }) {
  const { colors } = useTheme();
  const google = stop.google_place_id;
  const open = place
    ? () => router.push({ pathname: '/place/[id]', params: { id: place.id } })
    : listing
      ? () => router.push({ pathname: '/listing/[id]', params: { id: listing.id } })
      : google
        ? () => openExternalUrl(googlePlaceUrl(google, 'Singapore'))
        : undefined;
  const where = place?.area ?? listing?.locationName ?? null;
  const line = google
    ? 'Open it on Google Maps'
    : [where, `about ${stop.minutes} min`].filter(Boolean).join(' · ');
  return (
    <PressableScale
      onPress={open}
      disabled={!open}
      accessibilityRole="link"
      style={[styles.stop, { borderColor: colors.line, backgroundColor: colors.raised }]}
    >
      {place ? (
        <PlaceImage place={place} style={styles.photo} showLabel={false} iconSize={22} />
      ) : (
        <View style={[styles.photo, styles.tile]}>
          <Text tone="white" variant="h3">
            {n}
          </Text>
        </View>
      )}
      <View style={styles.flex}>
        <Text variant="bodyStrong">{`${n}. ${name}`}</Text>
        <Text variant="caption" tone="secondary">
          {line}
        </Text>
        {place?.photoRepresentative ? (
          <Text variant="caption" tone="secondary">
            Representative photo
          </Text>
        ) : null}
      </View>
      {google ? <ExternalLink size={18} color={colors.onBackgroundMuted} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  tight: { gap: 4 },
  flex: { flex: 1 },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.card,
    overflow: 'hidden',
    paddingRight: space.sm,
  },
  photo: { width: 88, height: 88 },
  tile: { backgroundColor: palette.ink3, alignItems: 'center', justifyContent: 'center' },
});
