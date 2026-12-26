import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { MapLine, MapPin } from './mapHtml';

export type LeafletMapProps = {
  pins: MapPin[];
  selected: string | null;
  /** Fly here when it changes (a new object each time you want to move). */
  focus: { lat: number; lng: number; zoom?: number } | null;
  me: { lat: number; lng: number } | null;
  onPinPress: (id: string) => void;
  /** Set it to let a tap on the map drop a pin there. */
  onDrop?: (at: { lat: number; lng: number }) => void;
  /** Change this to zoom the map to fit all pins (once they have loaded). */
  fitKey?: string;
  /** Real route paths to draw under the pins (walking dotted, bus and MRT solid). */
  lines?: MapLine[];
  /** Pixels from the top for the zoom buttons, to clear controls drawn over the map. */
  controlsTop?: number;
  /** False hides the zoom buttons. */
  controls?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Google map only: shown instead when Google Maps cannot load. */
  fallback?: ReactNode;
};
