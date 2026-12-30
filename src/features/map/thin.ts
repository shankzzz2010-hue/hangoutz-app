/** Which pins fit at this zoom (ADR-080): the best ones first, and more of them the closer you look. */
type Spot = { lat: number; lng: number };

/** Where a point is drawn, in pixels, on any web map at this zoom. */
export function pixelAt(p: Spot, zoom: number) {
  const size = 256 * 2 ** zoom;
  const s = Math.sin((p.lat * Math.PI) / 180);
  return {
    x: ((p.lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size,
  };
}

/**
 * Keeps a spot only when no better one is already drawn in the room it needs. `spots` come best
 * first. It looks at the whole map, not just what is on screen, so moving it never swaps pins.
 */
export function thin<T extends Spot>(
  spots: readonly T[],
  zoom: number,
  room: { w: number; h: number },
  must: (t: T) => boolean = () => false,
): T[] {
  return huddle(spots, zoom, room, must).map((h) => h.spot);
}

/** The same, and with each pin drawn the places it stands for: the ones that had no room beside it. */
export function huddle<T extends Spot>(
  spots: readonly T[],
  zoom: number,
  room: { w: number; h: number },
  must: (t: T) => boolean = () => false,
): { spot: T; others: T[] }[] {
  const cells = new Map<string, { x: number; y: number; t: T }[]>();
  const kept = new Map<T, T[]>();
  const put = (t: T, always: boolean) => {
    const p = pixelAt(t, zoom);
    const cx = Math.floor(p.x / room.w);
    const cy = Math.floor(p.y / room.h);
    if (!always)
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const o of cells.get(`${cx + dx},${cy + dy}`) ?? [])
            if (Math.abs(o.x - p.x) < room.w && Math.abs(o.y - p.y) < room.h)
              return void kept.get(o.t)!.push(t);
    const key = `${cx},${cy}`;
    cells.set(key, [...(cells.get(key) ?? []), { ...p, t }]);
    kept.set(t, []);
  };
  for (const t of spots) if (must(t)) put(t, true);
  for (const t of spots) if (!kept.has(t)) put(t, false);
  return spots.flatMap((t) => (kept.has(t) ? [{ spot: t, others: kept.get(t)! }] : []));
}

export type Box = { south: number; west: number; north: number; east: number };

/** The size of a square at a zoom, in degrees: a few of them cover a screen. */
const squareAt = (zoom: number) => 0.08 / 2 ** Math.max(0, Math.min(4, Math.floor(zoom) - 14));

/** The squares of the map that a screen touches. They only change when an edge is crossed. */
export function squares(box: Box, zoom: number): Box[] {
  const s = squareAt(zoom);
  const out: Box[] = [];
  for (let y = Math.floor(box.south / s - 1e-9); y * s < box.north; y++)
    for (let x = Math.floor(box.west / s - 1e-9); x * s < box.east; x++)
      out.push({ south: y * s, west: x * s, north: (y + 1) * s, east: (x + 1) * s });
  return out;
}
export const inBox = (p: Spot, b: Box) =>
  p.lat >= b.south && p.lat < b.north && p.lng >= b.west && p.lng < b.east;

/**
 * Places in one building share a pin's place: the others go in small rings round the first, never
 * more than about 50 m from it, or a shop in a mall would be drawn streets away (ADR-095).
 */
const RINGS = 3;
export function spread<T extends Spot>(spots: readonly T[]): T[] {
  const at = new Map<string, number>();
  return spots.map((t) => {
    const key = `${t.lat.toFixed(4)},${t.lng.toFixed(4)}`;
    const n = at.get(key) ?? 0;
    at.set(key, n + 1);
    if (!n) return t;
    const ring = 1 + (Math.floor((n - 1) / 6) % RINGS);
    const turn = ((n - 1) % 6) * (Math.PI / 3) + Math.floor((n - 1) / 6) * 0.4;
    return {
      ...t,
      lat: t.lat + Math.sin(turn) * 0.00016 * ring,
      lng: t.lng + Math.cos(turn) * 0.00016 * ring,
    };
  });
}
