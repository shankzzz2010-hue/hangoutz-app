import { aiPlanner, needLabel } from '@kaki/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChipGroup,
  Heart,
  LayoutGrid,
  ListOrdered,
  MapIcon,
  MapPin,
  PageContainer,
  Pencil,
  PillButton,
  Plus,
  PressableScale,
  RotateCcw,
  Screen,
  ScreenHeader,
  Text,
  useToast,
  X,
} from '@/components';
import { glassStyle } from '@/components/glass';
import { errorMessage } from '@/components/QueryState';
import { FilmPoster } from '@/features/explore/FilmPoster';
import { FLOATING_SPACE } from '@/features/nav/FloatingTabs';
import { WithTabs } from '@/features/nav/WithTabs';
import { isTown, lookUp, useDraft } from '@/features/planpage/draftStore';
import { useFriendTastes } from '@/features/planpage/friendTastes';
import { useKeptStore } from '@/features/planpage/kept';
import { MeetMap } from '@/features/planpage/MeetMap';
import { FinalRow, openPhotos, OptionTile } from '@/features/planpage/OptionTile';
import { moved, Mover, OrderSheet } from '@/features/planpage/Reorder';
import { useStartNearMe } from '@/features/planpage/startNearMe';
import { SwipeCard } from '@/features/planpage/SwipeCard';
import { backend, type AiDraft } from '@/lib/backend';
import { palette, radius, space, useTheme } from '@/theme';

type Candidate = aiPlanner.Candidate;
type Swipe = aiPlanner.Swipe;

/**
 * Picking the places (ADR-078): every place for an activity at a glance, like as many as you want by
 * tapping or swiping (left for yes, right for no, ADR-073), then choose the best of the ones you
 * liked at the end, side by side. Nothing liked is lost until then.
 */
export default function PickScreen() {
  const draft = useDraft((s) => s.versions[s.at]);
  if (!draft) return <Redirect href="/plan/ai" />;
  if (!draft.plan.stops.length) return <Redirect href="/plan/draft" />;
  return (
    <WithTabs>
      <Pick draft={draft} />
    </WithTabs>
  );
}

/** How many places show at first, and how many each tap on the plus adds. */
const PAGE = 20;

/** Where each person sets off from. Looked up for this plan, kept in memory only. */
function useFrom(draft: AiDraft, typing: boolean) {
  const others = useDraft((s) => s.others);
  const typed = useDraft((s) => s.from).trim();
  const start = draft.plan.start;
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
  return [
    ...(start ? [{ name: 'You', lat: start.lat, lng: start.lng }] : []),
    ...(known.length ? (q.data ?? []) : []).filter((x): x is NonNullable<typeof x> => !!x),
  ];
}

const minutesTo = (a: aiPlanner.Pt, b: aiPlanner.Pt) =>
  aiPlanner.straightLine(a, b, 'public', '').minutes;
const nearLine = (from: Candidate, c: Candidate) => {
  const leg = aiPlanner.straightLine(from, c, 'public', '');
  return `About ${leg.minutes} min ${leg.mode === 'walk' ? 'walk' : 'by bus or MRT'} from ${from.name}`;
};

