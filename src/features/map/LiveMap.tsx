import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/primitives/Text';
import { palette, radius, space, useReducedMotion } from '@/theme';

import { GoogleLiveMap } from './GoogleLiveMap';
import { LeafletMap } from './LeafletMap';
import type { LeafletMapProps } from './LeafletMap.types';
import type { MapPin } from './mapHtml';
import { huddle, inBox, spread, type Box } from './thin';

export type LiveSpot = Omit<MapPin, 'count'>;

/** From this close every place can be reached: a pin with no room beside it for others counts them. */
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
  onView,
  waiting = null,
  says = null,
  onPinPress,
  onStack,
  ...map
}: Omit<LeafletMapProps, 'pins' | 'me' | 'focus' | 'onZoom' | 'still'> & {
  /** Best first. */
  spots: readonly LiveSpot[];
  /** The pixels each pin keeps to itself. */
  room: { w: number; h: number };
  /** What becomes of a place with no room yet: left out, a small dot, or a pin like any other. */
  rest?: 'hide' | 'dots' | 'same';
  google?: boolean;
  /** What is on it, for the line that says how many are drawn. */
  what?: string;
  captionTop?: number;
  /** What is on screen now, so more can be fetched for it. */
  onView?: (zoom: number, box: Box) => void;
  /** A pin that stands for several places was pressed. Without it, only the first can be opened. */
  onStack?: (ids: string[]) => void;
  /** Said while there is more to come: how much, or that it is loading. */
  waiting?: string | null;
  /** Said instead of how many places there are. */
  says?: string | null;
  me?: LeafletMapProps['me'];
  /** Goes there, once for each new object. */
  focus?: LeafletMapProps['focus'];
}) {
  const [zoom, setZoom] = useState(11);
  const [box, setBox] = useState<Box | null>(null);
  const still = useReducedMotion();
  const { selected } = map;
  // Where pins can count what they stand for, nothing is moved from where it is.
  const apart = useMemo(() => (rest === 'hide' ? spots : spread(spots)), [spots, rest]);
  const { pins, stacks } = useMemo(() => {
    const must = (s: LiveSpot) => !!(s.person || s.tip || s.liked || s.id === selected);
    const near = zoom >= CLOSE ? { w: 26, h: 26 } : room;
    // A page of pins either side is ready for a small move; the rest of the island can wait.
    const y = box ? box.north - box.south : 0;
    const x = box ? box.east - box.west : 0;
    const wide = box && zoom >= 14 && { south: box.south - y, north: box.north + y, west: box.west - x, east: box.east + x }; // prettier-ignore
    const about = wide ? apart.filter((s) => must(s) || inBox(s, wide)) : apart;
    const drawn = huddle(about, zoom, near, must);
    const kept = new Set(drawn.map((h) => h.spot));
    const close = rest === 'hide' && zoom >= CLOSE;
    const stacks = new Map(drawn.flatMap((h) => (close && h.others.length ? [[h.spot.id, [h.spot, ...h.others].map((s) => s.id)] as const] : []))); // prettier-ignore
    const pins: MapPin[] = about
      .filter((s) => rest !== 'hide' || kept.has(s))
      .map((s) => ({
        ...s,
        count: 0,
        ...(stacks.has(s.id) ? { stack: stacks.get(s.id)!.length } : {}),
        ...(kept.has(s) || rest === 'same' ? {} : { small: true, tag: undefined }),
      }))
      .sort((a, b) => rank(b, selected) - rank(a, selected));
    return { pins, stacks };
  }, [apart, zoom, box, room, rest, selected]);
  const here = (p: { lat: number; lng: number; person?: boolean }) =>
    !p.person && (!box || inBox(p, box));
  const all = apart.filter(here).length;
  const shown = pins.filter((p) => !p.small && here(p)).reduce((n, p) => n + (p.stack ?? 1), 0);
  const props = {
    ...map,
    pins,
    onPinPress: (id: string) => {
      const many = stacks.get(id);
      if (many && onStack) onStack(many);
      else onPinPress?.(id);
    },
    me: map.me ?? null,
    focus: map.focus ?? null,
    still,
    onZoom: (z: number, b?: Box) => {
      setZoom(z);
      if (!b) return;
      setBox(b);
      onView?.(z, b);
    },
  };
  return (
    <View style={styles.fill}>
      {google ? <GoogleLiveMap {...props} /> : <LeafletMap {...props} />}
      {apart.length ? (
        <View pointerEvents="none" style={[styles.caption, { top: captionTop }]}>
          <Text variant="caption" tone="white" style={styles.bold}>
            {says
              ? says
              : waiting
                ? `${shown} shown. ${waiting}`
                : shown < all
                  ? `${shown} of ${all} ${what}. Zoom in for more`
                  : all
                    ? `All ${all} ${what} here`
                    : `No ${what} here`}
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
    backgroundColor: palette.signalDeep,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
  },
  bold: { fontWeight: '600' },
});

/** Who gets room for a name first. */
const rank = (p: MapPin, selected: string | null) =>
  p.id === selected ? 4 : p.person ? 3 : p.tip ? 2 : p.liked ? 1 : 0;
