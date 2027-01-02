import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { BottomSheet, ChipGroup, ExternalLink, PillButton, Text, TextField } from '@/components';
import { googleMapsSearchUrl, googlePlaceUrl } from '@/lib/share';
import { GooglePictures } from '@/features/site/GooglePictures';
import { openWindow } from '@/features/site/openSite';
import { radius, space } from '@/theme';

import { MapFrame } from './MapFrame';
import {
  closeMap,
  directionsUrl,
  embedUrl,
  mapQuery,
  tripUrl,
  useMapSheet,
  type MapPlace,
  type MapTrip,
  type TravelBy,
} from './openMap';

const BY: { value: TravelBy; label: string }[] = [
  { value: 'public', label: 'Bus and MRT' },
  { value: 'walk', label: 'Walk' },
  { value: 'drive', label: 'Drive' },
];

/** Google Maps inside Hangoutz: the place, and how to get there. */
export function MapSheet() {
  const { place, trip } = useMapSheet();
  // Going back leaves the page it was opened from, so it goes too.
  const at = usePathname();
  useEffect(() => closeMap, [at]);
  return (
    <BottomSheet
      visible={!!place || !!trip}
      onClose={closeMap}
      title={place?.name ?? trip?.title ?? 'Map'}
    >
      {place ? <PlaceMap key={mapQuery(place)} place={place} /> : null}
      {trip ? <Trip trip={trip} /> : null}
      {place || trip ? (
        <Text variant="caption" tone="secondary">
          The map is Google’s, and Google’s terms and privacy policy apply to it.
        </Text>
      ) : null}
    </BottomSheet>
  );
}

function Frame({ url, title }: { url: string; title: string }) {
  const height = Math.min(520, useWindowDimensions().height * 0.5);
  return (
    <View style={[styles.map, { height }]}>
      <MapFrame key={url} url={url} title={title} />
    </View>
  );
}

function Trip({ trip }: { trip: MapTrip }) {
  const [by, setBy] = useState(trip.by);
  // Google takes no stops on the way by public transport.
  const ways = trip.points.length > 2 ? BY.filter((b) => b.value !== 'public') : BY;
  return (
    <View style={styles.gap}>
      <Frame url={tripUrl({ points: trip.points, by })} title="Directions on Google Maps" />
      {trip.points.length > 1 ? (
        <ChipGroup
          options={ways}
          selected={[by]}
          onChange={(v) => setBy(v[0] ?? by)}
          multiple={false}
        />
      ) : null}
    </View>
  );
}

function PlaceMap({ place }: { place: MapPlace }) {
  // Kept in this sheet only, gone when it closes: it goes to Google's map and nowhere else.
  const [typed, setTyped] = useState('');
  const [from, setFrom] = useState('');
  const [by, setBy] = useState<TravelBy>('public');
  const start = /singapore/i.test(from) ? from : `${from}, Singapore`;
  return (
    <View style={styles.gap}>
      <Frame
        url={from ? directionsUrl(start, [mapQuery(place)], by) : embedUrl(place)}
        title={from ? `Directions to ${place.name}` : `Google map of ${place.name}`}
      />
      {/* A stop we hold only Google's id for: Google's own card in the map has directions. */}
      {place.googleId && !place.address ? null : (
        <TextField
          label="Directions from (a place or MRT station)"
          value={typed}
          onChangeText={setTyped}
          onSubmitEditing={() => setFrom(typed.trim())}
          returnKeyType="go"
          maxLength={120}
        />
      )}
      {from ? (
        <ChipGroup
          options={BY}
          selected={[by]}
          onChange={(v) => setBy(v[0] ?? by)}
          multiple={false}
        />
      ) : null}
      <View style={styles.row}>
        {place.googleId && !place.address ? null : (
          <PillButton
            label="Show the way"
            size="sm"
            variant="signal"
            disabled={!typed.trim()}
            onPress={() => setFrom(typed.trim())}
          />
        )}
        <PillButton
          label="Photos on Google Maps"
          size="sm"
          variant="ghost"
          iconRight={ExternalLink}
          onPress={() =>
            void openWindow(
              place.googleId
                ? googlePlaceUrl(place.googleId, place.name)
                : googleMapsSearchUrl(mapQuery(place)),
            )
          }
        />
        <GooglePictures name={place.name} where={null} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  map: { borderRadius: radius.card, overflow: 'hidden' },
});