function Pick({ draft }: { draft: AiDraft }) {
  const toast = useToast();
  const theme = useTheme();
  const wide = useWindowDimensions().width >= 760;
  const insets = useSafeAreaInsets();
  const st = useDraft();
  const { swipes, films, others, best, settled } = st;
  const { order } = st;
  const stops = useMemo(
    () =>
      order.length
        ? [...draft.plan.stops].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
        : draft.plan.stops,
    [draft.plan.stops, order],
  );
  const [typing, setTyping] = useState(false);
  const from = useFrom(draft, typing);
  const [busy, setBusy] = useState<null | 'more' | 'plan'>(null);
  const [flying, setFlying] = useState<'yes' | 'no' | null>(null);
  const [view, setView] = useState<'all' | 'swipe' | 'map'>('all');
  const [shown, setShown] = useState<Record<string, number>>({});
  const [ordering, setOrdering] = useState(false);
  const nearMe = useStartNearMe();

  const byId = useMemo(
    () => new Map(stops.flatMap((s) => aiPlanner.cardsOf(s)).map((c) => [c.id, c])),
    [stops],
  );
  /** The activities there is something to pick for. */
  const open = stops.filter((s) => !settled.includes(s.id));
  const step = Math.min(st.step, open.length);
  const stop = open[step] ?? null;
  const tastes = useFriendTastes();
  const people = others.map((o, i) => ({
    name: o.name.trim() || `Friend ${i + 1}`,
    likes: (o.id && tastes.get(o.id)) || [],
  }));
  const slotOf = (s: aiPlanner.Stop) =>
    draft.requirements.slots.find((x) => x.id === s.slotId) ?? null;
  const said = (s: aiPlanner.Stop) => aiPlanner.typeLabel(s.candidate, slotOf(s));
  const liked = (id: string, all: readonly Swipe[] = swipes) =>
    all.filter((x) => x.stopId === id && x.yes).flatMap((x) => byId.get(x.candidateId) ?? []);

  /** What the stops before this one point to: the one chosen, else the first one liked. */
  const placeBefore = (i: number, all: readonly Swipe[] = swipes): Candidate | null => {
    for (let n = i - 1; n >= 0; n--) {
      const s = stops[n]!;
      if (settled.includes(s.id)) return s.candidate;
      // Liking nothing leaves it to us, and this is the one we would take.
      return byId.get(best[s.id] ?? '') ?? liked(s.id, all)[0] ?? s.candidate;
    }
    return null;
  };
  /** Every card of a stop, best first. `own` lets its own swipes reorder it, as a deck does. */
  const deckFor = (s: aiPlanner.Stop, own: boolean, all: readonly Swipe[] = swipes) => {
    const count = own ? all : all.filter((x) => x.stopId !== s.id);
    const of = (yes: boolean) =>
      count.filter((x) => x.yes === yes).flatMap((x) => byId.get(x.candidateId) ?? []);
    const ctx: aiPlanner.DeckContext = {
      after: placeBefore(stops.indexOf(s), all),
      from,
      people,
      yes: of(true),
      no: of(false),
      placeAsked: !!slotOf(s)?.container,
    };
    return { cards: aiPlanner.orderDeck(aiPlanner.cardsOf(s), ctx), ctx };
  };

  /** Why each of the first few is worth a look. How far it is comes first, always. */
  const reasonsFor = (
    s: aiPlanner.Stop,
    c: Candidate,
    after: Candidate | null,
    all: readonly Candidate[],
  ) => {
    // The first place is close to where people start; every later one to the place before it.
    const points = after ? [after] : from;
    const far = aiPlanner.farFor(c, points);
    return aiPlanner.cardReasons(c, {
      from: after ? [] : from,
      after,
      nearest: points.length > 0 && all.every((x) => aiPlanner.farFor(x, points) >= far),
      sport: aiPlanner.isSport(slotOf(s)),
    });
  };
  /** The day in another order. What was liked and chosen stays with its activity. */
  const arrange = (ids: string[]) => {
    const now = stop?.id;
    st.arrange(ids);
    if (now) st.goTo(ids.filter((x) => !settled.includes(x)).indexOf(now));
  };

  /** Looks again round the last place liked, when what is here is far away, or for more to see. */
  async function lookAgain(s: aiPlanner.Stop) {
    const { ctx } = deckFor(s, false);
    const near = ctx.after ?? from[0] ?? s.candidate;
    setBusy('more');
    try {
      const next = await backend.aiPlanner.edit(draft, {
        op: 'more',
        stopId: s.id,
        near: { lat: near.lat, lng: near.lng },
      });
      const now = next.plan.stops.find((x) => x.id === s.id);
      st.refresh(next);
      return !!now && aiPlanner.cardsOf(now).length > aiPlanner.cardsOf(s).length;
    } catch (e) {
      toast(errorMessage(e));
      return true;
    } finally {
      setBusy(null);
    }
  }

  const go = (to: number) => {
    setFlying(null);
    st.goTo(to);
    const next = open[to];
    if (!next || to < step) return;
    const { cards, ctx } = deckFor(next, false);
    const key = `${next.id}:${ctx.after ? `${ctx.after.lat},${ctx.after.lng}` : ''}`;
    if (aiPlanner.needsMore(cards, ctx) && !st.looked.includes(key)) {
      st.look(key);
      void lookAgain(next);
    }
  };

  const toggle = (s: aiPlanner.Stop, c: Candidate) => {
    const on = swipes.some((x) => x.stopId === s.id && x.candidateId === c.id && x.yes);
    const rest = swipes.filter((x) => !(x.stopId === s.id && x.candidateId === c.id));
    st.swipe(on ? rest : [...rest, { stopId: s.id, candidateId: c.id, yes: true }]);
  };

  // The deck: what has not been swiped yet.
  const gone = new Set(swipes.filter((x) => x.stopId === stop?.id).map((x) => x.candidateId));
  const deck = stop ? deckFor(stop, view === 'swipe') : null;
  const left = deck?.cards.filter((c) => !gone.has(c.id)) ?? [];
  const top = view === 'swipe' ? (left[0] ?? null) : null;
  const swiped = (yes: boolean) => {
    setFlying(null);
    if (!stop || !top || busy) return;
    st.swipe([...swipes, { stopId: stop.id, candidateId: top.id, yes }]);
  };
  const undo = () => {
    setFlying(null);
    const i = swipes.findLastIndex((x) => x.stopId === stop?.id);
    if (i >= 0) st.swipe(swipes.filter((_, n) => n !== i));
  };

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => {
      if (/^(input|textarea|select)$/i.test((e.target as HTMLElement | null)?.tagName ?? ''))
        return;
      if (!top || busy) return;
      if (e.key === 'ArrowLeft') setFlying('yes');
      else if (e.key === 'ArrowRight') setFlying('no');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [top, busy]);

  // The last round. For each stop: what they liked (or, liking nothing, the planner's own pick),
  // the one that suits the rest of the day first, and which one is chosen now.
  const last = useMemo(() => {
    const out: { stop: aiPlanner.Stop; cards: Candidate[]; chosen: Candidate; near: Candidate | null }[] = []; // prettier-ignore
    let before: Candidate | null = null;
    for (const s of stops) {
      const mine = settled.includes(s.id)
        ? []
        : swipes.filter((x) => x.stopId === s.id && x.yes).flatMap((x) => byId.get(x.candidateId) ?? []); // prettier-ignore
      const asked = draft.requirements.slots.find((x) => x.id === s.slotId);
      const cards = mine.length
        ? aiPlanner.orderDeck(mine, { after: before, from, placeAsked: !!asked?.container })
        : [s.candidate];
      const chosen: Candidate = cards.find((c) => c.id === best[s.id]) ?? cards[0]!;
      out.push({ stop: s, cards, chosen, near: before });
      before = chosen;
    }
    return out;
  }, [stops, settled, swipes, best, byId, from, draft.requirements.slots]);
  const between = last.reduce((n, x) => n + (x.near ? minutesTo(x.near, x.chosen) : 0), 0);

  async function finish() {
    setBusy('plan');
    try {
      const next = await backend.aiPlanner.edit(draft, {
        op: 'choose',
        picks: last.map(({ stop: s, chosen }) => ({
          stopId: s.id,
          candidateId: chosen.id,
          ...(films[s.id] ? { film: films[s.id]! } : {}),
        })),
      });
      // What was liked and not, as kinds only: it shapes this person's next cards.
      if (!st.taught) {
        for (const w of swipes.slice(-40)) {
          const c = byId.get(w.candidateId);
          const tags = c ? aiPlanner.tasteTags(c).slice(0, 6) : [];
          if (tags.length)
            void backend.aiPlanner
              .feedback(w.yes ? 'kept' : 'swapped', tags)
              .catch(() => undefined);
        }
        st.teach();
      }
      st.refresh(next);
      router.push('/plan/draft');
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  // Liked places are saved with the unfinished plan on every tap, so nothing is lost (ADR-082).
  useEffect(() => {
    const kept = useKeptStore.getState();
    const mine = kept.list.find((k) => k.id === st.keptId);
    if (!mine || mine.stops.length || !swipes.length) return;
    const likes = draft.plan.stops.map((s) =>
      swipes.filter((x) => x.stopId === s.id && x.yes).map((x) => x.candidateId),
    );
    if (JSON.stringify(likes) !== JSON.stringify(mine.likes)) kept.put({ ...mine, likes });
  }, [swipes, st.keptId, draft.plan.stops]);

  const count = stop ? liked(stop.id).length : 0;
  const slot = stop ? slotOf(stop) : null;
  const many = stop ? (shown[stop.id] ?? PAGE) : PAGE;
  const rest = Math.max(0, (deck?.cards.length ?? 0) - many);
  const nextStop = open[step + 1];
  const showMore = stop ? (
    <PillButton
      size="sm"
      variant="ghost"
      iconLeft={Plus}
      label={
        rest
          ? `Show ${Math.min(PAGE, rest)} more`
          : busy === 'more'
            ? 'Looking…'
            : 'Find more places'
      }
      disabled={!!busy}
      onPress={() => {
        setShown((x) => ({ ...x, [stop.id]: many + PAGE }));
        if (!rest)
          void lookAgain(stop).then(
            (ok) => ok || toast('That’s every place we could find for this one.'),
          );
      }}
      style={styles.centre}
    />
  ) : null;
  return (
    <View style={styles.fill}>
      <Screen>
        <PageContainer
          padded={false}
          style={[styles.page, stop && view === 'swipe' ? styles.narrow : styles.wide]}
        >
          <ScreenHeader fallback="/plan/ai" />
          <Missing draft={draft} />
          <View
            style={styles.dots}
            accessible
            accessibilityLabel={
              stop ? `Activity ${step + 1} of ${open.length}` : 'Last step: choosing the best'
            }
          >
            {[...open.map((s) => s.id), 'best'].map((id, i) => (
              <View
                key={id}
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      i < step
                        ? palette.signal
                        : i === step
                          ? theme.colors.onBackground
                          : theme.colors.line,
                  },
                ]}
              />
            ))}
          </View>

          {stop && deck ? (
            <>
              <View style={styles.tight}>
                <Text variant="overline" tone="secondary">
                  {`Activity ${stops.indexOf(stop) + 1} of ${stops.length}`}
                </Text>
                <Text variant="h1" accessibilityRole="header">
                  {said(stop)}
                </Text>
                {view === 'map' ? null : (
                  <Text tone="secondary">
                    {view === 'all'
                      ? `${deck.cards.length === 1 ? 'One place fits' : `${deck.cards.length} places that fit, best first`}. Tap every one you like. You choose the best one at the end.`
                      : 'Swipe left if you like it, right if you don’t.'}
                  </Text>
                )}
                <NoteLine slot={slot} />
                {from.length || slot?.container || view === 'map' ? null : (
                  <PillButton
                    size="sm"
                    variant="ghost"
                    iconLeft={MapPin}
                    label="Show what’s nearest to me"
                    onPress={() => void nearMe()}
                    style={styles.start}
                  />
                )}
              </View>
              <View style={styles.head}>
                <ChipGroup
                  options={[
                    { value: 'all', label: 'See them all', icon: LayoutGrid },
                    { value: 'map', label: 'Map', icon: MapIcon },
                    { value: 'swipe', label: 'Swipe', icon: Heart },
                  ]}
                  selected={[view]}
                  multiple={false}
                  accessibilityLabel="How to look through them"
                  onChange={(v) => v[0] && setView(v[0] as typeof view)}
                />
                {stops.length > 1 ? (
                  <PillButton
                    size="sm"
                    variant="ghost"
                    iconLeft={ListOrdered}
                    label="Order"
                    accessibilityLabel="Change the order of the day"
                    onPress={() => setOrdering(true)}
                    disabled={!!busy}
                  />
                ) : null}
              </View>
              {slot?.kind === 'movie' && (!slot.title || films[stop.id]) ? (
                <Films
                  date={draft.plan.date}
                  value={films[stop.id] ?? null}
                  onChange={(f) => st.film(stop.id, f)}
                />
              ) : null}
              {view === 'all' ? (
                <>
                  <View style={styles.grid}>
                    {deck.cards.slice(0, many).map((c, i) => (
                      <OptionTile
                        key={c.id}
                        c={c}
                        type={said({ ...stop, candidate: c })}
                        near={deck.ctx.after ? nearLine(deck.ctx.after as Candidate, c) : null}
                        why={
                          i < aiPlanner.WHY_CARDS
                            ? reasonsFor(stop, c, deck.ctx.after as Candidate | null, deck.cards)
                            : []
                        }
                        on={swipes.some(
                          (x) => x.stopId === stop.id && x.candidateId === c.id && x.yes,
                        )}
                        basis={wide ? '33.33%' : '50%'}
                        onPress={() => toggle(stop, c)}
                      />
                    ))}
                  </View>
                  {showMore}
                </>
              ) : view === 'map' ? (
                <>
                  <MeetMap
                    stopId={stop.id}
                    cards={deck.cards.slice(0, many)}
                    from={from}
                    after={deck.ctx.after as Candidate | null}
                    before={stops.slice(0, stops.indexOf(stop)).map((_, i) => placeBefore(i + 1)!)}
                    liked={liked(stop.id).map((c) => c.id)}
                    onToggle={(c) => toggle(stop, c)}
                    typeOf={(c) => said({ ...stop, candidate: c })}
                    date={draft.plan.date}
                    leaveAt={stop.start}
                    ownKnown={!!draft.plan.start}
                    onAsking={setTyping}
                  />
                  {showMore}
                </>
              ) : busy === 'more' ? (
                <View style={[styles.wait, { borderColor: theme.colors.line }]}>
                  <ActivityIndicator color={theme.colors.onBackground} />
                  <Text tone="secondary">Looking for more close by…</Text>
                </View>
              ) : top ? (
                <>
                  <View>
                    {left.length > 1 ? (
                      <View
                        style={[
                          styles.behind,
                          { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
                        ]}
                      />
                    ) : null}
                    <SwipeCard
                      key={`${stop.id}:${top.id}`}
                      c={top}
                      facts={{
                        type: said({ ...stop, candidate: top }),
                        near: deck.ctx.after ? nearLine(deck.ctx.after as Candidate, top) : null,
                        why: reasonsFor(stop, top, deck.ctx.after as Candidate | null, deck.cards),
                        forWhom: ((who) =>
                          who.length
                            ? `Suits ${who.map((i) => people[i]!.name).join(' and ')}`
                            : null)(aiPlanner.suits(top, people)),
                      }}
                      flying={flying}
                      onSwipe={swiped}
                    />
                  </View>
                  <View style={styles.buttons}>
                    <Round
                      label="Yes, I like it"
                      icon={Heart}
                      color={palette.successText}
                      disabled={!!busy || !!flying}
                      onPress={() => setFlying('yes')}
                    />
                    <Round
                      label="Undo the last swipe"
                      icon={RotateCcw}
                      small
                      disabled={!!busy || !!flying || !gone.size}
                      onPress={undo}
                    />
                    <Round
                      label="Not this one"
                      icon={X}
                      color={palette.signalDeep}
                      disabled={!!busy || !!flying}
                      onPress={() => setFlying('no')}
                    />
                  </View>
                  <PillButton
                    size="sm"
                    variant="ghost"
                    iconLeft={MapPin}
                    label="See it on Google Maps"
                    accessibilityLabel={`${top.name} on Google Maps`}
                    onPress={() => openPhotos(top)}
                    style={styles.centre}
                  />
                </>
              ) : (
                <Empty
                  what={said(stop)}
                  liked={count}
                  onAll={() => setView('all')}
                  onAgain={() => st.swipe(swipes.filter((w) => w.stopId !== stop.id || w.yes))}
                  onMore={() =>
                    void lookAgain(stop).then(
                      (ok) => ok || toast('That’s every place we could find for this one.'),
                    )
                  }
                />
              )}
            </>
          ) : (
            <View style={styles.gap}>
              <View style={styles.tight}>
                <Text variant="h1" accessibilityRole="header">
                  Choose the best
                </Text>
                <Text tone="secondary">
                  {last.length > 1
                    ? `One for each activity, and the arrows change their order. As it is now, getting between them takes about ${between} min in all.`
                    : 'One of the places you liked.'}
                </Text>
              </View>
              {last.map(({ stop: s, cards, chosen, near }) => (
                <View key={s.id} style={styles.tight}>
                  <View style={styles.head}>
                    <Text variant="h3" accessibilityRole="header" style={styles.flex}>
                      {`${stops.indexOf(s) + 1}. ${said(s)}`}
                    </Text>
                    {stops.length > 1 ? (
                      <Mover
                        name={said(s)}
                        index={stops.indexOf(s)}
                        count={stops.length}
                        disabled={!!busy}
                        onMove={(by) =>
                          st.arrange(
                            moved(
                              stops.map((x) => x.id),
                              stops.indexOf(s),
                              by,
                            ),
                          )
                        }
                      />
                    ) : null}
                    {settled.includes(s.id) ? null : (
                      <PillButton
                        size="sm"
                        variant="ghost"
                        iconLeft={Pencil}
                        label={wide ? 'See all again' : 'See all'}
                        accessibilityLabel={`See every place for ${said(s)} again`}
                        onPress={() => go(open.indexOf(s))}
                        disabled={!!busy}
                      />
                    )}
                  </View>
                  {films[s.id] ? <Text variant="caption">{films[s.id]}</Text> : null}
                  <View accessibilityRole="radiogroup" style={styles.tight}>
                    {cards.map((c, i) => (
                      <FinalRow
                        key={c.id}
                        c={c}
                        type={said({ ...s, candidate: c })}
                        near={near ? nearLine(near, c) : null}
                        on={c.id === chosen.id}
                        best={
                          !settled.includes(s.id) && !liked(s.id).length
                            ? 'You liked none, so this is our pick'
                            : cards.length > 1 && i === 0
                              ? near
                                ? 'Fits the rest of the day best'
                                : 'Our pick of these'
                              : null
                        }
                        why={reasonsFor(s, c, near, cards)}
                        onPress={() => st.choose(s.id, c.id)}
                      />
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}
          <View style={styles.foot} />
        </PageContainer>
      </Screen>
      {ordering ? (
        <OrderSheet
          items={stops.map((s) => ({ id: s.id, name: said(s) }))}
          onClose={() => setOrdering(false)}
          onDone={(ids) => {
            arrange(ids);
            setOrdering(false);
          }}
        />
      ) : null}
      <View
        pointerEvents="box-none"
        style={[styles.sticky, { bottom: FLOATING_SPACE + Math.max(insets.bottom, 0) - space.sm }]}
      >
        <View
          style={[
            styles.bar,
            glassStyle(theme.dark),
            { borderColor: theme.colors.line, backgroundColor: theme.colors.raised },
          ]}
          accessibilityLiveRegion="polite"
        >
          {step > 0 ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Back to the activity before"
              onPress={() => go(step - 1)}
              disabled={!!busy}
              style={styles.prev}
            >
              <ArrowLeft size={22} color={theme.colors.onBackground} />
            </PressableScale>
          ) : null}
          <Text
            variant="bodyStrong"
            style={[styles.flex, styles.count, { color: theme.colors.onBackground }]}
            numberOfLines={1}
          >
            {stop ? (count ? `${count} liked` : 'None yet') : ''}
          </Text>
          {stop ? (
            <PillButton
              variant={count ? 'signal' : 'ink'}
              iconRight={ArrowRight}
              label={count ? (nextStop ? 'Next activity' : 'Choose the best') : 'Skip'}
              accessibilityLabel={
                count
                  ? nextStop
                    ? `Next activity: ${said(nextStop)}`
                    : 'Choose the best of each'
                  : 'Skip. Hangoutz picks this one'
              }
              onPress={() => go(step + 1)}
              style={styles.centre}
              disabled={!!busy}
            />
          ) : (
            <PillButton
              variant="signal"
              iconLeft={Check}
              label={busy === 'plan' ? 'Working out times…' : 'See my plan'}
              onPress={() => void finish()}
              style={styles.centre}
              disabled={!!busy}
            />
          )}
        </View>
      </View>
    </View>
  );
}

/** An activity nothing was found for is said, never quietly left out (ADR-082). */
function Missing({ draft }: { draft: AiDraft }) {
  const theme = useTheme();
  const names = draft.plan.unfilled.map((u) => u.title.replace(/^Couldn't fill: /, ''));
  if (!names.length) return null;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.missing, { backgroundColor: theme.colors.raised, borderColor: palette.gold }]}
    >
      <Text style={styles.flex}>
        {`We found nowhere for ${names.map((n) => `“${n}”`).join(' or ')}, so ${names.length > 1 ? 'they are' : 'it is'} not in this day yet. Try other words, or name a place.`}
      </Text>
      <PillButton
        size="sm"
        variant="ink"
        label="Change it"
        onPress={() => router.push('/plan/ai')}
      />
    </View>
  );
}

/** What their note asked for, and the part of it nobody can check. */
function NoteLine({ slot }: { slot: aiPlanner.Slot | null }) {
  const needs = (slot?.needs ?? []).map((k) => needLabel(k).toLowerCase());
  const extra = slot?.extra ?? [];
  if (!needs.length && !extra.length) return null;
  return (
    <Text variant="caption" tone="secondary">
      {[
        needs.length ? `Your note: ${needs.join(', ')}. Places with more of it come first.` : '',
        extra.length
          ? `We searched with ${extra.map((e) => `“${e}”`).join(' and ')}, but can’t check ${extra.length > 1 ? 'those' : 'that'}.`
          : '',
      ]
        .filter(Boolean)
        .join(' ')}
    </Text>
  );
}

/** What is on that day, so the plan can carry a real session time. */
function Films(props: {
  date: string;
  value: string | null;
  onChange: (f: string | null) => void;
}) {
  const q = useQuery({
    queryKey: ['films', props.date],
    queryFn: () => backend.aiPlanner.films(props.date),
    staleTime: 3_600_000,
  });
  const films = q.data?.films ?? [];
  if (!films.length) return null;
  return (
    <View style={styles.tight}>
      <Text variant="overline" tone="secondary">
        Which film?
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator
        contentContainerStyle={styles.films}
        role="radiogroup"
        aria-label="Which film"
      >
        {films.map((f) => {
          const on = props.value === f.title;
          return (
            <PressableScale
              key={f.title}
              // Tapped again, it is not decided yet.
              onPress={() => props.onChange(on ? null : f.title)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={f.title}
              style={styles.film}
            >
              <View style={[styles.poster, on && { borderColor: palette.signal }]}>
                <FilmPoster title={f.title} poster={f.poster ?? null} width={104} />
              </View>
              <Text variant="caption" numberOfLines={2}>
                {f.title}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
      <Text variant="caption" tone="secondary">
        {props.value ? '' : 'Not sure yet? Leave it. '}Listings and posters from Showfind. Check the
        time on the cinema’s site.
      </Text>
    </View>
  );
}

function Empty(props: {
  what: string;
  liked: number;
  onAll: () => void;
  onAgain: () => void;
  onMore: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.wait, { borderColor: theme.colors.line }]}>
      <Text variant="h3">That’s all of them</Text>
      <Text tone="secondary" style={styles.middle}>
        {`You’ve seen every place we found for ${props.what.toLowerCase()}${props.liked ? `, and liked ${props.liked}` : ''}.`}
      </Text>
      <View style={styles.wrap}>
        <PillButton size="sm" variant="ink" label="See them all" onPress={props.onAll} />
        <PillButton size="sm" variant="ghost" label="Find more" onPress={props.onMore} />
        <PillButton
          size="sm"
          variant="ghost"
          label="Swipe the rest again"
          onPress={props.onAgain}
        />
      </View>
    </View>
  );
}

function Round(props: {
  label: string;
  icon: typeof X;
  color?: string;
  small?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const Icon = props.icon;
  if (props.small)
    return (
      <PillButton
        size="sm"
        variant="ghost"
        iconLeft={Icon}
        label="Undo"
        accessibilityLabel={props.label}
        onPress={props.onPress}
        disabled={props.disabled}
        style={styles.centre}
      />
    );
  return (
    <PressableScale
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={[styles.big, { backgroundColor: props.color ?? theme.colors.raised }]}
    >
      <Icon size={22} color={palette.white} />
      <Text variant="bodyStrong" tone="white">
        {props.label.startsWith('Yes') ? 'Yes' : 'Nope'}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  films: { gap: space.sm, paddingBottom: space.xs },
  film: { width: 110, gap: 4 },
  poster: { borderWidth: 3, borderColor: 'transparent', borderRadius: 14, overflow: 'hidden' },
  fill: { flex: 1 },
  page: { gap: space.md, width: '100%', alignSelf: 'center' },
  narrow: { maxWidth: 520 },
  wide: { maxWidth: 880 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -space.xs / 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // Room for the bar that stays at the bottom.
  foot: { height: 64 },
  sticky: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: space.md,
  },
  prev: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: { paddingLeft: space.xs },
  bar: {
    width: '100%',
    maxWidth: 520,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.xs,
    paddingRight: space.xs,
    borderRadius: 30,
    borderWidth: 1,
  },
  tight: { gap: space.xs },
  missing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.sm,
  },
  gap: { gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  start: { alignSelf: 'flex-start' },
  centre: { alignSelf: 'center' },
  middle: { textAlign: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: space.xxs },
  dot: { flex: 1, height: 4, borderRadius: 2 },
  behind: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    bottom: -8,
    borderRadius: radius.card,
    borderWidth: 1,
    opacity: 0.6,
  },
  wait: {
    minHeight: 400,
    borderWidth: 1,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.lg,
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    marginTop: space.xs,
  },
  big: {
    flexGrow: 1,
    flexBasis: 110,
    minHeight: 56,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
