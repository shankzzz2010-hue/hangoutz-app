import { aiPlanner } from '@kaki/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { backend } from '@/lib/backend';

import { isTown, lookUp, useDraft } from './draftStore';

/** Where each person sets off from, and whether everybody has been looked up yet. In memory only. */
export function useStarts(start: { lat: number; lng: number } | null, typing: boolean) {
  const others = useDraft((s) => s.others);
  const typed = useDraft((s) => s.from).trim();
  const known = [
    // Said after the plan was made: looked up here, so the nearest places can come first.
    ...(!start && isTown(typed) ? [{ name: 'You', area: typed }] : []),
    ...others
      .map((o, i) => ({ name: o.name.trim() || `Friend ${i + 1}`, area: o.area.trim() }))
      .filter((o) => isTown(o.area)),
  ];
  const q = useQuery({
    queryKey: ['pick-from', known],
    queryFn: () =>
      Promise.all(
        known.map(async (o) => {
          const at = await aiPlanner.resolveStart(
            lookUp(o.area),
            async (t) =>
              (await backend.locations.search(t).catch(() => [])).map((h) => ({
                ...h,
                postalCode: h.postalCode ?? null,
              })),
            new Date().toISOString(),
          );
          return at ? { name: o.name, lat: at.lat, lng: at.lng } : null;
        }),
      ),
    // Not on every letter: once they are done typing.
    enabled: known.length > 0 && !typing,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
  });
  const from = [
    ...(start ? [{ name: 'You', lat: start.lat, lng: start.lng }] : []),
    ...(known.length ? (q.data ?? []) : []).filter((x): x is NonNullable<typeof x> => !!x),
  ];
  return { from, looking: known.length > 0 && (q.isPending || q.isPlaceholderData) };
}
export const useFrom = (start: { lat: number; lng: number } | null, typing: boolean) =>
  useStarts(start, typing).from;
