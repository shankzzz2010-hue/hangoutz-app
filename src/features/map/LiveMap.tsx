import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/primitives/Text';
import { palette, radius, space, useReducedMotion } from '@/theme';

import { GoogleLiveMap } from './GoogleLiveMap';
import { LeafletMap } from './LeafletMap';
import type { LeafletMapProps } from './LeafletMap.types';
import type { MapPin } from './mapHtml';
import { spread, thin } from './thin';

export type LiveSpot = Omit<MapPin, 'count'>;

/** From this close every place is drawn, however near its neighbours are. */
const CLOSE = 18;

/**
 * A map to look round on (ADR-080): the best places first, more of them as you zoom in and fewer as
 * you zoom out. OneMap's free map unless what is on it came from Google, which may only be shown on
 * Google's own.
 */
export function LiveMap({
  spots,
  room,
  rest = 'hide',
  google = false,
  what = 'places',
  captionTop = space.sm,
  ...map
}: Omit<LeafletMapProps, 'pins' | 'me' | 'focus' | 'onZoom' | 'still'> & {
  /** Best first. */
  spots: readonly LiveSpot[];
  /** The pixels each pin keeps to itself. */
  room: { w: number; h: number };
  /** What becomes of a place with no room yet: left out, or a small dot. */
  rest?: 'hide' | 'dots';
  google?: boolean;
  /** What is on it, for the line that says how many are drawn. */
  what?: string;
  captionTop?: number;
  me?: LeafletMapProps['me'];
}) {
  const [zoom, setZoom] = useState(11);
  const still = useReducedMotion();
  const { selected } = map;
  const apart = useMemo(() => spread(spots), [spots]);
  const pins = useMemo<MapPin[]>(() => {
    const must = (s: LiveSpot) => !!(s.person || s.tip || s.liked || s.id === selected);
    const near = zoom >= CLOSE ? { w: 26, h: 26 } : room;
    const kept = new Set(thin(apart, zoom, near, must));
    return apart
      .filter((s) => rest === 'dots' || kept.has(s))
      .map((s) => ({ ...s, count: 0, ...(kept.has(s) ? {} : { small: true, tag: undefined }) }))
      .sort((a, b) => rank(b, selected) - rank(a, selected));
  }, [apart, zoom, room, rest, selected]);
  const all = apart.filter((s) => !s.person).length;
  const shown = pins.filter((p) => !p.small && !p.person).length;
  const props = { ...map, pins, me: map.me ?? null, focus: null, still, onZoom: setZoom };
  return (
    <View style={styles.fill}>
      {google ? <GoogleLiveMap {...props} /> : <LeafletMap {...props} />}
      {all ? (
        <View pointerEvents="none" style={[styles.caption, { top: captionTop }]}>
          <Text variant="caption" tone="white" style={styles.bold}>
            {shown < all ? `${shown} of ${all} ${what}. Zoom in for more` : `All ${all} ${what}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  caption: {
    position: 'absolute',
    left: space.sm,
    zIndex: 2,
    backgroundColor: palette.ink,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
  },
  bold: { fontWeight: '600' },
});

/** Who gets room for a name first. */
const rank = (p: MapPin, selected: string | null) =>
  p.id === selected ? 4 : p.person ? 3 : p.tip ? 2 : p.liked ? 1 : 0;
