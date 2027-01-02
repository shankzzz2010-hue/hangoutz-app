import {
  chainKey,
  oneEach,
  readHowLong,
  sayMinutes,
  ACTIVITY_BY_KEY,
  aiPlanner,
  clock12,
  COMMON,
  kindLabel,
  goodness,
  haversineMetres,
  NO_DISCOVER_CONTEXT,
  pickOrder,
  type Ask,
  type DiscoverContext,
  type Grouped,
  type Spot,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ArrowLeft,
  ArrowRight,
  Card,
  Checkbox,
  ChipGroup,
  Dices,
  Heart,
  LayoutGrid,
  LoadingCards,
  MapIcon,
  MapPin,
  PageContainer,
  PillButton,
  Plus,
  PressableScale,
  Screen,
  ScreenHeader,
  SlidersHorizontal,
  Text,
  TextField,
  useToast,
  WandSparkles,
  MoreOnScroll,
} from '@/components';
import { glassStyle } from '@/components/glass';
import { useTastes } from '@/features/auth/useTastes';
import { openChain } from '@/features/chains/openChain';
import {
  kindsOf,
  nameOf,
  spotOf as spotOnMap,
  useAllBranches,
} from '@/features/chains/useAllBranches';
import type { ExploreJudged } from '@/features/explore/useExplore';
import { FLOATING_SPACE } from '@/features/nav/FloatingTabs';
import { WithTabs } from '@/features/nav/WithTabs';
import { useDraft } from '@/features/planpage/draftStore';
import { MeetMap } from '@/features/planpage/MeetMap';
import { Unfinished } from '@/features/planpage/Unfinished';
import { SwipeDeck } from '@/features/planpage/SwipeDeck';
import { useStartNearMe } from '@/features/planpage/startNearMe';
import { useStarts } from '@/features/planpage/useFrom';
import { useMakePlan } from '@/features/planpage/useMakePlan';
import { When } from '@/features/planpage/When';
import { PlaceField } from '@/features/planpage/WhereField';
import { Remove, Who } from '@/features/planpage/Who';
import { HowFar, Switches } from '@/features/ask/Switches';
import { useAnswer } from '@/features/ask/useAnswer';
import { aboutPlace } from '@/features/map/AboutPlace';
import { HowLong } from '@/features/sidequest/HowLong';
import { Outings } from '@/features/sidequest/Outings';
import { SpotCard } from '@/features/sidequest/SpotCard';
import { asDay, seedOf, setOffAt, spotCandidate } from '@/features/sidequest/spots';
import { useSidequest, type Quest } from '@/features/sidequest/store';
import { useNearMe } from '@/features/places/nearMe';
import { Care } from '@/features/ask/Care';
import { backend } from '@/lib/backend';
import { useMyBasics } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { space, useTheme } from '@/theme';

/**
 * "Give me a sidequest" (ADR-087): a feeling, a vibe, something broad, or nothing at all, as many as
 * they like. Each brings fifty real places round where they are, or round the middle (ADR-098), to pick from, and the picks become a day in that order,
 * from their door and back. Surprise me stays the wheel; this is the one you plan with.
 */
/** The first dozen weigh close against good the way "How far?" says; the rest stay closest first. */
const FRONT = 12;
function weighed(
  all: Grouped<Spot<ExploreJudged>>[],
  reach: Ask['reach'],
  at: { lat: number; lng: number } | null,
  ctx: DiscoverContext | null,
) {
  const own = all.filter((g) => !g.item.similar && g.plain === 0);
  const front = pickOrder(own, {
    reach,
    metres: ({ item: { judged: j } }) => at && j.card.lat != null && j.card.lng != null ? haversineMetres(at, { lat: j.card.lat, lng: j.card.lng }) : null, // prettier-ignore
    good: (g) => goodness(g.item.judged, ctx ?? NO_DISCOVER_CONTEXT, !!ctx),
  }).slice(0, FRONT);
  const had = new Set(front);
  return [...front, ...all.filter((g) => !had.has(g))];
}

