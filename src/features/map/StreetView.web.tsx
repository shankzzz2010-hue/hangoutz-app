import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Eye, PillButton, Text, X } from '@/components';
import { radius, space } from '@/theme';

import { GOOGLE_MAP_READY, loadMaps } from './loadGoogle';
import { MapFrame } from './MapFrame';
import { headingTo, streetUrl, type StreetSpot } from './openMap';

type At = { lat: number; lng: number };

/** '2024-06' as 'June 2024'. */
const monthOf = (d?: string) =>
  /^\d{4}-\d{2}$/.test(d ?? '')
    ? new Date(`${d}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : null;

/** The street nearest a place, turned to face it. Null when Google has none within 40 m. */
async function spotFor(at: At): Promise<StreetSpot | null> {
  try {
    const { StreetViewService } = await (await loadMaps()).importLibrary('streetView');
    // Only looks up what exists: no map or panorama is opened here, so nothing is counted.
    const { data } = await new StreetViewService().getPanorama({
      location: { lat: at.lat, lng: at.lng },
      radius: 40,
      preference: 'nearest',
      sources: ['google'],
    });
    const found = data.location;
    if (!found?.pano || !found.latLng) return null;
    const from = { lat: found.latLng.lat(), lng: found.latLng.lng() };
    return { pano: found.pano, heading: headingTo(from, at), taken: monthOf(data.imageDate) };
  } catch {
    // Google answers "nothing here" as an error.
    return null;
  }
}

/** The street, or the mall corridor, by a place that has no photo. Google's own viewer; nothing is kept. */
export function StreetView({
  place,
  onShown,
}: {
  place: At & { name: string };
  onShown?: (on: boolean) => void;
}) {
  const spot = useQuery({
    queryKey: ['street', place.lat, place.lng],
    queryFn: () => spotFor(place),
    enabled: GOOGLE_MAP_READY,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  }).data;
  // Never opened by itself (founder, 2027-01-01).
  const [asked, setAsked] = useState(false);
  const on = !!spot && asked;
  useEffect(() => onShown?.(on), [on, onShown]);
  if (!spot) return null;
  if (!asked)
    return (
      <PillButton
        size="sm"
        variant="ghost"
        iconLeft={Eye}
        label="Street View"
        accessibilityLabel={`Street View near ${place.name}`}
        onPress={() => setAsked(true)}
        style={styles.start}
      />
    );
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <View style={styles.frame}>
        <MapFrame url={streetUrl(spot)} title={`Street View near ${place.name}`} />
      </View>
      <PillButton
        size="sm"
        variant="ghost"
        iconLeft={X}
        label="Close Street View"
        onPress={() => setAsked(false)}
        style={styles.start}
      />
      <Text variant="caption" tone="secondary">
        {`The closest view from Google Street View${spot.taken ? `, taken in ${spot.taken}` : ''}. It may show a neighbour, or how it looked back then.`}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  start: { alignSelf: 'flex-start' },
  frame: { height: 280, borderRadius: radius.card, overflow: 'hidden' },
});
