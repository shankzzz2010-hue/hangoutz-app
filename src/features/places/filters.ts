import { TAG_LABELS, opensLate, type PlaceCategory } from '@kaki/shared';
import { create } from 'zustand';

import { CATEGORY_LABEL } from '@/components/categoryIcon';
import type { Place } from '@/lib/backend';

/**
 * Discover/Map filters (spec 8.2). Small UI state, so Zustand: the Discover and Map tabs
 * share one set of filters, and switching tabs keeps them.
 */
export const VIBES = [
  { value: 'under_10', label: 'Under $10' },
  { value: 'free', label: 'Free' },
  { value: 'rainy_day', label: 'Rainy day' },
  { value: 'open_late', label: 'Open late' },
  { value: 'supper', label: 'Supper' },
  { value: 'hidden_gem', label: 'Hidden gem' },
  { value: 'hawker', label: 'Hawker' },
] as const;
export type Vibe = (typeof VIBES)[number]['value'];

export type Filters = {
  /** Free-text search: name, area, category, tags, MRT. */
  query: string;
  vibes: Vibe[];
  categories: PlaceCategory[];
  areas: string[];
  mrt: string[];
};

type FilterStore = Filters & {
  set: (patch: Partial<Filters>) => void;
  clear: () => void;
};

const EMPTY: Filters = { query: '', vibes: [], categories: [], areas: [], mrt: [] };

export const useFilters = create<FilterStore>((set) => ({
  ...EMPTY,
  set: (patch) => set(patch),
  clear: () => set(EMPTY),
}));

export function activeFilterCount(f: Filters): number {
  return (
    (f.query.trim() ? 1 : 0) + f.vibes.length + f.categories.length + f.areas.length + f.mrt.length
  );
}

/**
 * Each vibe is a tag, plus the structured data that implies it, so places are found even
 * when an editor forgot a tag (a free museum without the `free` tag is still free).
 */
export function matchesVibe(p: Place, v: Vibe): boolean {
  switch (v) {
    case 'under_10':
      return p.priceBand <= 1 || p.tags.includes('under_10');
    case 'free':
      return p.priceBand === 0 || p.tags.includes('free');
    case 'rainy_day':
      return p.indoor || p.tags.includes('rainy_day');
    case 'open_late':
      return opensLate(p.openingHours);
    case 'supper':
      return p.tags.includes('supper') || opensLate(p.openingHours);
    case 'hawker':
      return p.category === 'hawker' || p.tags.includes('hawker');
    default:
      return p.tags.includes(v);
  }
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]/g, ' ');

/** Every word of the query must appear somewhere in the place's searchable text. */
export function matchesQuery(p: Place, query: string): boolean {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = norm(
    [
      p.name,
      p.area,
      p.address,
      CATEGORY_LABEL[p.category],
      ...p.tags.map((t) => TAG_LABELS[t]),
      p.nearestMrtCode ?? '',
      p.nearestMrtName ?? '',
      p.description,
    ].join(' '),
  );
  return words.every((w) => hay.includes(w));
}

/**
 * All selected vibes must match; within categories any one may match. Areas and MRT stations
 * are one "where" list: a place matches if it is in any chosen area or near any chosen station.
 */
export function applyFilters(places: readonly Place[], f: Filters): Place[] {
  return places.filter(
    (p) =>
      matchesQuery(p, f.query) &&
      f.vibes.every((v) => matchesVibe(p, v)) &&
      (f.categories.length === 0 || f.categories.includes(p.category)) &&
      matchesWhere(p, f),
  );
}

function matchesWhere(p: Place, f: Filters): boolean {
  if (f.areas.length === 0 && f.mrt.length === 0) return true;
  return f.areas.includes(p.area) || (p.nearestMrtCode != null && f.mrt.includes(p.nearestMrtCode));
}