export default function SidequestScreen() {
  const at = useSidequest((s) => s.at);
  const mode = useSidequest((s) => s.mode);
  return (
    <WithTabs>
      {at === null ? <Asking /> : mode === 'outings' ? <Outings /> : <Picking key={at} at={at} />}
    </WithTabs>
  );
}

const FEW = 11;
/** Less than this at a place is not worth the trip. */
const LEAST = 20;
/** Everything we know, in fifties, and how many cards are drawn at a time as they scroll. */
const ALL = 30;
const PAGE = 24;
/** They did not say how long they have. */
const ANY_TIME = 24 * 60;
const NONE: Spot<ExploreJudged>[] = [];
const MORE = 'more';

const useDay = () => {
  const now = useNow();
  const date = useDraft((s) => s.date);
  const startTime = useDraft((s) => s.startTime);
  const today = aiPlanner.sgDateOf(new Date(now));
  const late = new Date(now + 8 * 3_600_000).getUTCHours() >= 20;
  const day = date ?? (late ? aiPlanner.addDays(today, 1) : today);
  return { today, date: day, setOff: startTime ?? setOffAt(day, now) };
};

function Asking() {
  const { quests, blind, long, tune, set } = useSidequest();
  const { from, ask } = useDraft();
  const profile = useTastes();
  const { today, date, setOff } = useDay();
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(0);
  const [all, setAll] = useState(false);
  const home = useMyBasics().data?.homeArea ?? null;
  const locating = useNearMe((s) => s.locating);
  const findMe = useStartNearMe();
  useEffect(() => {
    if (home && !useDraft.getState().fromTouched && !useDraft.getState().from) ask({ from: home });
  }, [home, ask]);
  const change = (i: number, vibe: string) =>
    set({ quests: quests.map((q, n) => (n === i ? { vibe, read: null } : q)) });
  const care = quests.some((q) => aiPlanner.needsCare(q.vibe));
  const last = quests.length - 1;
  const likes = profile ? profile.interests.length + profile.customInterests.length : 0;

  const minutes = long ? readHowLong(long, aiPlanner.toMin(setOff)) : ANY_TIME;
  const badLong = minutes == null;

  async function go() {
    if (badLong) return;
    setBusy(true);
    const reads = quests.map((q) => aiPlanner.readVibe(q.vibe));
    const ask = quests.map((q, i) => (q.vibe.trim() && aiPlanner.needsAi(reads[i]!) ? q.vibe.trim().slice(0, aiPlanner.MAX_VIBE) : '')); // prettier-ignore
    const ai = ask.some(Boolean) ? await backend.aiPlanner.vibes(ask).catch(() => []) : [];
    const next: Quest[] = quests.map((q, i) => ({
      vibe: q.vibe,
      read: ask[i] && ai[i]?.length ? { activities: ai[i]!, took: q.vibe.trim(), how: 'ai' } : reads[i]!, // prettier-ignore
    }));
    setBusy(false);
    const vibe = next[0]!.vibe.trim();
    set({ quests: next, at: 0, picks: [], mode: 'pick', said: [vibe || 'Anything'], tune: { ...tune, want: vibe } }); // prettier-ignore
  }

  return (
    <Screen>
      <PageContainer padded={false} style={styles.page}>
        <ScreenHeader inline title="Give me a sidequest" fallback="/home" />
        {/* Also opens the list a finished sidequest is kept in. */}
        <Unfinished limit={1} />
        <View style={styles.gap}>
          <Text variant="h2" accessibilityRole="header">
            What’s the vibe?
          </Text>
          <Text tone="secondary">
            Say how you feel, not where. You get up to 50 places that really fit, as a list, on a
            map or to swipe through. Pick the ones you like and they become your plan.
          </Text>
          {quests.map((q, i) => (
            <View key={i} style={styles.row}>
              <View style={styles.flex}>
                <TextField
                  label={quests.length > 1 ? `Sidequest ${i + 1}` : 'Your sidequest'}
                  value={q.vibe}
                  onChangeText={(v) => change(i, v)}
                  placeholder={i ? 'Then what? Or leave it to us' : 'Bored, chill, something weird'}
                  autoFocus={i > 0 && i === added}
                  maxLength={aiPlanner.MAX_VIBE}
                />
              </View>
              {quests.length > 1 ? (
                <Remove
                  below
                  label={`Remove sidequest ${i + 1}`}
                  onPress={() => set({ quests: quests.filter((_, n) => n !== i) })}
                />
              ) : null}
            </View>
          ))}
          {care ? (
            <Care />
          ) : (
            <ChipGroup
              options={[
                ...(all ? aiPlanner.VIBE_CHIPS : aiPlanner.VIBE_CHIPS.slice(0, FEW)).map((v) => ({
                  value: v,
                  label: v,
                })),
                { value: MORE, label: all ? 'Fewer' : 'More vibes' },
              ]}
              selected={[quests[last]!.vibe]}
              multiple={false}
              wrap
              accessibilityLabel={`A vibe for sidequest ${last + 1}`}
              onChange={(v) => (v[0] === MORE ? setAll(!all) : change(last, v[0] ?? ''))}
            />
          )}
          {!care && quests.length < aiPlanner.MAX_QUESTS ? (
            <PillButton
              size="sm"
              variant="ghost"
              iconLeft={Plus}
              label="Add another sidequest"
              onPress={() => {
                setAdded(quests.length);
                set({ quests: [...quests, { vibe: '', read: null }] });
              }}
              style={styles.start}
            />
          ) : null}
        </View>
        {care ? null : (
          <View style={styles.gap}>
            <HowLong
              value={long}
              onChange={(v) => set({ long: v })}
              setOff={aiPlanner.toMin(setOff)}
              start={from.trim()}
            />
            <HowFar value={tune.reach} onChange={(reach) => set({ tune: { ...tune, reach } })} />
          </View>
        )}
        <View style={styles.gap}>
          <Checkbox
            checked={blind}
            onChange={(v) => set({ blind: v })}
            label="Don’t consider my interests"
          />
          <Text variant="caption" tone="secondary">
            {blind
              ? 'Nothing about you is used. The rarest things we know come first.'
              : likes
                ? 'We lean on what you like and say why. Tick this for true randomness.'
                : 'We don’t know what you like yet, so these start with the unusual. Pick interests in Profile to change that.'}
          </Text>
        </View>
        {care ? null : (
          <>
            <When date={date} today={today} finish={false} starts={clock12(setOff)} />
            <View style={styles.tight}>
              <PlaceField
                label="Set off from, and come home to (optional)"
                value={from}
                onChange={(v) => {
                  ask({ from: v, fromTouched: true });
                }}
                placeholder="Address, postal code or station"
                exact
              />
              <PillButton
                size="sm"
                variant="ghost"
                iconLeft={MapPin}
                label={locating ? 'Finding you…' : 'Use where I am now'}
                onPress={() => void findMe(true)}
                disabled={locating}
                style={styles.start}
              />
            </View>
            <Who own={false} />
            <PillButton
              label={
                busy
                  ? 'Reading the vibe…'
                  : quests.length > 1
                    ? 'Find my sidequests'
                    : 'Find my sidequest'
              }
              size="lg"
              variant="signal"
              iconLeft={Dices}
              onPress={() => void go()}
              disabled={busy || locating || badLong}
            />
          </>
        )}
      </PageContainer>
    </Screen>
  );
}

