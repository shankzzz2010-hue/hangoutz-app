import {
  ACTIVITY_BY_KEY,
  aiPlanner,
  fitsAsk,
  haversineMetres,
  isCheap,
  isOver,
  laneFor,
  moodIn,
  isOpenAt,
  neverCloses,
  openFor,
  type OpenWhen,
  sidequestDeal,
  seededRandom,
  EMPTY_EXPLORE_FILTERS,
  wishOf,
  type Ask,
  type Spot,
  type Where,
  properWords,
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
const ANY_FOOD =
  /^(?:any |some |good |cheap )?(?:food|eats?|something to eat|(?:some)?where to eat|places? to eat|makan|supper|dinner|lunch|breakfast|brunch|meals?|(?:i'?m |im )?hungry|restaurants?|late night (?:food|eats?|supper))$/i;
/** By its real hours, or a name that says it never shuts. Null when nobody knows. */
const openThen = (j: ExploreJudged, when: OpenWhen): boolean | null =>
  openFor(j.card.item.kind === 'place' ? j.card.item.place.openingHours : null, when, new Date()) ??
  (neverCloses(j.card.name) ? true : null);

export function useAnswer(
  heard: Ask,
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
  // "GV" is Golden Village, and "Shaw" the cinemas.
  const ask = useMemo(() => ({ ...heard, want: properWords(heard.want) }), [heard]);
  const { at, from, mine, batches = 6, seed = 1, had, only } = opts;
  const { read, care, reading } = useReading(ask.want);
  const said = aiPlanner.nameIn(ask.want, read);
  const x = useExplore('you', EMPTY_EXPLORE_FILTERS, read.activities, said, at, true);
  // A feeling is looked for in every place on the device, not only near the activities it suggests.
  const felt = useMemo(() => !!moodIn(read), [read]);
  // "Food open now" is any food whose hours say so, not only the kinds people search for.
  const hungry = ask.open != null && ANY_FOOD.test(ask.want.trim());
  const rows = useQuery({
    queryKey: ['open-rows'],
    queryFn: async () => (await loadOpenPlaces()) ?? [],
    enabled: felt || hungry,
    staleTime: Infinity,
  });
  const ready = !care && !reading && !x.pending && !x.looking && !x.finding && (!(felt || hungry) || !rows.isPending); // prettier-ignore
  const { alsoHere, everything: known } = x;
  const everything = useMemo(() => {
    if (!ready || !felt || !rows.data) return known;
    const have = new Set(known.map((j) => j.card.key));
    return [...known, ...alsoHere(moodRows(rows.data, read).map(openToPlace), true).filter((j) => !have.has(j.card.key))]; // prettier-ignore
  }, [ready, felt, rows.data, read, known, alsoHere]);
  /** Food known to be open then, closest first; without a place, one of each chain before a second. */
  const openFood = useMemo(() => {
    if (!ready || !hungry || !rows.data) return NO_SPOTS;
    const places = rows.data
      .filter((r) => /^(restaurant|cafe|food_court)$/.test(r.category) && aiPlanner.stillThere(r))
      .map(openToPlace)
      .filter((p) => openFor(p.openingHours, ask.open!, new Date()) || neverCloses(p.name));
    const seen = new Map<string, number>();
    const turn = new Map(
      places.map((p) => {
        const chain = p.name.toLowerCase().split(/[^a-z0-9']+/).slice(0, 1).join(' '); // prettier-ignore
        seen.set(chain, (seen.get(chain) ?? 0) + 1);
        return [p.id, seen.get(chain)!];
      }),
    );
    const far = (j: ExploreJudged) => (at && j.card.lat != null && j.card.lng != null ? haversineMetres(at, { lat: j.card.lat, lng: j.card.lng }) : 0); // prettier-ignore
    const nth = (j: ExploreJudged) => (j.card.item.kind === 'place' ? (turn.get(j.card.item.place.id) ?? 9) : 9); // prettier-ignore
    return alsoHere(places, true)
      .sort((a, b) => far(a) - far(b) || nth(a) - nth(b))
      .map((judged): Spot<ExploreJudged> => ({ judged, why: null, similar: false }));
  }, [ready, hungry, rows.data, alsoHere, ask.open, at]);
  const wanted = useMemo(() => read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []), [read]); // prettier-ignore
  const startsKey = JSON.stringify(from ?? []);
  const dealt = useMemo(() => {
    if (!ready || ask.events) return null;
    /** With everything they said, and then, when that leaves nobody, with less and less of it. */
    const keep = (o: { time: boolean; how: boolean }) =>
      everything.filter(
        (j) => (!o.how || fitsAsk(whereOf(j), ask)) && (!o.time || !only || j.card.lat == null || only(j)) && (ask.open == null || openThen(j, ask.open) !== false), // prettier-ignore
      );
    const fit = keep({ time: true, how: true });
    // Those we know or expect to cost little, when there are any to speak of.
    const low = ask.cheap ? fit.filter((j) => isCheap(whereOf(j))) : fit;
    // Known to be open then first, closest first among them, and after those what nobody knows.
    const deal = (all: readonly ExploreJudged[]) => {
      const when = ask.open;
      const yes = when == null ? [] : all.filter((j) => openThen(j, when));
      if (!yes.length) return dealOut(all);
      const a = dealOut(yes);
      const b = dealOut(all.filter((j) => !openThen(j, when!)));
      const real = (s: Spot<ExploreJudged>) => !s.similar;
      return {
        ...a,
        none: a.none && b.none,
        might: a.might && b.might,
        size: Math.max(a.size, b.size),
        total: a.total + b.total,
        spots: [...a.spots.filter(real), ...b.spots.filter(real), ...[...a.spots, ...b.spots].filter((s) => s.similar)], // prettier-ignore
      };
    };
    const dealOut = (all: readonly ExploreJudged[], anything = false) =>
      sidequestDeal<ExploreJudged>(all, {
        wanted: anything ? [] : wanted,
        mine,
        said: anything ? null : said,
        how: anything ? 'none' : read.how,
        loose: read.loose,
        feels: anything ? undefined : read.feels,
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
    const got = enough ? cheap : deal(fit);
    const has = (d: typeof got) => d.spots.some((s) => !s.similar);
    const priced = !ask.cheap || !!enough;
    if (has(got)) return { ...got, priced, stretched: null };
    // There is always something to show (founder, ADR-107), and it says what gave way.
    const late = only ? deal(keep({ time: false, how: true })) : null;
    if (late && has(late)) return { ...late, priced, stretched: 'time' as const };
    const loose = deal(keep({ time: false, how: false }));
    if (has(loose)) return { ...loose, priced: !ask.cheap, stretched: 'how' as const };
    if (got.spots.length || loose.spots.length) return { ...(got.spots.length ? got : loose), priced, stretched: null }; // prettier-ignore
    const any = dealOut(everything, true);
    return { ...any, none: true, priced: true, stretched: null, spots: any.spots.map((s) => ({ ...s, similar: true })) }; // prettier-ignore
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
  const spots = useMemo(() => {
    const all = dealt?.spots ?? NO_SPOTS;
    if (ask.open == null) return all;
    const had = new Set(openFood.map((s) => s.judged.card.key));
    const fits = openFood.filter((s) => fitsAsk(whereOf(s.judged), ask) && (!only || only(s.judged))); // prettier-ignore
    const rest = all.filter((s) => !had.has(s.judged.card.key));
    // On a public holiday the usual hours are only a hint: likely open before not known, likely shut last.
    const likely = (s: Spot<ExploreJudged>) => {
      const p = s.judged.card.item.kind === 'place' ? s.judged.card.item.place : null;
      if (s.similar || openThen(s.judged, ask.open!)) return s.similar ? 3 : 0;
      const usual = ask.open === 'now' ? isOpenAt(p?.openingHours, new Date()) : null;
      return usual === null ? 2 : usual ? 1 : 4;
    };
    return [...fits, ...rest.sort((a, b) => likely(a) - likely(b))];
  }, [dealt, ask, openFood, only]);
  const sureOpen = ask.open == null ? 0 : spots.filter((s) => !s.similar && openThen(s.judged, ask.open!)).length; // prettier-ignore
  return {
    x,
    read,
    wanted,
    care,
    ready,
    spots,
    /** How many are known to be open when they asked for it. */
    sureOpen,
    total: dealt?.total ?? 0,
    /** How many come at a time. */
    size: dealt?.size ?? 50,
    none: dealt?.none ?? false,
    /** What had to give for there to be anything: the time they have, or a switch. */
    stretched: dealt?.stretched ?? null,
    /** The right sort of shop, but nothing says it has the very thing. */
    might: dealt?.might ?? false,
    /** They asked for cheap and we could tell. */
    priced: dealt?.priced ?? true,
    events,
    metres,
  };
}
