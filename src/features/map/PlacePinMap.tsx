import { MRT_STATIONS } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { radius } from '@/theme';

import { LeafletMap } from './LeafletMap';

const stations = new Map(MRT_STATIONS.map((s) => [s.code, s]));

/**
 * A real map (OneMap tiles) with the place's actual pin, plus its nearest MRT station when
 * known. No drawn routes: we do not have walking directions, so we do not pretend to.
 */
export function PlacePinMap({
  place,
  height = 200,
}: {
  place: { id: string; name: string; lat: number; lng: number; nearestMrtCode?: string | null };
  height?: number;
}) {
  const st = place.nearestMrtCode ? stations.get(place.nearestMrtCode) : undefined;
  const pins = [
    { id: place.id, lat: place.lat, lng: place.lng, label: place.name, count: 0 },
    ...(st
      ? [
          {
            id: `mrt-${st.code}`,
            lat: st.lat,
            lng: st.lng,
            label: `${st.code} ${st.name} MRT`,
            count: 0,
          },
        ]
      : []),
  ];
  return (
    <View style={[styles.wrap, { height }]}>
      <LeafletMap
        pins={pins}
        selected={place.id}
        focus={{ lat: place.lat, lng: place.lng, zoom: 16 }}
        me={null}
        onPinPress={() => undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { borderRadius: radius.card, overflow: 'hidden' } });
