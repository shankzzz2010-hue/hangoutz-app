import { aiPlanner } from '@kaki/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { squares, type Box } from '@/features/map/thin';
import { backend, type Place } from '@/lib/backend';

/** How far in to be before the open data is asked for: further out there is no room to draw it. */
export const OPEN_FROM = 14;

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const GROWN_NAME = /\b(night ?club|casino|strip club|ktv lounge|hostess|vape)\b/i;
const GROWN_KIND = /^(bar|pub|night_?club|dance_club|casino|cocktail_bar|wine_bar|lounge_bar|lounge|hookah_bar|beer_garden|beer_bar|brewery|liquor_store|vape_store|massage|adult_entertainment(_store)?|strip_club|erotic_massage)$/; // prettier-ignore

/** What the open data adds to our own list: nothing we hold already, and nothing for adults only. */
export function mayShow(found: readonly Place[], ours: readonly Place[]): Place[] {
  const ids = new Set(ours.map((p) => p.id));
  const named = new Map<string, Place[]>();
  for (const p of ours) named.set(plain(p.name), [...(named.get(plain(p.name)) ?? []), p]);
  return found.filter((p) => {
    if (ids.has(p.id)) return false;
    if (GROWN_NAME.test(p.name) || (p.openKinds ?? []).some((k) => GROWN_KIND.test(k)))
      return false;
    return !(named.get(plain(p.name)) ?? []).some(
      (o) => Math.abs(o.lat - p.lat) < 0.003 && Math.abs(o.lng - p.lng) < 0.003,
    );
  });
}

/**
 * The rest of the 37,000 open places, a square of the map at a time (ADR-081). Each square is asked
 * for once and kept while the app is open. A square is never smaller than about half a kilometre.
 */
export function useOpenOnMap(on: boolean) {
  const cache = useQueryClient();
  const [view, setView] = useState<{ zoom: number; box: Box } | null>(null);
  const near = on && !!view && view.zoom >= OPEN_FROM;
  const wanted = useMemo(() => (near ? squares(view.box, view.zoom) : []), [near, view]);
  const keys = wanted.map((b) => [b.south, b.west, b.north].map((n) => n.toFixed(3)).join());
  const q = useQuery({
    queryKey: ['open-map', keys.join('|')],
    queryFn: async () => {
      const got = await Promise.all(
        wanted.map((b, i) =>
          cache.fetchQuery({
            queryKey: ['open-square', keys[i]],
            queryFn: () => backend.places.openIn(b),
            staleTime: 30 * 60_000,
          }),
        ),
      );
      return got.flat();
    },
    enabled: near,
    staleTime: 30 * 60_000,
    placeholderData: keepPreviousData,
  });
  return {
    found: near ? q.data : undefined,
    near,
    loading: near && q.isFetching,
    onView: (zoom: number, box: Box) => setView({ zoom, box }),
  };
}

/** Said on the way in: the open places less the couple of thousand Explore already lists. */
export const REST = `${Math.floor((aiPlanner.OPEN_PLACES_COUNT - 2000) / 1000)},000+`;
