// GENERATED from packages/shared/src/types.ts by scripts/sync-functions-shared.mjs. Do not edit.
import type { PlaceCategory, PlaceTag, PriceBand } from './constants.ts';

/** The public slice of a place that cards and the web vote page render. */
export type PlaceSummary = {
  id: string;
  name: string;
  category: PlaceCategory;
  area: string;
  /** e.g. 'EW23' */
  nearestMrtCode?: string | null;
  /** e.g. 'Clementi' */
  nearestMrtName?: string | null;
  walkMinutes?: number | null;
  priceBand: PriceBand;
  /** False when nobody has told us: then the band above is a placeholder, never shown. */
  priceKnown?: boolean;
  tags: readonly PlaceTag[];
  /** Public URL (already resolved from Supabase Storage) or null. */
  photoUrl?: string | null;
  /** A 640px copy for cards; falls back to photoUrl when missing or broken. */
  photoThumbUrl?: string | null;
  /** The photo shows the kind of place, not this exact place (labelled in the UI). */
  photoRepresentative?: boolean;
};

/** A friend as shown in overlap stacks. Never includes email or other private fields. */
export type FriendSummary = {
  id: string;
  displayName: string;
  avatarUrl?: string | null;
};

export type VoteTally = { yes: number; maybe: number; no: number };

/** An MRT station. `code` is the primary code (e.g. 'EW24' for Jurong East). */
export type MrtStation = {
  code: string;
  name: string;
  /** Line groups, e.g. ['EW', 'NS']. Branches CG/CE are grouped under EW/CC. */
  lines: readonly string[];
  lat: number;
  lng: number;
};
