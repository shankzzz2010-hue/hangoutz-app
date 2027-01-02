import {
  ACTIVITIES,
  manyActivities,
  activityOf,
  CUISINE,
  ACTIVITY_BY_KEY,
  discoverLayers,
  laneFor,
  LAYER_SIZE,
  type Activity,
  bestOf,
  NICHE_ENOUGH,
  nearYou,
  nicheOnes,
  QUIET_BEAUTY,
  oneEach,
  oneOfEach,
  type Grouped,
  EMPTY_EXPLORE_FILTERS,
  discoverTab,
  judge,
  haversineMetres,
  matchesExplore,
  OPENING,
  surprises,
  topicOf,
  type DiscoverTab,
  type ExploreFilters,
  type FriendSummary,
} from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useBranches } from '@/features/chains/chainIndex';
import { kindsOf, nameOf, spotOf } from '@/features/chains/useAllBranches';
import { useTastes } from '@/features/auth/useTastes';
import { loadOpenPlaces } from '@/features/aiplanner/device';
import { useNearMe } from '@/features/places/nearMe';
import { backend, type Place } from '@/lib/backend';
import { mayShow } from './openOnMap';
import { searchOpenRows } from '@/lib/backend/openPlaces';
import { inTheme, THEMES } from './ExploreThemes';
import { useAround } from './useAround';
import { sgDate } from '@/lib/backend/exploreEntries';
import {
  useExploreFacts,
  useFriendHearts,
  useFriends,
  useFriendsInterested,
  useHidden,
  useInterestCatalogue,
  useListings,
  useMyBasics,
  useMyHearts,
  useMyVisits,
  usePlaces,
} from '@/lib/queries';

import {
  exploreCards,
  exploreContext,
  isHiddenCard,
  sharedLines,
  townPoint,
} from './discoverCards';
import OPEN_KINDS from './openKinds.json';
import { entryOf, find, type ExploreJudged, type Found } from './find';

export type { ExploreJudged };

const NONE: ReadonlySet<string> = new Set();
const MOST = 2500;
const NOTHING: readonly ExploreJudged[] = [];
/** The middle of the island, only to cut a list of thousands down. Never said to be near anyone. */
const MIDDLE = { lat: 1.3521, lng: 103.8198 };

/**
 * Inside a sub-tab: the thing itself, finds first. With eight finds nothing ordinary follows; with few,
 * the rest of the same thing does, and only then what is merely close to it (a comedy club is not
 * karaoke, however unusual).
 */
