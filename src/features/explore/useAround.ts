import { haversineMetres, NEAR_YOU_M } from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';

import { loadOpenPlaces } from '@/features/aiplanner/device';
import { squares } from '@/features/map/thin';
import { backend, type Place } from '@/lib/backend';
import { openToPlace } from '@/lib/backend/openPlaces';

/** Enough to look through, and light enough to sort on an old phone. */
const MOST = 500;
const NOTHING: Place[] = [];

/**
 * Every open place within walking or a short ride of a point, nearest first. Around a town's middle
 * the database is asked. Around someone's own spot it never is: that is found on the device, in the
 * list of the surest 13,000 the app downloads whole, so where they are leaves with nobody.
 */
export function useAround(
  at: { lat: number; lng: number } | null,
  own: boolean,
): Place[] | undefined {
  const q = useQuery({
    // An exact spot is not kept as a key any longer than the page needs it.
    queryKey: ['around', own, at?.lat, at?.lng],
    queryFn: async () => {
      const d = NEAR_YOU_M / 111_000;
      const box = { south: at!.lat - d, north: at!.lat + d, west: at!.lng - d, east: at!.lng + d };
      const all = own
        ? ((await loadOpenPlaces()) ?? [])
            .filter(
              (r) => r.lat > box.south && r.lat < box.north && r.lng > box.west && r.lng < box.east,
            )
            .map(openToPlace)
        : (await Promise.all(squares(box, 14).map((b) => backend.places.openIn(b)))).flat();
      return all
        .map((p) => ({ p, m: haversineMetres(at!, p) }))
        .filter((x) => x.m <= NEAR_YOU_M)
        .sort((a, b) => a.m - b.m)
        .slice(0, MOST)
        .map((x) => x.p);
    },
    enabled: !!at,
    staleTime: 30 * 60_000,
    gcTime: own ? 0 : 30 * 60_000,
  });
  // A list that did not load is an empty one, so nothing waits for it for ever.
  return at ? (q.data ?? (q.isError ? NOTHING : undefined)) : undefined;
}
