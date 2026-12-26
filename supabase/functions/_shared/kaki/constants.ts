// GENERATED from packages/shared/src/constants.ts by scripts/sync-functions-shared.mjs. Do not edit.
/** Place categories, mirrored by the `places.category` CHECK constraint. */
export const PLACE_CATEGORIES = [
  'cafe',
  'hawker',
  'restaurant',
  'dessert',
  'workshop',
  'outdoor',
  'museum',
  'sport',
  'shopping',
  'event',
  'other',
] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

/** Singapore-flavour tags: one `tags text[]` column, one filter UI. */
export const PLACE_TAGS = [
  'under_10',
  'free',
  'rainy_day',
  'supper',
  'near_campus',
  'hawker',
  'hidden_gem',
  'public_holiday',
] as const;
export type PlaceTag = (typeof PLACE_TAGS)[number];

/** Human labels for filter chips. */
export const TAG_LABELS: Record<PlaceTag, string> = {
  under_10: 'Under $10',
  free: 'Free',
  rainy_day: 'Rainy day',
  supper: 'Supper',
  near_campus: 'Near campus',
  hawker: 'Hawker',
  hidden_gem: 'Hidden gem',
  public_holiday: 'Public holiday',
};

/** 0 = free, 1 = $0-10, 2 = $10-25, 3 = $25-50, 4 = $50-75, 5 = $75+ (migration 20261220000001). */
export type PriceBand = 0 | 1 | 2 | 3 | 4 | 5;
export const PRICE_BANDS = [0, 1, 2, 3, 4, 5] as const;

const BAND_LABELS = ['Free', '$0 – $10', '$10 – $25', '$25 – $50', '$50 – $75', '$75+'] as const;
export function priceBandLabel(band: PriceBand): string {
  return BAND_LABELS[band];
}

/** Vote values, mirrored by the `votes.value` CHECK constraint. */
export const VOTE = { no: -1, maybe: 0, yes: 1 } as const;
export type VoteValue = (typeof VOTE)[keyof typeof VOTE];

/** Launch region: West Singapore. */
export const WEST_AREAS = [
  'Jurong East',
  'Jurong West',
  'Clementi',
  'Bukit Batok',
  'Bukit Panjang',
  'Choa Chu Kang',
  'Boon Lay',
  'Pioneer',
  'Dover',
  'Buona Vista',
  'one-north',
  'West Coast',
] as const;
export type WestArea = (typeof WEST_AREAS)[number];
