// GENERATED from packages/shared/src/geo.ts by scripts/sync-functions-shared.mjs. Do not edit.
import type { MrtStation } from './types.ts';

const EARTH_RADIUS_M = 6_371_000;
/** Spec section 11: walk minutes = haversine distance / 80 m per minute, rounded up. */
export const WALK_METRES_PER_MINUTE = 80;

export type LatLng = { lat: number; lng: number };

/** Great-circle distance in metres. */
export function haversineMetres(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function walkMinutes(metres: number): number {
  return Math.max(1, Math.ceil(metres / WALK_METRES_PER_MINUTE));
}

export type NearestStation = { station: MrtStation; metres: number; walkMinutes: number };

/** Closest station by straight-line distance. Returns null for an empty list. */
export function nearestStation(
  point: LatLng,
  stations: readonly MrtStation[],
): NearestStation | null {
  let best: NearestStation | null = null;
  for (const station of stations) {
    const metres = haversineMetres(point, station);
    if (!best || metres < best.metres) best = { station, metres, walkMinutes: 0 };
  }
  if (best) best.walkMinutes = walkMinutes(best.metres);
  return best;
}

/** Move a point by metres east (dx) and north (dy). Used to place SAMPLE rows near a station. */
export function offsetMetres(p: LatLng, dx: number, dy: number): LatLng {
  const lat = p.lat + dy / 111_320;
  const lng = p.lng + dx / (111_320 * Math.cos((p.lat * Math.PI) / 180));
  return { lat, lng };
}

/** Singapore's bounding box, generously padded: rejects swapped lat/lng and typos. */
export function isInSingapore(p: LatLng): boolean {
  return p.lat > 1.15 && p.lat < 1.48 && p.lng > 103.59 && p.lng < 104.1;
}