function Picking({ at }: { at: number }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { quests, blind, picks, tune, long, set } = useSidequest();
  const plan = useMakePlan();
  const { date, setOff } = useDay();
  const quest = quests[at]!;
  const [typing, setTyping] = useState(false);
  const { from, looking } = useStarts(null, typing);
  const typedStart = useDraft((d) => d.from).trim();
  const before = picks.filter((p) => p.quest < at).at(-1)?.candidate ?? null;
  // The first is close to them, or to the middle of everybody. The next is close to the last pick.
  const spot = aiPlanner.centreOf({ after: before, from });
  const lat = spot?.lat ?? null;
  const lng = spot?.lng ?? null;
  const centre = useMemo(() => (lat == null || lng == null ? null : { lat, lng }), [lat, lng]);
  const [seed] = useState(() => Date.now());
  const [count, setCount] = useState(PAGE);
  const [width, setWidth] = useState(0);
  // Settled for this page: a pick must not deal the cards again under someone's thumb.
  const [taken] = useState(() => picks.filter((p) => p.quest !== at).map((p) => p.key));
  const had = useMemo(() => new Set(taken), [taken]);
  const minutes = long ? (readHowLong(long, aiPlanner.toMin(setOff)) ?? ANY_TIME) : ANY_TIME;
  const starts = JSON.stringify(from);
  // The time they have includes the way there and home, so a place that eats all of it is left out.
  const reachable = useCallback(
    (j: ExploreJudged) => {
      const f = JSON.parse(starts) as { lat: number; lng: number }[];
      const p = { lat: j.card.lat!, lng: j.card.lng! };
      return (
        !f.length || 2 * Math.max(...f.map((x) => aiPlanner.tripMinutes(x, p))) + LEAST <= minutes
      );
    },
    [starts, minutes],
  );
  const ask = useMemo(() => ({ ...tune, want: quest.vibe.trim() }), [tune, quest.vibe]);
  // The same answer Explore gives, so the two never disagree about what "spooky" is (ADR-103).
  const a = useAnswer(ask, {
    at: centre,
    from: before ? undefined : from,
    mine: !blind,
    batches: ALL,
    seed: seedOf(seed, at),
    had,
    only: reachable,
  });
  const { x, read, none, total: inSingapore } = a;
  const ready = !looking && a.ready;
  const spots = ready ? a.spots : NONE;
  const metres = (j: ExploreJudged) =>
    centre ? haversineMetres(centre, { lat: j.card.lat!, lng: j.card.lng! }) : null;
  const nearest = centre && spots.length ? Math.min(...spots.filter((s) => !s.similar).map((s) => metres(s.judged)!)) : 0; // prettier-ignore
  const where = !centre ? '' : before ? `near ${before.name}` : from.length > 1 ? 'fair for all of you' : 'near you'; // prettier-ignore
  // One card for each business, its closest branch, under everything there is only one of (ADR-111).
  const groups = useMemo(
    () => weighed(oneEach(spots, { name: (s) => nameOf(s.judged), kinds: (s) => kindsOf(s.judged), like: (s) => !!s.similar, spot: (s) => spotOnMap(s.judged), metres: (s) => (centre ? haversineMetres(centre, { lat: s.judged.card.lat!, lng: s.judged.card.lng! }) : null), said: quest.vibe }), tune.reach, centre, blind ? null : x.ctx), // prettier-ignore
    [spots, centre, quest.vibe, tune.reach, blind, x.ctx],
  );
  const mine = picks.filter((p) => p.quest === at);
  const [narrow, setNarrow] = useState(false);
  const [view, setView] = useState<'all' | 'map' | 'swipe'>('all');
  // The same places as stops, for the map and the cards.
  const [made] = useState(() => new Date().toISOString());
  const every = useAllBranches(groups.flatMap((g) => g.key ?? []), centre, view === 'map', x.everything, x.alsoHere); // prettier-ignore
  const stops = useMemo(
    () =>
      [
        ...groups
          .filter((g) => view !== 'map' || !g.key || !every.length)
          .map((g) => ({ ...g.item, branches: g.branches })),
        // On the map every branch is where it is; in the list and the cards there is one of each.
        ...(view === 'map' ? every.map((judged) => ({ judged, why: null, label: undefined, branches: 1 })) : []), // prettier-ignore
      ].flatMap(({ judged: j, why, label, branches }) => {
        const c = j.card.item.kind === 'place' ? spotCandidate(j.card.item.place, made) : null;
        return c ? [{ j, why, c, label, branches }] : [];
      }),
    [groups, every, view, made],
  );
  const cards = useMemo(() => stops.map((x) => x.c), [stops]);
  const spotOf = (c: aiPlanner.Candidate) => stops.find((x) => x.c.id === c.id)!;
  const kindOf = (c: aiPlanner.Candidate) => {
    const { j, label } = spotOf(c);
    return label ?? j.lane ?? j.card.niche?.label ?? kindLabel(j.card.placeKind) ?? 'Place';
  };
  /** Swiped this round, oldest first: which, and whether that swipe is what picked it. */
  const [swiped, setSwiped] = useState<readonly { key: string; picked: boolean }[]>([]);
  const left = stops
    .filter(
      ({ j, branches }) =>
        !swiped.some((w) => w.key === j.card.key) &&
        !mine.some((p) => p.key === j.card.key || (branches > 1 && chainKey(p.candidate.name) === chainKey(j.card.name))), // prettier-ignore
    )
    .map((x) => x.c);
  const next = quests[at + 1];
  // The time they have, against what they have picked: staying there, getting between, and home.
  const chosen = picks.map((p) => p.candidate);
  const home = from.length ? (c: aiPlanner.Candidate) => Math.max(...from.map((f) => aiPlanner.tripMinutes(f, c))) : () => 0; // prettier-ignore
  const spent = chosen.length
    ? asDay(chosen).stops.reduce((n, s) => n + s.minutes, 0) +
      chosen.slice(1).reduce((n, c, i) => n + aiPlanner.tripMinutes(chosen[i]!, c), 0) +
      home(chosen[0]!) +
      home(chosen.at(-1)!)
    : 0;
  const over = spent > minutes + 10;
  const columns = width >= 1000 ? 4 : width >= 640 ? 3 : 2;
  const cardWidth = width ? Math.floor((width - space.sm * (columns - 1)) / columns) : 0;
  const based = blind ? [] : [...new Set(spots.flatMap((s) => /^Because you like (.+)$/.exec(s.why ?? '')?.[1] ?? []))]; // prettier-ignore

  /** On or off. False when the day is full. */
  const pick = (j: ExploreJudged): boolean => {
    const key = j.card.key;
    if (picks.some((p) => p.key === key)) {
      set({ picks: picks.filter((p) => p.key !== key) });
      return true;
    }
    if (picks.length >= aiPlanner.MAX_SHARED) {
      toast(`${aiPlanner.MAX_SHARED} stops is a full day. Take one off first.`);
      return false;
    }
    const candidate = j.card.item.kind === 'place' ? spotCandidate(j.card.item.place, new Date().toISOString()) : null; // prettier-ignore
    if (candidate)
      set({ picks: [...picks, { quest: at, key, candidate }].sort((a, b) => a.quest - b.quest) });
    return !!candidate;
  };
  const whom = where === 'fair for all of you' ? 'all of you' : where.replace(/^near /, '') || null;
  const branchesOfIt = (j: ExploreJudged) =>
    openChain(j.card.name, {
      at: lat == null || lng == null ? null : { lat, lng },
      of: whom,
      pick: {
        on: picks.map((p) => p.key.slice(6)),
        toggle: (p, on) => {
          // Read fresh: several can be picked before they come back here.
          const had = useSidequest.getState().picks;
          const key = `place:${p.id}`;
          if (!on) return (set({ picks: had.filter((q) => q.key !== key) }), true);
          if (had.length >= aiPlanner.MAX_SHARED) {
            toast(`${aiPlanner.MAX_SHARED} stops is a full day. Take one off first.`);
            return false;
          }
          const candidate = spotCandidate(p, new Date().toISOString());
          if (candidate) set({ picks: [...had, { quest: at, key, candidate }].sort((m, n) => m.quest - n.quest) }); // prettier-ignore
          return !!candidate;
        },
      },
    });
  /** Any branch of it picked counts as the card being picked. */
  const inPlan = (j: ExploreJudged, key: string | null) =>
    picks.some((p) => p.key === j.card.key || (!!key && chainKey(p.candidate.name) === key));
  const go = () => {
    if (next) set({ at: at + 1 });
    else void plan.make({ shared: asDay(picks.map((p) => p.candidate)), date, begins: setOff });
  };
  const title = quest.vibe.trim() || 'Surprise me';
  return (
    <View style={styles.flex}>
      <Screen>
        <PageContainer padded={false} style={styles.wide}>
          <Text variant="h1" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {quests.length > 1 ? (
            <Text
              variant="overline"
              tone="secondary"
            >{`Sidequest ${at + 1} of ${quests.length}`}</Text>
          ) : null}
          {!ready ? (
            <LoadingCards />
          ) : (
            <>
              <Text tone="secondary" accessibilityLiveRegion="polite">
                {said({
                  read,
                  vibe: quest.vibe,
                  n: groups.length,
                  blind,
                  based,
                  where,
                  total: inSingapore,
                  nearest,
                  none,
                  might: a.might,
                  real: spots.some((s) => !s.similar),
                  time: from.length && long ? sayMinutes(minutes) : null,
                  stretched: a.stretched,
                })}
              </Text>
              {spots.length || narrow ? (
                <View style={styles.wrap}>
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
                  <PillButton
                    size="sm"
                    variant="ghost"
                    iconLeft={SlidersHorizontal}
                    label={narrow ? 'Done' : 'Narrow it down'}
                    onPress={() => setNarrow(!narrow)}
                  />
                </View>
              ) : null}
              {narrow ? (
                <>
                  <HowLong
                    value={long}
                    onChange={(v) => {
                      setCount(PAGE);
                      set({ long: v });
                    }}
                    setOff={aiPlanner.toMin(setOff)}
                    start={typedStart}
                  />
                  <Switches
                    ask={tune}
                    onChange={(p) => {
                      setCount(PAGE);
                      setSwiped([]);
                      set({ tune: { ...tune, ...p } });
                    }}
                  />
                </>
              ) : null}
              {view === 'map' && cards.length ? (
                <MeetMap
                  stopId={String(at)}
                  cards={cards}
                  from={from}
                  after={before}
                  before={picks.filter((p) => p.quest < at).map((p) => p.candidate)}
                  liked={mine.map((p) => p.candidate.id)}
                  onToggle={(c) => pick(spotOf(c).j)}
                  typeOf={kindOf}
                  aboutOf={(c) => aboutPlace(spotOf(c).j.card, x.shared, new Date())}
                  onOpen={(c) => {
                    const { item } = spotOf(c).j.card;
                    if (item.kind === 'place')
                      router.push({ pathname: '/place/[id]', params: { id: item.place.id } });
                  }}
                  date={date}
                  leaveAt={setOff}
                  ownKnown
                  onAsking={setTyping}
                />
              ) : view === 'swipe' && spots.length ? (
                <View style={styles.deck}>
                  {left.length ? (
                    <SwipeDeck
                      cards={left}
                      factsOf={(c) => ({
                        type: kindOf(c),
                        near: null,
                        why: spotOf(c).why
                          ? [
                              {
                                key: spotOf(c).j.personal && !blind ? 'people' : 'known',
                                text: spotOf(c).why!,
                              },
                            ]
                          : [],
                        forWhom: null,
                        branches:
                          spotOf(c).branches > 1
                            ? { n: spotOf(c).branches, onAll: () => branchesOfIt(spotOf(c).j) }
                            : null,
                      })}
                      onSwipe={(c, yes) => {
                        const { j } = spotOf(c);
                        if (yes && !pick(j)) return;
                        setSwiped([...swiped, { key: j.card.key, picked: yes }]);
                      }}
                      onUndo={
                        swiped.length
                          ? () => {
                              const last = swiped.at(-1)!;
                              setSwiped(swiped.slice(0, -1));
                              if (last.picked)
                                set({ picks: picks.filter((p) => p.key !== last.key) });
                            }
                          : null
                      }
                    />
                  ) : (
                    <Card variant="paper" contentStyle={styles.tight}>
                      <Text variant="h3">That’s all of them.</Text>
                      <Text>
                        {mine.length
                          ? `You picked ${mine.length}. Carry on, or add something else.`
                          : 'None of them did it? Add something else.'}
                      </Text>
                    </Card>
                  )}
                </View>
              ) : (
                <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
                  {cardWidth
                    ? groups
                        .slice(0, count)
                        .map(({ item: { judged, why, similar, label }, key, branches }) => (
                          <SpotCard
                            {...(key ? { branches, onBranches: () => branchesOfIt(judged) } : {})}
                            key={judged.card.key}
                            judged={judged}
                            why={why}
                            similar={similar}
                            label={label}
                            far={metres(judged)}
                            of={before ? null : from.length > 1 ? 'the middle' : 'you'}
                            shared={x.shared}
                            width={cardWidth}
                            on={inPlan(judged, key)}
                            onPick={() => pick(judged)}
                            onOpen={() => {
                              if (judged.card.item.kind === 'place')
                            router.push({ pathname: '/place/[id]', params: { id: judged.card.item.place.id } }); // prettier-ignore
                            }}
                          />
                        ))
                    : null}
                </View>
              )}
              {view === 'all' ? (
                <MoreOnScroll left={groups.length - count} onMore={() => setCount(count + PAGE)} />
              ) : null}
              {over ? (
                <Text variant="caption" tone="secondary">
                  {`That’s more than ${sayMinutes(minutes)}${from.length ? ', travel included' : ', and travel to the first one is not counted'}. Take one off, or keep it if you don’t mind.`}
                </Text>
              ) : null}
              {spots.length && quests.length === 1 ? (
                <PillButton
                  label="Can’t decide? Pick for me"
                  variant="ghost"
                  iconLeft={Dices}
                  onPress={() => set({ mode: 'outings', said: [quest.vibe.trim() || 'Anything'], tune: { ...tune, want: quest.vibe.trim() } })} // prettier-ignore
                  style={styles.start}
                />
              ) : null}
              {plan.problem ? (
                <Card variant="paper">
                  <Text role="alert">{plan.problem}</Text>
                </Card>
              ) : null}
            </>
          )}
          <View style={styles.foot} />
        </PageContainer>
      </Screen>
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
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={at ? 'Back to the sidequest before' : 'Change what I asked'}
            onPress={() => set({ at: at ? at - 1 : null })}
            disabled={plan.busy}
            style={styles.prev}
          >
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </PressableScale>
          <View style={styles.flex}>
            <Text
              variant="bodyStrong"
              style={{ color: theme.colors.onBackground }}
              numberOfLines={1}
            >
              {mine.length ? `${mine.length} picked` : 'Pick what you like'}
            </Text>
            <Text variant="caption" tone={over ? 'accent' : 'secondary'} numberOfLines={1}>
              {spent
                ? `About ${sayMinutes(Math.round(spent / 5) * 5)}${long ? ` of ${sayMinutes(minutes)}` : ''}`
                : long
                  ? `You have ${sayMinutes(minutes)}`
                  : 'Take as long as you like'}
            </Text>
          </View>
          <PillButton
            variant={mine.length || (!next && picks.length) ? 'signal' : 'ink'}
            iconRight={next ? ArrowRight : undefined}
            iconLeft={next ? undefined : WandSparkles}
            label={plan.busy ? 'Working out times…' : next ? (mine.length ? 'Next sidequest' : 'Skip') : 'Plan it all'} // prettier-ignore
            onPress={go}
            disabled={plan.busy || !ready || (!next && !picks.length)}
            style={styles.centre}
          />
        </View>
      </View>
    </View>
  );
}

