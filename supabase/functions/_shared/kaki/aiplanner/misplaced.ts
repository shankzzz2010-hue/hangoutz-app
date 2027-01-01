// GENERATED from packages/shared/src/aiplanner/misplaced.ts by scripts/sync-functions-shared.mjs. Do not edit.
/** Well-known spots the open data has also dropped somewhere else entirely. */
const BOUNDS: readonly (readonly [name: RegExp, right: (lat: number, lng: number) => boolean])[] = [
  [/\b(sentosa|palawan beach|siloso|tanjong beach)\b/i, (lat) => lat < 1.27],
  [/\beast coast park\b/i, (_, lng) => lng > 103.87],
  [/\bgardens by the bay\b|\bmarina barrage\b/i, (lat, lng) => lat < 1.3 && lng > 103.84],
  [/\bwest coast park\b/i, (_, lng) => lng < 103.79],
  [/\bpasir ris (town )?(park|beach)\b/i, (_, lng) => lng > 103.92],
  [/^singapore zoo\b/i, (lat) => lat > 1.39],
  [/\bpunggol (beach|point|jetty|waterway park)\b/i, (lat) => lat > 1.39],
];
/** Open data only: a Google place's coordinates are never tested like this (ADR-063). */
export const misplaced = (c: {
  name: string;
  openData?: boolean;
  lat?: number | null;
  lng?: number | null;
}): boolean =>
  !!c.openData && c.lat != null && c.lng != null && BOUNDS.some(([n, ok]) => n.test(c.name) && !ok(c.lat!, c.lng!)); // prettier-ignore
