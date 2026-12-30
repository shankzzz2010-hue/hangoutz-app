import { huddle, inBox, pixelAt, spread, squares, thin } from './thin';

const spots = Array.from({ length: 400 }, (_, i) => ({
  id: i,
  lat: 1.25 + ((i * 37) % 101) / 500,
  lng: 103.7 + ((i * 61) % 103) / 343,
}));
const room = { w: 100, h: 50 };

test('zooming in shows more and zooming out shows less', () => {
  const n = [11, 12, 13, 14, 16].map((z) => thin(spots, z, room).length);
  expect([...n].sort((a, b) => a - b)).toEqual(n);
  expect(n[0]).toBeLessThan(60);
  expect(n[4]).toBeGreaterThan(300);
});

test('no two pins share the same room, and the best one wins', () => {
  const kept = thin(spots, 12, room);
  expect(kept[0]!.id).toBe(0);
  const at = kept.map((k) => pixelAt(k, 12));
  at.forEach((a, i) =>
    at
      .slice(i + 1)
      .forEach((b) =>
        expect(Math.abs(a.x - b.x) >= room.w || Math.abs(a.y - b.y) >= room.h).toBe(true),
      ),
  );
});

test('what must be there always is', () => {
  const last = spots[399]!;
  expect(thin(spots, 11, room, (s) => s === last)).toContain(last);
});

test('places in one building come apart when you look closely', () => {
  const mall = Array.from({ length: 5 }, (_, id) => ({ id, lat: 1.3331, lng: 103.7431 }));
  const apart = spread(mall);
  expect(apart[0]).toBe(mall[0]);
  expect(thin(apart, 19, { w: 30, h: 30 })).toHaveLength(5);
  // Still the same building: nobody is sent down the road.
  apart.forEach((p) => expect(Math.abs(p.lat - 1.3331)).toBeLessThan(0.0003));
});

test('the squares cover the screen once, a handful at a time', () => {
  for (const zoom of [14, 15, 16, 17, 19]) {
    const w = (1366 * 360) / (256 * 2 ** zoom);
    const box = { south: 1.29, west: 103.82, north: 1.29 + w / 2, east: 103.82 + w };
    const all = squares(box, zoom);
    expect(all.length).toBeLessThanOrEqual(12);
    for (const p of [
      { lat: box.south, lng: box.west },
      { lat: box.north - 1e-6, lng: box.east - 1e-6 },
    ])
      expect(all.filter((s) => inBox(p, s))).toHaveLength(1);
  }
});

test('a shop in a big mall is never drawn streets away from it', () => {
  const mall = Array.from({ length: 300 }, (_, id) => ({ id, lat: 1.3331, lng: 103.7431 }));
  for (const s of spread(mall))
    expect(Math.hypot(s.lat - 1.3331, s.lng - 103.7431) * 111_000).toBeLessThan(60);
});

test('close in, every place is under some pin', () => {
  const mall = Array.from({ length: 120 }, (_, id) => ({ id, lat: 1.3331, lng: 103.7431 }));
  const all = [...mall, ...spots.map((s) => ({ ...s, id: s.id + 1000 }))];
  const drawn = huddle(all, 18, { w: 26, h: 26 });
  expect(new Set(drawn.flatMap((h) => [h.spot.id, ...h.others.map((o) => o.id)])).size).toBe(all.length); // prettier-ignore
  expect(drawn.find((h) => h.spot.id === 0)!.others).toHaveLength(119);
});
