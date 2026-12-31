import { aiPlanner, haversineMetres } from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import type { LiveSpot } from '@/features/map/LiveMap';
import type { MapMeet, MapPath } from '@/features/map/mapHtml';
import { backend, isDemo } from '@/lib/backend';

import { curveTo, PEOPLE, type Starter } from './MeetMap';

const at_ = (now: number) => new Date(now + 8 * 3_600_000).toISOString();

/**
 * Everyone on Explore's map (ADR-101): where each sets off from, their lines coming together once,
 * and each person's way to the place that is open. Starts are in this page's memory only.
 */
export function usePeopleOnMap(
  from: readonly Starter[],
  to: { id: string; lat: number; lng: number } | null,
  asking: boolean,
) {
  const { status } = useAuth();
  const key = JSON.stringify(from);
  const group = from.length > 1;
  const [now] = useState(() => at_(Date.now()));
  const pins = useMemo<LiveSpot[]>(
    () =>
      (JSON.parse(key) as Starter[]).map((p, i) => ({
        id: `from-${i}`,
        lat: p.lat,
        lng: p.lng,
        label: `${p.name} sets off from here`,
        person: true,
        glyph: p.name.slice(0, 1).toUpperCase(),
        tag: p.name,
        color: PEOPLE[i % PEOPLE.length]!,
      })),
    [key],
  );
  const meet = useMemo<MapMeet | null>(() => {
    const ps = JSON.parse(key) as Starter[];
    const m = aiPlanner.middleOf(ps);
    if (!m || m.km < 0.3) return null;
    const near = aiPlanner.nearStationName(m);
    return {
      at: { lat: m.lat, lng: m.lng },
      km: m.km,
      label: near ? `The middle, near ${near}` : 'The middle',
      points: ps.map((p, i) => ({ lat: p.lat, lng: p.lng, color: PEOPLE[i % PEOPLE.length]!, path: curveTo(p, m) })), // prettier-ignore
    };
  }, [key]);
  const [met, setMet] = useState<string | null>(null);
  const meeting = !!meet && met !== key && !asking;
  useEffect(() => {
    if (!meeting) return;
    const t = setTimeout(() => setMet(key), 9000);
    return () => clearTimeout(t);
  }, [meeting, key]);
  const live = !isDemo && (status === 'ready' || status === 'guest');
  const routes = useQuery({
    queryKey: ['pick-ways', now.slice(0, 10), now.slice(11, 16), to?.id, key],
    queryFn: () =>
      backend.aiPlanner.fan(
        now.slice(0, 10),
        { id: 'to', lat: to!.lat, lng: to!.lng, leaveAt: now.slice(11, 16) },
        from.map((p, i) => ({ id: `from-${i}`, lat: p.lat, lng: p.lng, leaveAt: now.slice(11, 16) })), // prettier-ignore
      ),
    enabled: !!to && from.length > 0 && live && !meeting,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
  });
  const trips = useMemo(() => {
    if (!to) return [];
    return (JSON.parse(key) as Starter[]).map((p, i) => {
      const leg = routes.data?.[i];
      const points = (leg?.segments ?? []).flatMap((s) => (s.path ? aiPlanner.decodePath(s.path) : [])); // prettier-ignore
      const real = points.length > 1;
      return { name: p.name, color: PEOPLE[i % PEOPLE.length]!, real, minutes: real ? leg!.minutes : aiPlanner.tripMinutes(p, to), points: real ? points : ([[p.lat, p.lng], [to.lat, to.lng]] as [number, number][]) }; // prettier-ignore
    });
    // The place is known by its id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, to?.id, routes.data]);
  const paths = useMemo<MapPath[]>(
    () => trips.map((t) => ({ points: t.points, color: t.color, guess: !t.real })),
    [trips],
  );
  /** How fair a place is: the usual trip and the longest one, half each. */
  const fair = useMemo(() => {
    const ps = JSON.parse(key) as Starter[];
    return (c: { lat: number; lng: number }) => {
      const each = ps.map((p) => haversineMetres(p, c));
      return each.length ? (each.reduce((a, b) => a + b, 0) / each.length + Math.max(...each)) / 2 : 0; // prettier-ignore
    };
  }, [key]);
  return { group, pins, meet, meeting, onMet: () => setMet(key), trips, paths, fair, finding: routes.isFetching }; // prettier-ignore
}