/** What we made of their words, said plainly, so a wrong guess is easy to see. */
function said(p: {
  read: aiPlanner.VibeRead;
  vibe: string;
  n: number;
  blind: boolean;
  based: readonly string[];
  /** "near you", "near the middle of everybody", or nothing when we do not know. */
  where: string;
  /** How many of it there are in Singapore, when they named a thing. */
  total: number;
  /** Metres to the closest of the thing itself. */
  nearest: number;
  /** They named an exact thing and we hold none. */
  none: boolean;
  /** Likely places, and none that says it has it. */
  might: boolean;
  /** How long they have, when travel is counted in it. */
  time: string | null;
  /** Nothing fitted exactly, so these are the nearest to it. */
  stretched: string | null;
  /** At least some of these are the very thing they said. */
  real: boolean;
}): string {
  const { read: r, vibe, n, based, where } = p;
  if (!n) return 'Say it another way and we’ll look again.';
  if (p.stretched) return `${p.stretched === 'time' && p.time ? `These take a bit longer than ${p.time} with the trip, closest first.` : 'These are the closest we have to all of that.'}`; // prettier-ignore
  const count = `${n === 1 ? '1 place' : `${n} places`}${where ? `, starting ${where}` : ''}`;
  const about = based.length ? ` Based on what you like: ${based.slice(0, 3).join(', ')}${based.length > 3 ? ' and more' : ''}.` : p.blind ? ' Your interests are not used.' : ''; // prettier-ignore
  const far = where && p.nearest > 3000 && p.nearest < Infinity ? ` The closest is ${Math.round(p.nearest / 1000)} km away.` : ''; // prettier-ignore
  const few =
    r.how !== 'feeling' && p.total && p.total < COMMON
      ? ` We know ${p.total} of these in all of Singapore.`
      : '';
  if (p.none) return `We don’t know any place for “${vibe.trim()}” yet. These ${n} are the closest thing to it${where ? `, starting ${where}` : ''}.`; // prettier-ignore
  if (p.might) return `We can’t tell who has “${vibe.trim()}”. These are the likeliest places${where ? `, starting ${where}` : ''}, so ring before you go.${far}`; // prettier-ignore
  if (!vibe.trim()) return `${count}.${about}`;
  if (r.how === 'feeling' && p.total) {
    const first = where ? (where === 'near you' ? ', closest first' : `, starting ${where}`) : '';
    return `${p.total <= n ? `All ${n} places` : `${n} of the ${p.total} places`} we know that fit${p.time ? ` in ${p.time}, travel included` : ''}${first}.${far}${about}`; // prettier-ignore
  }
  if (r.how === 'thing' || ((r.how === 'guess' || r.how === 'none') && p.real)) return `${n} places for “${vibe.trim()}”${where === 'near you' ? ', closest first' : where ? `, starting ${where}` : ''}.${far}${few}${about}`; // prettier-ignore
  if (r.how === 'ai' || r.how === 'guess') {
    const kinds = r.activities.slice(0, 4).flatMap((k) => ACTIVITY_BY_KEY.get(k)?.label.toLowerCase() ?? []); // prettier-ignore
    return `We took that as ${kinds.join(', ')}. ${count}.${far}${about}`;
  }
  return `${count}, for ${r.took!.toLowerCase()}.${far}${few}${about}`;
}

const styles = StyleSheet.create({
  title: { paddingTop: space.md },
  page: { gap: space.md, maxWidth: 880 },
  wide: { gap: space.sm, maxWidth: 1120 },
  gap: { gap: space.sm },
  tight: { gap: space.xs },
  deck: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  start: { alignSelf: 'flex-start' },
  centre: { alignSelf: 'center' },
  foot: { height: 72 },
  prev: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sticky: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: space.md,
  },
  bar: {
    width: '100%',
    maxWidth: 520,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: 30,
    borderWidth: 1,
  },
});
