/**
 * Singapore planning areas (URA Master Plan 2019): decoding the bundled outline and finding which
 * area a point falls in. Used to draw the basemap under the tiles and to check that listings sit
 * where they say they are.
 */
import { PLANNING_AREAS } from './planningAreas.ts';

export type Ring = [lng: number, lat: number][];
export type DecodedArea = { name: string; region: string; rings: Ring[] };

const decodeRing = (s: string): Ring =>
  s.split(' ').map((pair) => {
    const [x, y] = pair.split(',');
    return [Number(x), Number(y)];
  });

let cache: DecodedArea[] | null = null;
export function planningAreas(): DecodedArea[] {
  cache ??= PLANNING_AREAS.map((a) => ({ ...a, rings: a.rings.map(decodeRing) }));
  return cache;
}

/** Ray casting; even-odd across all rings, so holes and islands both work. */
function inside(lng: number, lat: number, rings: Ring[]): boolean {
  let hit = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i]!;
      const [xj, yj] = r[j]!;
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}

/** The planning area a point is in, or null at sea / outside Singapore. */
export function planningAreaAt(lat: number, lng: number): DecodedArea | null {
  return planningAreas().find((a) => inside(lng, lat, a.rings)) ?? null;
}

const REGION_KEYS = {
  Central: 'central',
  East: 'east',
  North: 'north',
  'North-East': 'north-east',
  West: 'west',
} as const;

/** The area and region a pin is saved with. */
export function placeArea(lat: number, lng: number) {
  const a = planningAreaAt(lat, lng);
  return a
    ? {
        area: a.name.replace(/\b\w+/g, (w) => w[0]! + w.slice(1).toLowerCase()),
        region: REGION_KEYS[a.region as keyof typeof REGION_KEYS] ?? 'central',
      }
    : null;
}

/** A label position: the middle of the area's largest ring's bounding box, nudged inside. */
export function labelPoint(a: DecodedArea): { lat: number; lng: number } {
  const ring = [...a.rings].sort((x, y) => y.length - x.length)[0]!;
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const c = {
    lng: (Math.min(...xs) + Math.max(...xs)) / 2,
    lat: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
  if (inside(c.lng, c.lat, [ring])) return c;
  // Fall back to the average of the ring's points, which is inside for most shapes.
  return {
    lng: xs.reduce((s, x) => s + x, 0) / xs.length,
    lat: ys.reduce((s, y) => s + y, 0) / ys.length,
  };
}
