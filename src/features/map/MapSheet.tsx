import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { BottomSheet, ExternalLink, PillButton, Text } from '@/components';
import { googleMapsSearchUrl, googlePlaceUrl, openExternalUrl } from '@/lib/share';
import { radius, space } from '@/theme';

import { MapFrame } from './MapFrame';
import { closeMap, embedUrl, mapQuery, useMapSheet } from './openMap';

/** Google Maps inside Hangoutz. Going out to Google is still there, for photos and directions. */
export function MapSheet() {
  const place = useMapSheet((s) => s.place);
  const height = Math.min(520, useWindowDimensions().height * 0.58);
  return (
    <BottomSheet visible={!!place} onClose={closeMap} title={place?.name ?? 'Map'}>
      {place ? (
        <View style={styles.gap}>
          <View style={[styles.map, { height }]}>
            <MapFrame url={embedUrl(place)} title={`Google map of ${place.name}`} />
          </View>
          <PillButton
            label="Photos and directions on Google Maps"
            size="sm"
            variant="ghost"
            iconRight={ExternalLink}
            onPress={() =>
              openExternalUrl(
                place.googleId
                  ? googlePlaceUrl(place.googleId, place.name)
                  : googleMapsSearchUrl(mapQuery(place)),
              )
            }
            style={styles.start}
          />
          <Text variant="caption" tone="secondary">
            The map is Google’s, and Google’s terms and privacy policy apply to it.
          </Text>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  map: { borderRadius: radius.card, overflow: 'hidden' },
  start: { alignSelf: 'flex-start' },
});
