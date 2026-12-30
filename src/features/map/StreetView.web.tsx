import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Text } from '@/components';
import { radius, space } from '@/theme';

import { GOOGLE_MAP_READY, loadMaps } from './loadGoogle';
import { MapFrame } from './MapFrame';
import { headingTo, streetUrl, type StreetSpot } from './openMap';

type At = { lat: number; lng: number };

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
    return { pano: found.pano, heading: headingTo(from, at) };
  } catch {
    // Google answers "nothing here" as an error.
    return null;
  }
}

/** The street outside a place that has no photo. Google's own viewer; nothing is kept. */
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
  const on = !!spot;
  useEffect(() => onShown?.(on), [on, onShown]);
  if (!spot) return null;
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <View style={styles.frame}>
        <MapFrame url={streetUrl(spot)} title={`Street View outside ${place.name}`} />
      </View>
      <Text variant="caption" tone="secondary">
        The street outside, from Google Street View. It may be a few years old, and the entrance may
        be round a corner.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  frame: { height: 280, borderRadius: radius.card, overflow: 'hidden' },
});