function nicheFirst(
  js: ExploreJudged[],
  wanted: readonly Activity[],
  score: ReadonlyMap<string, number> | null,
): ExploreJudged[] {
  if (!score) return js;
  const find = (j: ExploreJudged) => (score.get(j.card.key) ?? 0) >= NICHE_ENOUGH;
  const itself = js.filter((j) => wanted.some((a) => laneFor(a, j.card)?.also === false));
  const finds = itself.filter(find);
  if (finds.length >= 8) return finds;
  const same = [...finds, ...itself.filter((j) => !find(j))];
  return same.length >= 8 ? same : [...same, ...js.filter((j) => !itself.includes(j) && find(j))];
}
/** Everything Explore shows, worked out on this device: only cuisines you chose are asked for by name. */
export function useExplore(
  tab: DiscoverTab,
  filters: ExploreFilters,
  /** What they want to do inside the topics: any number of them. */
  doing: readonly string[] = [],
  /** A place or thing named in a sidequest, looked for by name as well. */
  named = '',
  /** For a sidequest: where to be close to. All 37,000 are looked through on the device, so where that is leaves with nobody. */
  centre: { lat: number; lng: number } | null = null,
  /** Look through all 37,000 on the device even with nowhere to be near: a question deserves the lot. */
  whole = false,
) {
  const { session } = useAuth();
  const profile = useTastes();
  const places = usePlaces();
  const listings = useListings();
  const catalogue = useInterestCatalogue();
  const { facts, trending, signals, friendsLike } = useExploreFacts();
  const hearts = useMyHearts();
  const visits = useMyVisits();
  const hidden = useHidden();
  const friendHearts = useFriendHearts();
  const interested = useFriendsInterested();
  const people = useFriends();
  const basics = useMyBasics();
  const me = useNearMe((s) => s.me);
  const [today] = useState(() => sgDate(new Date()));

  // The order is settled when a tab opens. A heart or a "Not for me" must not shuffle the page
  // under someone's thumb; the card itself changes at once.
  const [settled, setSettled] = useState<{
    tab: DiscoverTab;
    hearts: ReadonlySet<string>;
    hidden: ReadonlySet<string>;
  } | null>(null);
  const personal = !session || (!!hearts.data && !!hidden.data && !visits.isPending);
  if (personal && settled?.tab !== tab)
    setSettled({ tab, hearts: hearts.data ?? NONE, hidden: hidden.data ? hidden.set : NONE });

  // The rest of the 37,000 open venues, only for words someone typed into the search box.
  const chosen = doing.join();
  const wanted = useMemo(
    () => chosen.split(',').flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []),
    [chosen],
  );
  const typed = filters.query.trim();
  const words = typed || [named, ...wanted.map((a) => a.label)].filter(Boolean).join('|');
  const asked = useDeferredValue(words);
  const lat = centre?.lat;
  const lng = centre?.lng;
  const more = useQuery({
    // Where they are stays in memory for this page and is never part of a request.
    queryKey: ['open-search', whole, lat ?? null, lng ?? null, asked.toLowerCase()],
    // Several at once: bowling and pool are two questions, not one.
    queryFn: async () => {
      const qs = typed ? [asked] : asked.split('|');
      // The database hands over the surest few hundred, which are mostly in town. The device has all.
      const all = centre || whole ? await loadOpenPlaces() : null;
      const spot = centre ?? MIDDLE;
      if (all)
        return qs.flatMap((q) =>
          searchOpenRows(all, q, { ...spot, most: qs.length > 3 ? 400 : 1200 }),
        );
      return (await Promise.all(qs.map((q) => backend.places.searchOpen(q)))).flat();
    },
    enabled: asked.length >= 3,
    staleTime: 10 * 60_000,
    ...(centre ? { gcTime: 0 } : {}),
  });
  const extra = useMemo(() => {
    const got = asked.length >= 3 ? more.data : undefined;
    // Thousands of cafes are too many to judge on an old phone: the closest are what is asked for.
    if (!got || got.length <= MOST || lat == null || lng == null) return got;
    return got
      .map((p) => [haversineMetres({ lat, lng }, p), p] as const)
      .sort((a, b) => a[0] - b[0])
      .slice(0, MOST)
      .map(([, p]) => p);
  }, [asked, more.data, lat, lng]);
  // Picked by a tap or dealt in a sidequest, it is never somewhere for adults only.
  const dealt = doing.length > 0 || !!named || whole;
  // Someone who chose Korean food gets Korean restaurants, which only the open data lists.
  const cuisines = (profile?.interests ?? []).filter((k) => CUISINE[k]);
  const eats = useQuery({
    queryKey: ['open-cuisines', cuisines.join()],
    queryFn: async () =>
      (
        await Promise.all(
          cuisines.map((k) =>
            backend.places.openOfKinds(
              OPEN_KINDS.filter((x) => CUISINE[k]!.test(x)),
              40,
            ),
          ),
        )
      ).flat(),
    enabled: cuisines.length > 0,
    staleTime: 60 * 60_000,
  });
  // Near you looks at every place we can: the open data too, not only the few thousand Explore lists.
  const looked = useNearMe((s) => s.town);
  const town = looked ?? basics.data?.homeArea ?? null;
  const near = useMemo(() => (me ? { ...me, name: 'you' } : townPoint(town)), [me, town]);
  const around = useAround(centre ?? (tab === 'near' ? near : null), !!centre || !!me, centre ? 600 : 0); // prettier-ignore
  // The front page's row looks at every place round them too, by itself, so no other row moves.
  const frontPage = tab === 'you' && !centre && !whole && !doing.length && !filters.topics.length && !filters.query.trim(); // prettier-ignore
  const rowAround = useAround(frontPage ? near : null, !!me);
  const cards = useMemo(() => {
    const ours = places.data ?? [];
    const had = new Set(ours.map((p) => p.id));
    const all = [...ours];
    for (const p of [
      ...(dealt ? mayShow(extra ?? [], ours) : (extra ?? [])),
      ...mayShow([...(eats.data ?? []), ...(around ?? [])], ours),
    ])
      if (!had.has(p.id) && had.add(p.id)) all.push(p);
    return exploreCards(all, listings.data ?? [], facts.data ?? new Map(), today);
  }, [places.data, extra, dealt, eats.data, around, listings.data, facts.data, today]);
  const shared = useMemo(() => sharedLines(cards), [cards]);

  const friends = useMemo(() => {
    const out = new Map<string, FriendSummary[]>();
    const add = (key: string, who: readonly FriendSummary[]) => {
      const had = out.get(key) ?? [];
      out.set(key, [...had, ...who.filter((p) => !had.some((h) => h.id === p.id))]);
    };
    const byId = new Map((people.data?.friends ?? []).map((p) => [p.id, p]));
    for (const [id, who] of friendHearts.data ?? []) if (who.length) add(`place:${id}`, who);
    for (const [id, who] of interested.data ?? []) if (who.length) add(`event:${id}`, who);
    for (const [id, ids] of friendsLike.data ?? [])
      add(
        `place:${id}`,
        ids.flatMap((x) => byId.get(x) ?? []),
      );
    return out;
  }, [people.data, friendHearts.data, interested.data, friendsLike.data]);

  // The interest list changes what the words mean, so it is part of what this depends on.
  const list = catalogue.data;
  const judged = useMemo(() => {
    if (!settled || !list) return null;
    const visited = visits.data ?? new Map<string, string>();
    const { ctx, picked, lookFor } = exploreContext(
      cards,
      {
        profile,
        hearts: settled.hearts,
        hidden: settled.hidden,
        visited,
        friends,
        friendCount: people.data?.friends.length ?? 0,
        popular: new Set((trending.data ?? []).map((t) => `${t.kind}:${t.id}`)),
        signals: signals.data ?? new Map(),
        near,
      },
      today,
    );
    const seen = new Set([
      ...[...settled.hearts].map((id) => `place:${id}`),
      ...[...visited.keys()].map((id) => `place:${id}`),
    ]);
    const all = cards.map((c) => judge(c, ctx));
    // What is browsed is only what is worth finding (ADR-109). A search still finds everything.
    return { all, niche: nicheOnes(all, ctx), ctx, picked, lookFor, seen };
  }, [settled, list, visits.data, cards, profile, friends, people.data, trending.data, signals.data, near, today]); // prettier-ignore

  const result = useMemo(() => {
    if (!judged) return null;
    const browse = !filters.query.trim() && !centre && !whole && tab !== 'friends';
    const fits = judged.all.filter(({ card }) =>
      matchesExplore(entryOf({ card } as ExploreJudged), {
        ...EMPTY_EXPLORE_FILTERS,
        ...filters,
        query: '',
        ...(wanted.length ? { topics: [] } : {}),
      }),
    );
    // One sub-tab we hold few finds for ("Swimming") shows the rest after them, never an empty page.
    const finds = browse ? fits.filter((j) => judged.niche.score.get(j.card.key)! >= NICHE_ENOUGH) : fits; // prettier-ignore
    const only = browse && !wanted.length && finds.length >= 6 ? finds : fits;
    if (tab === 'near' && !filters.query.trim()) {
      if (!judged.ctx.near) return { items: NOTHING, need: 'area' as const, ours: false };
      const these = wanted.length ? fits.filter((j) => wanted.some((a) => laneFor(a, j.card)?.also === false)) : fits; // prettier-ignore
      return { items: nearYou(these, judged.ctx), need: null, ours: false };
    }
    if (filters.query.trim()) return { need: null, ours: false, ...find(only, filters, today) };
    if (wanted.length)
      return {
        items: nicheFirst(manyActivities(only, wanted, today, false), wanted, browse ? judged.niche.score : null), // prettier-ignore
        need: null,
        ours: false,
      };
    // Inside a topic it opens with what they chose there: the thing itself, then what is close to it.
    if (filters.topics.length && tab === 'you') {
      const mine = only.filter((j) => judged.ctx.because.has(j.card.key));
      const by = (direct: boolean) => {
        const queues = new Map<string, typeof mine>();
        for (const j of mine) {
          const b = judged.ctx.because.get(j.card.key)!;
          if (b.direct === direct) queues.set(b.words, [...(queues.get(b.words) ?? []), j]);
        }
        const sorted = [...queues.values()].map((q) => q.sort((a, b) => a.tier - b.tier || b.score - a.score)); // prettier-ignore
        return Array.from({ length: OPENING }, (_, i) => sorted.flatMap((q) => q[i] ?? [])).flat();
      };
      const picked = [...by(true), ...by(false)].map((j) => j.card.key);
      return discoverTab(tab, only, judged.ctx, { ...judged, picked });
    }
    return discoverTab(tab, only, judged.ctx, judged);
  }, [judged, filters, wanted, tab, today, centre, whole]);

  /**
   * Places of the open data for the map, in the same words and under the same filters as the cards.
   * Only for browsing: a search or an activity has already asked the whole of it.
   */
  const browsing = !wanted.length && !filters.query.trim() && filters.type !== 'event' && (tab === 'you' || tab === 'near'); // prettier-ignore
  const alsoHere = useCallback(
    (found: readonly Place[], chosen = false): ExploreJudged[] => {
      // One they searched for by name is shown whatever is being browsed.
      if (!judged || (!browsing && !chosen)) return [];
      const fresh = mayShow(found, places.data ?? []);
      return exploreCards(fresh, [], new Map(), today)
        .map((c) => judge(c, judged.ctx))
        .filter(
          (j) =>
            !isHiddenCard(j.card, hidden.set) &&
            (chosen ||
              matchesExplore(entryOf(j), { ...EMPTY_EXPLORE_FILTERS, ...filters, query: '' })),
        )
        .sort((a, b) => a.tier - b.tier || b.score - a.score);
    },
    [judged, browsing, places.data, today, hidden.set, filters],
  );

  /** Near you: by distance alone, in the row and behind "See all" (ADR-115). */
  const nearRow = useMemo(() => {
    if (!judged || !frontPage || !judged.ctx.near) return NOTHING;
    const had = new Set(judged.all.map((j) => j.card.key));
    const open = rowAround ? alsoHere(rowAround, true).filter((j) => !had.has(j.card.key)) : [];
    return nearYou([...judged.all, ...open], judged.ctx, { row: LAYER_SIZE });
  }, [judged, frontPage, rowAround, alsoHere]);

  /** What a typed search has to say for itself. */
  const found = result && 'mended' in result ? (result as Found) : null;
  const layers = useMemo(
    () =>
      (judged ? discoverLayers(judged.niche.all, judged.ctx, judged) : []).map((l) =>
        l.tab === 'near' ? { ...l, items: nearRow } : l,
      ),
    [judged, nearRow],
  );
  /** The themed rows: nothing on two rows, a picture first. Only the front page needs them. */
  const themes = useMemo(() => {
    if (!judged || doing.length || filters.topics.length || centre || whole) return [];
    const used = new Set(layers.flatMap((l) => l.items.map((j) => j.card.key)));
    return THEMES.map((t) => {
      const wants = t.doing.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []);
      const all = oneOfEach(
        [
          ...new Set([
            ...(t.key === 'photos'
              ? judged.niche.all.filter((j) => QUIET_BEAUTY.test(j.card.name))
              : []),
            ...manyActivities(judged.niche.all, wants, today),
          ]),
        ].filter(
          (j) => inTheme(t, j.card) && !used.has(j.card.key) && !isHiddenCard(j.card, hidden.set),
        ),
      );
      const items = bestOf(all, judged.niche.score, LAYER_SIZE);
      for (const j of items) used.add(j.card.key);
      return { ...t, items };
    });
  }, [judged, layers, doing.length, filters.topics.length, centre, whole, today, hidden.set]);
  /** Everything friends chose to share, most of them first, for the wheel. */
  const friendPicks = useMemo(
    () =>
      (judged?.all ?? [])
        .flatMap((j) => {
          const who = friends.get(j.card.key) ?? [];
          return who.length && !isHiddenCard(j.card, hidden.set)
            ? [{ judged: j, friends: who }]
            : [];
        })
        .sort((a, b) => b.friends.length - a.friends.length || b.judged.score - a.judged.score)
        .slice(0, 40),
    [judged, friends, hidden.set],
  );
  /**
   * One card for a business with branches: its closest, after everything there is only one of
   * (ADR-111). An answer does this itself, from every branch there is.
   */
  const onePage = !centre && !whole && tab !== 'friends';
  const at = near ?? null;
  const metresTo = useCallback(
    (j: ExploreJudged) => (at && j.card.lat != null && j.card.lng != null ? haversineMetres(at, { lat: j.card.lat, lng: j.card.lng }) : null), // prettier-ignore
    [at],
  );
  const grouped = useMemo(() => {
    const visible = (js: readonly ExploreJudged[]) => js.filter((j) => !isHiddenCard(j.card, hidden.set)); // prettier-ignore
    const one = (js: readonly ExploreJudged[], stay = false) =>
      oneEach(visible(js), {
        stay,
        name: nameOf,
        spot: spotOf,
        kinds: kindsOf,
        metres: metresTo,
        said: `${filters.query} ${filters.query ? '' : doing.join(' ')}`,
      });
    return {
      items: one(onePage ? (result?.items ?? NOTHING) : NOTHING, tab === 'near'),
      layers: layers.map((l) => one(l.items, l.tab === 'near')),
      themes: themes.map((t) => one(t.items)),
    };
  }, [onePage, result, layers, themes, hidden.set, metresTo, filters.query, doing, tab]);
  const chainKeys = useMemo(
    () => [...new Set([grouped.items, ...grouped.layers, ...grouped.themes].flat().flatMap((g) => g.key ?? []))], // prettier-ignore
    [grouped],
  );
  const { branches } = useBranches(chainKeys, at, onePage && !!at);
  /** The branch closest to them, even when the list only held one further away. */
  const closest = useMemo(() => {
    const out = new Map<string, ExploreJudged>();
    for (const g of [grouped.items, ...grouped.layers, ...grouped.themes].flat()) {
      const first = g.key ? branches.get(g.key)?.[0] : undefined;
      if (!g.key || !first || out.has(g.key)) continue;
      const key = `place:${first.id}`;
      const j = g.item.card.key === key ? g.item : (judged?.all.find((x) => x.card.key === key) ?? alsoHere([first], true)[0]); // prettier-ignore
      if (j) out.set(g.key, j);
    }
    return out;
  }, [grouped, branches, judged, alsoHere]);
  const shownOf = (gs: readonly Grouped<ExploreJudged>[]) =>
    gs.map((g) => (g.key ? (closest.get(g.key) ?? g.item) : g.item));

  /** What people do in the chosen topics, for the second row of chips. */
  const activities = useMemo(
    () => ACTIVITIES.filter((a) => filters.topics.includes(topicOf(a.topic))),
    [filters.topics],
  );

  const spread = useMemo(
    () => (result?.items ?? []).filter((j) => !isHiddenCard(j.card, hidden.set)),
    [result, hidden.set],
  );
  const everything = useMemo(
    () => judged?.all.filter((j) => !isHiddenCard(j.card, hidden.set)) ?? NOTHING,
    [judged, hidden.set],
  );
  /** Only the most unusual, for the wheel. */
  const wheel = useMemo(
    () =>
      judged
        ? surprises(
            judged.all.filter((j) => !isHiddenCard(j.card, hidden.set)),
            judged.ctx,
            judged.seen,
          )
        : [],
    [judged, hidden.set],
  );
  return {
    items: onePage ? shownOf(grouped.items) : spread,
    /** With every branch on its own, for the map. */
    spread,
    /** Everything there is to choose from, judged for this person, for a sidequest (ADR-087). */
    everything,
    browsing,
    alsoHere,
    surprises: wheel,
    layers: layers.map((l, i) => ({ ...l, items: shownOf(grouped.layers[i] ?? []) })),
    activities,
    friendPicks,
    themes: themes.map((t, i) => ({ ...t, items: shownOf(grouped.themes[i] ?? []) })),
    /** Said above the results when the exact thing is missing from our lists. */
    gap:
      (filters.query.trim()
        ? activityOf(filters.query)?.activity
        : wanted.length === 1
          ? wanted[0]
          : null
      )?.gap ?? null,
    /** The closest activity we know, when the exact words found little. `exact` of them came first. */
    closest: found?.closest ? { label: found.closest, exact: found.exact ?? 0 } : null,
    /** A spelling put right, to say so. */
    mended: found?.mended ?? null,
    /** Also while the words are still on their way: an answer to the last question is no answer. */
    looking: words !== asked || (asked.length >= 3 && more.isFetching),
    /** Still finding what is around them. */
    finding: (!!centre || (tab === 'near' && !!near)) && !around,
    need: result?.need ?? null,
    ours: !!result?.ours,
    lookFor: judged?.lookFor ?? [],
    shared,
    today,
    town,
    exact: !!me,
    near,
    ratings: judged?.ctx.ratings ?? null,
    /** What everybody thinks of a card, for weighing picks (ADR-118). */
    ctx: judged?.ctx ?? null,
    friends,
    hearts: hearts.data ?? NONE,
    pending: places.isPending || listings.isPending || !result,
    error: places.error ?? listings.error,
    retry: () => {
      void places.refetch();
      void listings.refetch();
    },
  };
}
