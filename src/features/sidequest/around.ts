import { aiPlanner, haversineMetres } from '@kaki/shared';

import type { OpenRow } from '@/lib/backend/openPlaces';

/** What somebody can walk into for half an hour: no gyms, schools, temples or grocers. */
const WALK_IN =
  /cafe|coffee|tea_room|dessert|gelato|ice_cream|bakery|restaurant|food_court|book|vinyl|music_and_dvd|second_hand|antique|flea_market|art_gallery|museum|arcade|hobby|toy|comic|video_game|gift_shop|pen_store|camera|park|garden|beach|monument|street_art|market|record|board|sculpture|waterfall|pier|lighthouse/;
const NOT = /international_|fast_food|grocery/;
const MOST = 260;

/** The open places round one place, closest first: on the device, before the slow part. */
export function nearRows(
  rows: readonly OpenRow[],
  at: { lat: number; lng: number },
  metres = 2200,
) {
  const d = metres / 111_000;
  return rows
    .flatMap((r) => {
      if (Math.abs(r.lat - at.lat) > d || Math.abs(r.lng - at.lng) > d) return [];
      if (!aiPlanner.stillThere(r) || !r.kinds.some((k) => WALK_IN.test(k)) || r.kinds.some((k) => NOT.test(k))) return []; // prettier-ignore
      return [{ r, m: haversineMetres(at, r) }];
    })
    .sort((a, b) => a.m - b.m)
    .slice(0, MOST)
    .map((x) => x.r);
}
