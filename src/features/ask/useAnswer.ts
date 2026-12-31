import {
  ACTIVITY_BY_KEY,
  aiPlanner,
  fitsAsk,
  haversineMetres,
  isCheap,
  isOver,
  laneFor,
  moodIn,
  neverCloses,
  sidequestDeal,
  seededRandom,
  EMPTY_EXPLORE_FILTERS,
  wishOf,
  type Ask,
  type Spot,
  type Where,
} from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { loadOpenPlaces } from '@/features/aiplanner/device';
import { useExplore, type ExploreJudged } from '@/features/explore/useExplore';
import { backend } from '@/lib/backend';
import { openToPlace } from '@/lib/backend/openPlaces';

import { moodRows } from './moodRows';

const NO_SPOTS: Spot<ExploreJudged>[] = [];
type Point = { lat: number; lng: number };

/** What the switches need to know about a card. */
export const whereOf = (j: ExploreJudged): Where => {
  const { card } = j;
  const p = card.item.kind === 'place' ? card.item.place : null;
  return {
    name: card.name,
    address: p?.address ?? null,
    kinds: card.kinds ?? (card.placeKind ? [card.placeKind] : []),
    indoor: p?.weather ? p.weather !== 'outdoor' : (p?.indoor ?? null),
    costBand: card.costBand,
    openData: card.openData,
  };
};

/**
 * What somebody meant, on the device first. Only wording our own lists cannot place is sent to be
 * read, without names, addresses or numbers, and all that comes back is activities from our own list.
 */
export function useReading(want: string) {
  const own = useMemo(() => aiPlanner.readVibe(want), [want]);
  const care = aiPlanner.needsCare(want);
  const send = !care && want.length > 2 && !/\d{4,}/.test(want) && (own.how === 'none' || !!own.loose); // prettier-ignore
  const ai = useQuery({
    queryKey: ['read-vibe', want.toLowerCase()],
    queryFn: async () => (await backend.aiPlanner.vibes([want.slice(0, aiPlanner.MAX_VIBE)]))[0] ?? null, // prettier-ignore
    enabled: send,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
  });
  const read = useMemo<aiPlanner.VibeRead>(
    () => (send && ai.data?.length ? { activities: ai.data, took: want, how: 'ai' } : own),
    [send, ai.data, own, want],
  );
  return { read, care, reading: send && ai.isPending };
}

export type Answer = ReturnType<typeof useAnswer>;
/**
 * The answer to one question (ADR-100), the same for Explore and Sidequests: every place we hold is
 * looked through on the device, held to the switches, and put in order by match and distance. Nothing
 * it does not know is ever filled in.
 */
export function useAnswer(
  ask: Ask,
  opts: {
    /** Where to be near. Null: anywhere in Singapore. */
    at: Point | null;
    from?: readonly Point[];
    /** Look at their interests at all. */
    mine: boolean;
    batches?: number;
    seed?: number;
    had?: ReadonlySet<string>;
    /** Left out before anything is chosen: too far for the time they have. Keep it the same function. */
    only?: (j: ExploreJudged) => boolean;
  },
) {
  const { at, from, mine, batches = 6, seed = 1, had, only } = opts;
  const { read, care, reading } = useReading(ask.want);
  const said = aiPlanner.nameIn(ask.want, read);
  const x = useExplore('you', EMPTY_EXPLORE_FILTERS, read.activities, said, at, true);
  // A feeling is looked for in every place on the device, not only near the activities it suggests.
  const felt = useMemo(() => !!moodIn(read), [read]);
  const rows = useQuery({
    queryKey: ['open-rows'],
    queryFn: async () => (await loadOpenPlaces()) ?? [],
    enabled: felt,
    staleTime: Infinity,
  });
  const ready = !care && !reading && !x.pending && !x.looking && !x.finding && (!felt || !rows.isPending); // prettier-ignore
  const { alsoHere, everything: known } = x;
  const everything = useMemo(() => {
    if (!ready || !felt || !rows.data) return known;
    const have = new Set(known.map((j) => j.card.key));
    return [...known, ...alsoHere(moodRows(rows.data, read).map(openToPlace), true).filter((j) => !have.has(j.card.key))]; // prettier-ignore
  }, [ready, felt, rows.data, read, known, alsoHere]);
  const wanted = useMemo(() => read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []), [read]); // prettier-ignore
  const startsKey = JSON.stringify(from ?? []);
  const dealt = useMemo(() => {
    if (!ready || ask.events) return null;
    const fit = everything.filter(
      (j) => fitsAsk(whereOf(j), ask) && (!only || j.card.lat == null || only(j)),
    );
    // Those we know or expect to cost little, when there are any to speak of.
    const low = ask.cheap ? fit.filter((j) => isCheap(whereOf(j))) : fit;
    const deal = (all: readonly ExploreJudged[]) =>
      sidequestDeal<ExploreJudged>(all, {
        wanted,
        mine,
        said,
        how: read.how,
        loose: read.loose,
        feels: read.feels,
        cheap: false,
        reach: ask.reach,
        from,
        today: x.today,
        had: had ?? new Set(),
        at,
        batches,
        random: seededRandom(seed),
      });
    const cheap = ask.cheap ? deal(low) : null;
    const enough = cheap && !cheap.none && cheap.spots.filter((s) => !s.similar).length >= 3;
    return { ...(enough ? cheap : deal(fit)), priced: !ask.cheap || !!enough };
    // A heart does not move the cards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, ask, at, startsKey, mine, batches, seed, wanted, said, only]);
  /** Things on, about the same wish. */
  const events = useMemo(() => {
    const wish = wishOf(said || ask.want);
    if (!ready || (!ask.want && !ask.days && !ask.events)) return [];
    return x.everything
      .filter(({ card: c }) => {
        if (c.kind !== 'event' || isOver(c, x.today)) return false;
        if (ask.days && !(c.startsOn && c.startsOn <= ask.days.to && (c.endsOn ?? c.startsOn) >= ask.days.from)) return false; // prettier-ignore
        if (!ask.want) return true;
        if (wish) return wish.fit(c.name) >= 0.85;
        return (
          read.how !== 'feeling' &&
          read.how !== 'thing' &&
          wanted.some((a) => laneFor(a, c)?.also === false)
        );
      })
      .slice(0, 12);
  }, [ready, ask, x.everything, x.today, wanted, read.how, said]);
  /** To them; for a group, the longest trip anybody has. */
  const metres = (j: ExploreJudged) => {
    if (j.card.lat == null || j.card.lng == null) return null;
    const p = { lat: j.card.lat, lng: j.card.lng };
    if (from && from.length > 1) return Math.max(...from.map((f) => haversineMetres(f, p)));
    return at ? haversineMetres(at, p) : null;
  };
  // In the small hours, what says it never shuts comes before what may have.
  const spots = useMemo(() => {
    const all = dealt?.spots ?? NO_SPOTS;
    const up = (s: Spot<ExploreJudged>) => !s.similar && neverCloses(s.judged.card.name);
    return ask.late ? [...all.filter(up), ...all.filter((s) => !up(s))] : all;
  }, [dealt, ask.late]);
  return {
    x,
    read,
    wanted,
    care,
    ready,
    spots,
    total: dealt?.total ?? 0,
    /** How many come at a time. */
    size: dealt?.size ?? 50,
    none: dealt?.none ?? false,
    /** The right sort of shop, but nothing says it has the very thing. */
    might: dealt?.might ?? false,
    /** They asked for cheap and we could tell. */
    priced: dealt?.priced ?? true,
    events,
    metres,
  };
}
