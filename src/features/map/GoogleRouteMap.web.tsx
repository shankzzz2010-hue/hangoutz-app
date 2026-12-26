import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/primitives/Text';
import { palette, space } from '@/theme';

import type { LeafletMapProps } from './LeafletMap.types';

/**
 * The browser map key: limited in Google Cloud to the Maps JavaScript API and to the two Hangoutz
 * domains. Never the server key, which stays in Supabase.
 */
const KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '';
export const GOOGLE_MAP_READY = KEY.length > 0;

type LatLng = { lat: number; lng: number };
type Px = { x: number; y: number };
type GMap = {
  fitBounds: (
    b: Bounds,
    pad?: number | { top: number; right: number; bottom: number; left: number },
  ) => void;
  getZoom: () => number;
  getProjection: () => { fromLatLngToPoint: (p: unknown) => Px } | undefined;
  addListener: (e: string, f: () => void) => void;
};
type Bounds = { extend: (p: LatLng) => void };
type Overlay = {
  setMap: (m: GMap | null) => void;
  addListener: (e: string, f: () => void) => void;
};
type Maps = {
  Map: new (el: unknown, o: object) => GMap;
  LatLngBounds: new () => Bounds;
  LatLng: new (lat: number, lng: number) => unknown;
  Point: new (x: number, y: number) => unknown;
  Marker: new (o: object) => Overlay;
  Polyline: new (o: object) => Overlay;
  SymbolPath: { CIRCLE: number };
};
type W = Window & {
  google?: { maps: Maps };
  __hangoutzMap?: () => void;
  gm_authFailure?: () => void;
};

/**
 * Which pin names fit: under the pin, or above it, or left out. Never over another pin or name.
 * `at` is each pin's place in pixels, where the tip of the pin is.
 */
function roomForNames(at: readonly Px[], names: readonly (string | undefined)[]) {
  type Box = { l: number; r: number; t: number; b: number };
  const taken: Box[] = at.map((p) => ({ l: p.x - 14, r: p.x + 14, t: p.y - 42, b: p.y }));
  return names.map((name, i) => {
    const p = at[i];
    if (!name || !p) return null;
    const text = name.length > 20 ? `${name.slice(0, 19).trimEnd()}…` : name;
    const half = text.length * 3.4 + 4;
    for (const dy of [10, -52]) {
      const box = { l: p.x - half, r: p.x + half, t: p.y + dy - 8, b: p.y + dy + 8 };
      if (taken.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t)) continue;
      taken.push(box);
      return { text, dy };
    }
    return null;
  });
}

let loading: Promise<Maps> | null = null;
function loadMaps(): Promise<Maps> {
  const w = window as W;
  if (w.google?.maps) return Promise.resolve(w.google.maps);
  loading ??= new Promise((resolve, reject) => {
    w.__hangoutzMap = () => resolve(w.google!.maps);
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&loading=async&callback=__hangoutzMap&region=SG`;
    s.onerror = () => {
      loading = null;
      reject(new Error('Google Maps did not load'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Google's own map with the same pins and route paths as the timeline. */
export function GoogleRouteMap({
  pins,
  lines = [],
  onPinPress,
  style,
  controls = true,
  fallback,
}: LeafletMapProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  const press = useRef(onPinPress);
  useEffect(() => {
    press.current = onPinPress;
  });
  useEffect(() => {
    let live = true;
    const drawn: Overlay[] = [];
    // Google calls this when it refuses the key or the site.
    (window as W).gm_authFailure = () => live && setFailed(true);
    loadMaps().then(
      (g) => {
        if (!live || !box.current) return;
        const map = new g.Map(box.current, {
          center: { lat: 1.3521, lng: 103.8198 },
          zoom: 12,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          disableDefaultUI: !controls,
        });
        const b = new g.LatLngBounds();
        for (const l of lines) {
          const path = l.points.map(([lat, lng]) => ({ lat, lng }));
          path.forEach((p) => b.extend(p));
          drawn.push(
            new g.Polyline({
              map,
              path,
              strokeColor: l.color,
              strokeWeight: 5,
              strokeOpacity: l.dotted ? 0 : 1,
              ...(l.dotted
                ? {
                    icons: [
                      {
                        icon: {
                          path: g.SymbolPath.CIRCLE,
                          scale: 2.5,
                          fillColor: l.color,
                          fillOpacity: 1,
                          strokeOpacity: 0,
                        },
                        offset: '0',
                        repeat: '10px',
                      },
                    ],
                  }
                : {}),
            }),
          );
        }
        for (const p of pins) {
          const m = new g.Marker({
            map,
            position: { lat: p.lat, lng: p.lng },
            title: p.label,
            label: p.number != null ? String(p.number) : (p.glyph ?? ''),
          });
          m.addListener('click', () => press.current(p.id));
          b.extend({ lat: p.lat, lng: p.lng });
          drawn.push(m);
        }
        let names: Overlay[] = [];
        map.addListener('idle', () => {
          const pr = map.getProjection();
          if (!live || !pr) return;
          names.forEach((o) => o.setMap(null));
          names = [];
          const scale = 2 ** map.getZoom();
          const at = pins.map((p) => {
            const q = pr.fromLatLngToPoint(new g.LatLng(p.lat, p.lng));
            return { x: q.x * scale, y: q.y * scale };
          });
          roomForNames(
            at,
            pins.map((p) => p.tag),
          ).forEach((n, i) => {
            if (!n) return;
            const m = new g.Marker({
              map,
              position: { lat: pins[i]!.lat, lng: pins[i]!.lng },
              clickable: false,
              icon: {
                path: g.SymbolPath.CIRCLE,
                scale: 0.1,
                strokeOpacity: 0,
                fillOpacity: 0,
                labelOrigin: new g.Point(0, n.dy * 10),
              },
              label: { text: n.text, fontSize: '12px', fontWeight: '600', color: palette.ink },
            });
            names.push(m);
            drawn.push(m);
          });
        });
        if (pins.length) {
          // The small map has a "View route" button across its top.
          const side = 32;
          map.fitBounds(b, controls ? side : { top: 64, right: side, bottom: 28, left: side });
        }
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      drawn.forEach((o) => o.setMap(null));
    };
  }, [pins, lines, controls]);
  if (failed && fallback) return fallback;
  return failed ? (
    <Text variant="caption" style={styles.failed}>
      The map could not load. The stops and links below still work.
    </Text>
  ) : (
    <View style={[styles.map, style]}>
      <div
        ref={box}
        aria-label="Google map of the plan"
        style={{ width: '100%', height: '100%' }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: palette.paper2 },
  failed: { padding: space.lg },
});
