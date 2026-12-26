import { aiPlanner, clock12, thingsToBring, worthKnowing } from '@kaki/shared';
import { useMemo, type ReactNode } from 'react';

import type { HangoutPerson, HangoutStop } from '@/features/plans/HangoutPlan';
import { RouteMap } from '@/features/plans/RouteMap';
import type { PlaceRef } from '@/lib/backend';
import { useForecast, usePeopleSay, useRoutes } from '@/lib/queries';
import { googlePlaceUrl, openExternalUrl } from '@/lib/share';

import { costOf } from './draftPage';
import { dayMonth, lengthText, PlanPage } from './PlanPage';
import type { PageLeg, PageStop } from './types';

const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => {
  const t = Math.max(0, Math.min(m, 23 * 60 + 59));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

type Props = {
  planId: string;
  title: string;
  /** YYYY-MM-DD, Singapore. */
  date: string;
  today: string;
  stops: readonly HangoutStop[];
  people: readonly HangoutPerson[];
  /** The viewer is one of `people`, so they are not counted as a friend. */
  viewerIn: boolean;
  /** Where the plan stands, under the header. */
  notice?: ReactNode;
  onOpenStop: (stop: HangoutStop) => void;
  actions: ReactNode;
  children?: ReactNode;
};

/** A saved plan on the same page as a draft: same order, same calm (ADR-064). */
export function SavedPlanPage(p: Props) {
  const { date, today, stops, people } = p;
  const ids = useMemo(() => stops.map((s, i) => `${s.id}-${i}`), [stops]);
  const pinned = useMemo(
    () =>
      stops.flatMap((s, i) =>
        s.lat != null && s.lng != null
          ? [
              {
                id: `${s.id}-${i}`,
                name: s.name,
                lat: s.lat,
                lng: s.lng,
                leaveAt: hhmm(minutesOf(s.start) + s.durationMinutes),
              },
            ]
          : [],
      ),
    [stops],
  );
  const routes = useRoutes(date, pinned);
  const refs = useMemo(
    () =>
      stops.flatMap((s): PlaceRef[] => {
        if (s.placeId) return [{ placeId: s.placeId }];
        return s.googlePlaceId ? [{ googlePlaceId: s.googlePlaceId }] : [];
      }),
    [stops],
  );
  const say = usePeopleSay(refs);
  const past = date < today;
  const forecast = useForecast(past ? null : date).data ?? null;

  const pageStops = stops.map((s, i): PageStop => ({
    id: ids[i]!,
    name: s.name,
    type: s.type ?? 'Stop',
    category: (s.about?.category ?? (s.food ? 'restaurant' : 'other')) as PageStop['category'],
    start: s.start,
    minutes: s.durationMinutes,
    line: s.googlePlaceId && !s.address ? 'Tap to see its name and address on Google Maps' : null,
    address: s.address ?? s.area,
    cost: costOf(s.cost),
    photoUrl: s.photoUrl,
    photoRepresentative: s.photoRepresentative,
    credit: null,
    lat: s.lat,
    lng: s.lng,
  }));

  const legs = ids.slice(1).flatMap((toId, n): PageLeg[] => {
    const from = ids[n]!;
    const leg = routes.data?.find((l) => l.fromId === from && l.toId === toId);
    const a = pinned.find((x) => x.id === from);
    const b = pinned.find((x) => x.id === toId);
    if (leg) {
      const ends = a && b ? { from: a, to: b } : null;
      return [{ toId, text: aiPlanner.legLine(leg), leg, ends }];
    }
    // A gap is only a gap: how long the journey takes comes from the routing service.
    const gap = stops[n]!.gapToNextMinutes;
    return gap
      ? [{ toId, text: `${lengthText(gap)} until the next stop`, leg: null, ends: null }]
      : [];
  });

  const context = stops.map((s, i) => ({
    id: ids[i]!,
    name: s.name,
    start: s.start,
    end: hhmm(minutesOf(s.start) + s.durationMinutes),
    kind: s.about?.kind ?? null,
    title: s.activity ?? s.type ?? null,
    category: s.about?.category ?? null,
    tags: s.about?.tags ?? [],
    indoor: s.about?.indoor ?? null,
    say: say.data?.get(s.placeId ?? s.googlePlaceId ?? '') ?? [],
  }));

  const first = stops[0];
  const last = stops.at(-1);
  const priced = stops.filter((s) => s.cost);
  const least = priced.reduce((n, s) => n + s.cost!.min, 0);
  const when = [dayMonth(date)];
  if (first && last)
    when.push(
      `${clock12(first.start)} to ${clock12(hhmm(minutesOf(last.start) + last.durationMinutes))}`,
    );
  if (priced.length)
    when.push(
      `from $${least} each${priced.length < stops.length ? ', where we know the price' : ''}`,
    );

  return (
    <PlanPage
      title={p.title}
      when={when.join(' · ')}
      people={people}
      friends={Math.max(0, people.length - (p.viewerIn ? 1 : 0))}
      notice={p.notice}
      map={
        pinned.length ? (
          <RouteMap small stops={pinned} legs={routes.data ?? []} loading={routes.isLoading} />
        ) : null
      }
      stops={pageStops}
      legs={legs}
      onStop={(id) => {
        const s = stops[ids.indexOf(id)];
        if (!s) return;
        if (s.googlePlaceId) openExternalUrl(googlePlaceUrl(s.googlePlaceId, s.name));
        else p.onOpenStop(s);
      }}
      stopHint="Opens this place"
      worth={past ? [] : worthKnowing({ date, today, stops: context, forecast })}
      bring={past ? [] : thingsToBring({ date, stops: context, forecast })}
      bringKey={p.planId}
      actions={p.actions}
    >
      {p.children}
    </PlanPage>
  );
}
