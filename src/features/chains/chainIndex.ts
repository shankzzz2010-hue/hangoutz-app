import { branchCount, branchesOf, chainKey, haversineMetres } from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { loadOpenPlaces } from '@/features/aiplanner/device';
import { mayShow } from '@/features/explore/openOnMap';
import type { Place } from '@/lib/backend';
import { openToPlace, type OpenRow } from '@/lib/backend/openPlaces';
import { usePlaces } from '@/lib/queries';

let asked: Promise<Map<string, OpenRow[]>> | null = null;
/** Every open place that belongs to a business with branches, by business. Sorted out once, here. */
function chainRows(): Promise<Map<string, OpenRow[]>> {
  asked ??= loadOpenPlaces().then((rows) => {
    const by = new Map<string, OpenRow[]>();
    if (!rows) asked = null;
    for (const r of rows ?? []) {
      if (r.category === 'park' || branchCount(r.name) < 2) continue;
      const k = chainKey(r.name);
      const had = by.get(k);
      if (had) had.push(r);
      else by.set(k, [r]);
    }
    return by;
  });
  return asked;
}

export type At = { lat: number; lng: number } | null;
const NONE: ReadonlyMap<string, Place[]> = new Map();

/**
 * Every branch of these businesses, closest first (ADR-111). Worked out on the device, so where
 * someone is leaves with nobody.
 */
export function useBranches(keys: readonly string[], at: At, on = true) {
  const wanted = on && keys.length > 0;
  const rows = useQuery({
    queryKey: ['chain-rows'],
    queryFn: chainRows,
    enabled: wanted,
    staleTime: Infinity,
  });
  const ours = usePlaces().data;
  const list = keys.join();
  const lat = at?.lat;
  const lng = at?.lng;
  const branches = useMemo(() => {
    if (!wanted || !rows.data || !ours) return NONE;
    const own = new Map<string, Place[]>();
    for (const p of ours) {
      const k = branchCount(p.name) > 1 ? chainKey(p.name) : '';
      if (k) own.set(k, [...(own.get(k) ?? []), p]);
    }
    return new Map(
      list.split(',').map((k) => {
        const all = branchesOf([...(own.get(k) ?? []), ...mayShow((rows.data.get(k) ?? []).map(openToPlace), ours)]); // prettier-ignore
        if (lat == null || lng == null) return [k, all.sort((a, b) => a.area.localeCompare(b.area))]; // prettier-ignore
        const far = new Map(all.map((p) => [p, haversineMetres({ lat, lng }, p)]));
        return [k, all.sort((a, b) => far.get(a)! - far.get(b)!)];
      }),
    );
  }, [wanted, rows.data, ours, list, lat, lng]);
  return { branches, loading: wanted && (rows.isPending || !ours), failed: rows.data?.size === 0 };
}
