/**
 * Place rows as PostgREST returns them, and their mapping to `Place`. Shared by the Supabase
 * backend and the demo's snapshot of real places (demoContent.json).
 */
import {
  aiPlanner,
  inferPlaceWeather,
  NICHE_BY_KEY,
  suggestKind,
  type Weather,
  type OpeningHours,
  type PlaceCategory,
  type PlaceTag,
  type PriceBand,
} from '@kaki/shared';

import { FEATURES } from '@/lib/features';

import type { Place, PlacePhoto } from './types';

/** Which of our stock photos show is a switch; people's own uploads always do. */
export const photoShown = (
  path: string | null | undefined,
  representative: boolean | null | undefined,
): path is string => {
  if (!path) return false;
  if (!/^(commons|placeholders)\//.test(path) || FEATURES.stockPhotos === 'all') return true;
  // Unknown counts as a stand-in: only a photo we know is of this place gets through.
  return (
    FEATURES.stockPhotos === 'exact' && path.startsWith('commons/') && representative === false
  );
};

/**
 * Put right here until migration 20270120000001 is applied: the address search had found the
 * cathedral's childcare centre in Jurong West. Pin from Overture Maps, address from the cathedral.
 */
const MOVED: Readonly<Record<string, Partial<PlaceRow>>> = {
  'st-andrew-s-cathedral': { lat: 1.29236, lng: 103.85223, address: '11 St Andrew’s Road Singapore 178959', area: 'Downtown Core', nearest_mrt: 'EW13', walk_minutes: 2 }, // prettier-ignore
};

export type PlaceRow = {
  id: string;
  name: string;
  slug: string;
  category: PlaceCategory;
  description: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  nearest_mrt: string | null;
  walk_minutes: number | null;
  price_band: PriceBand;
  tags: PlaceTag[];
  indoor: boolean;
  opening_hours: OpeningHours | null;
  photo_path: string | null;
  photo_credit: string | null;
  photo_source_url: string | null;
  photo_representative: boolean | null;
  created_at: string;
  /** Absent until migration 20261223000003 is applied. */
  kind?: string | null;
  website?: string | null;
  /** Absent until migration 20261224000001 is applied. */
  weather?: Weather | null;
  /** Absent until migration 20270104000001 is applied. */
  niche?: string | null;
  price_known?: boolean;
  source?: string;
};

/** `storageBase` is the project's public storage URL: `<project>/storage/v1/object/public`. */
export function placeFromRow(
  r: PlaceRow,
  storageBase: string,
  stationName: (code: string) => string | null,
): Place {
  // Representative photos (the kind of place, not this one) are shown again, always labelled
  // "Representative photo" (founder request 2026-12-18, ADR-057, reversing ADR-054's hiding).
  const shown = photoShown(r.photo_path, r.photo_representative) ? r.photo_path : null;
  const photoUrl = shown ? `${storageBase}/place-photos/${shown}` : null;
  r = MOVED[r.slug] ? { ...r, ...MOVED[r.slug] } : r;
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    category: r.category,
    description:
      (r.source === 'overture' && r.niche && NICHE_BY_KEY.get(r.niche)?.line) || r.description,
    address: aiPlanner.whereabouts(r.address, r.area, r),
    area: r.area,
    lat: r.lat,
    lng: r.lng,
    nearestMrtCode: r.nearest_mrt,
    nearestMrtName: r.nearest_mrt ? stationName(r.nearest_mrt) : null,
    walkMinutes: r.walk_minutes,
    priceBand: r.price_band,
    tags: r.tags,
    indoor: r.indoor,
    openingHours: r.opening_hours,
    photoUrl,
    // Curated photos (commons/...) have a 640px card copy at thumbs/<path> (ADR-046).
    photoThumbUrl: shown?.startsWith('commons/')
      ? `${storageBase}/place-photos/thumbs/${shown}`
      : null,
    photoCredit: shown ? r.photo_credit : null,
    photoSourceUrl: shown ? r.photo_source_url : null,
    photoRepresentative: !!shown && r.photo_representative === true,
    // The stored kind is the truth; until a place has one, the same rules the catalogue was
    // classified with suggest it (ADR-052).
    kind:
      (r.source === 'overture' && r.niche && NICHE_BY_KEY.get(r.niche)?.kind) ||
      (r.kind ??
        suggestKind({
          name: r.name,
          description: r.description,
          category: r.category,
          tags: r.tags,
        })),
    website: r.website ?? null,
    // Before migration 20261224000001 the column is absent: use the same rules as its backfill.
    weather:
      r.weather !== undefined
        ? r.weather
        : inferPlaceWeather({ indoor: r.indoor, kind: r.kind ?? null }),
    createdAt: r.created_at,
    niche: r.niche ?? null,
    priceKnown: r.price_known !== false,
    openData: r.source === 'overture',
  };
}

/** The photo a place already has, as a one-photo gallery. */
export function fallbackPhotos(p: Place | null): PlacePhoto[] {
  return p?.photoUrl
    ? [
        {
          id: `${p.id}-photo`,
          url: p.photoUrl,
          thumbUrl: p.photoThumbUrl,
          credit: p.photoCredit,
          sourceUrl: p.photoSourceUrl,
          representative: p.photoRepresentative,
        },
      ]
    : [];
}
