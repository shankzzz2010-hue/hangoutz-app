// Web only: the one place Google's map script is loaded.
/**
 * The browser map key: limited in Google Cloud to the Maps JavaScript API and to the two Hangoutz
 * domains. Never the server key, which stays in Supabase.
 */
const KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '';
export const GOOGLE_MAP_READY = KEY.length > 0;

export type LatLng = { lat: number; lng: number };
export type Px = { x: number; y: number };
export type GMap = {
  fitBounds: (
    b: Bounds,
    pad?: number | { top: number; right: number; bottom: number; left: number },
  ) => void;
  getZoom: () => number;
  getProjection: () => { fromLatLngToPoint: (p: unknown) => Px } | undefined;
  addListener: (e: string, f: () => void) => void;
};
type Bounds = { extend: (p: LatLng) => void };
export type Overlay = {
  setMap: (m: GMap | null) => void;
  addListener: (e: string, f: () => void) => void;
};
export type Maps = {
  Map: new (el: unknown, o: object) => GMap;
  LatLngBounds: new () => Bounds;
  LatLng: new (lat: number, lng: number) => unknown;
  Point: new (x: number, y: number) => unknown;
  Marker: new (o: object) => Overlay;
  Polyline: new (o: object) => Overlay;
  SymbolPath: { CIRCLE: number };
  importLibrary: (name: 'streetView') => Promise<{
    StreetViewService: new () => {
      getPanorama: (o: object) => Promise<{
        data: {
          imageDate?: string;
          location?: { pano: string; latLng?: { lat: () => number; lng: () => number } | null };
        };
      }>;
    };
  }>;
};
type W = Window & {
  google?: { maps: Maps };
  __hangoutzMap?: () => void;
  gm_authFailure?: () => void;
};

let loading: Promise<Maps> | null = null;
/** The script, loaded once for every Google map in the app. */
export function loadMaps(): Promise<Maps> {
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
