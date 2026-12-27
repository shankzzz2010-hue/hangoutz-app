import type { LeafletMapProps } from './LeafletMap.types';

/** Phones have no Google map yet (it needs a native key). */
export function GoogleLiveMap(_: LeafletMapProps) {
  return null;
}
