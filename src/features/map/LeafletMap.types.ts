import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { MapBox, MapLine, MapMeet, MapPad, MapPath, MapPin } from './mapHtml';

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
  /** With `fitKey`: show all of these, leaving `pad` clear. */
  fitTo?: readonly { lat: number; lng: number }[];
  pad?: MapPad;
  /** Called with the zoom when it changes, so the pins can be chosen for it. */
  onZoom?: (zoom: number, box?: MapBox) => void;
  /** A tap on the map itself, not on a pin. */
  onBlank?: () => void;
  /** One way there for each person, drawn as a glowing line of their colour. */
  paths?: MapPath[];
  /** Plays once for the same people, then marks the middle. */
  meet?: MapMeet | null;
  /** The meeting has played, or was not going to. */
  onMet?: () => void;
  /** No movement: Reduce Motion is on. */
  still?: boolean;
  /** Pixels to lift the map's credits, clear of what is drawn over its foot. */
  foot?: number;
  /** Night colours whatever the app is in. */
  night?: boolean;
  /** Pixels from the top for the zoom buttons, to clear controls drawn over the map. */
  controlsTop?: number;
  /** False hides the zoom buttons. */
  controls?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Google map only: shown instead when Google Maps cannot load. */
  fallback?: ReactNode;
};
