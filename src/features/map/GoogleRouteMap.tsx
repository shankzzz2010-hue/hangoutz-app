import type { LeafletMapProps } from './LeafletMap.types';

/** Phones have no Google map yet (it needs a native key): the plan shows its list and links. */
export const GOOGLE_MAP_READY = false;
export function GoogleRouteMap(_: LeafletMapProps) {
  return null;
}
