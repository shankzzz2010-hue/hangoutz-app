// GENERATED from packages/shared/src/aiplanner/known.ts by scripts/sync-functions-shared.mjs. Do not edit.
/** known: an area no official list has ("Dempsey"), found because our own places give it as their address. */
import { areaSearch } from './areas.ts';
import type { Geocoder } from './resolve.ts';
import type { RetrieveSources } from './retrieve.ts';
import { distanceKm } from './time.ts';

const ENOUGH = 5;
/** Places with that address further apart than this are a word, not an area. */
const ACROSS_KM = 1.5;
const GENERIC =
  /^(the|road|street|avenue|lane|drive|singapore|north|south|east|west|central|plaza|cent(re|er)|park|hill|building|block|point|city|gardens?|square|tower|malls?|market|people|place|house|level|unit)$/;
const middle = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

/** The same geocoder, which also knows such areas when the map has no answer. */
export const withKnownAreas =
  (geocode: Geocoder, open: RetrieveSources['open']): Geocoder =>
  async (q) => {
    const hits = await geocode(q).catch(() => []);
    const name = q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); // prettier-ignore
    const words = name.split(' ');
    if (hits.length || !open || words.length > 3 || /\d/.test(name) || areaSearch(q)) return hits;
    if (!words.some((w) => w.length > 3 && !GENERIC.test(w))) return hits;
    const said = new RegExp(`\\b${name}\\b`, 'i');
    const there =
      (await open({ lat: 1.3521, lng: 103.8198, radiusM: 25_000, kind: 'activity', street: name, limit: 200 }).catch(() => [])) // prettier-ignore
        .filter((c) => said.test(c.address ?? ''));
    if (there.length < ENOUGH) return hits;
    const at = { lat: middle(there.map((c) => c.lat)), lng: middle(there.map((c) => c.lng)) };
    const close = there.filter((c) => distanceKm(at, c) <= ACROSS_KM).length;
    if (close < ENOUGH || close < there.length * 0.6) return hits;
    return [{ name: q, address: q, ...at, postalCode: null, area: true }];
  };

/** Where a name is, for a whole plan. */
export const placer = (deps: { geocode: Geocoder; open?: RetrieveSources['open'] }): Geocoder =>
  withKnownAreas(deps.geocode, deps.open ?? null);
