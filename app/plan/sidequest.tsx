import {
  ACTIVITY_BY_KEY,
  aiPlanner,
  clock12,
  EMPTY_EXPLORE_FILTERS,
  kindLabel,
  haversineMetres,
  seededRandom,
  sidequestSpots,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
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
  PageContainer,
  PillButton,
  Plus,
  PressableScale,
  RotateCcw,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
  WandSparkles,
} from '@/components';
import { glassStyle } from '@/components/glass';
import { useTastes } from '@/features/auth/useTastes';
import { useExplore, type ExploreJudged } from '@/features/explore/useExplore';
import { FLOATING_SPACE } from '@/features/nav/FloatingTabs';
import { WithTabs } from '@/features/nav/WithTabs';
import { useDraft } from '@/features/planpage/draftStore';
import { MeetMap } from '@/features/planpage/MeetMap';
import { PlanModes } from '@/features/planpage/PlanModes';
import { Unfinished } from '@/features/planpage/Unfinished';
import { SwipeDeck } from '@/features/planpage/SwipeDeck';
import { useFrom } from '@/features/planpage/useFrom';
import { useMakePlan } from '@/features/planpage/useMakePlan';
import { When } from '@/features/planpage/When';
import { PlaceField } from '@/features/planpage/WhereField';
import { Remove, Who } from '@/features/planpage/Who';
import { SpotCard } from '@/features/sidequest/SpotCard';
import { asDay, seedOf, setOffAt, spotCandidate } from '@/features/sidequest/spots';
import { useSidequest, type Quest } from '@/features/sidequest/store';
import { useNearTick } from '@/features/sidequest/useNearTick';
import { useNearMe } from '@/features/places/nearMe';
import { backend } from '@/lib/backend';
import { useMyBasics } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { space, useTheme } from '@/theme';

/**
 * "Give me a sidequest" (ADR-087): a feeling, a vibe, something broad, or nothing at all, as many as
 * they like. Each brings twenty real places to pick from, and the picks become a day in that order,
 * from their door and back. Surprise me stays the wheel; this is the one you plan with.
 */
export default function SidequestScreen() {
  const at = useSidequest((s) => s.at);
  return <WithTabs>{at === null ? <Asking /> : <Picking key={at} at={at} />}</WithTabs>;
}

const FEW = 11;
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
  const { quests, blind, nearMe, set } = useSidequest();
  const { from, ask } = useDraft();
  const profile = useTastes();
  const { today, date, setOff } = useDay();
  const [busy, setBusy] = useState(false);
  const [noStart, setNoStart] = useState(false);
  const [added, setAdded] = useState(0);
  const [all, setAll] = useState(false);
  const home = useMyBasics().data?.homeArea ?? null;
  const me = useNearMe((s) => s.me);
  const near = useNearTick(home);
  useEffect(() => {
    if (home && !useDraft.getState().fromTouched && !useDraft.getState().from) ask({ from: home });
  }, [home, ask]);
  const change = (i: number, vibe: string) =>
    set({ quests: quests.map((q, n) => (n === i ? { vibe, read: null } : q)) });
  const care = quests.some((q) => aiPlanner.needsCare(q.vibe));
  const last = quests.length - 1;
  const likes = profile ? profile.interests.length + profile.customInterests.length : 0;

  async function go() {
    if (!from.trim()) {
      setNoStart(true);
      return;
    }
    setBusy(true);
    const reads = quests.map((q) => aiPlanner.readVibe(q.vibe));
    const ask = quests.map((q, i) => (q.vibe.trim() && aiPlanner.needsAi(reads[i]!) ? q.vibe.trim().slice(0, aiPlanner.MAX_VIBE) : '')); // prettier-ignore
    const ai = ask.some(Boolean) ? await backend.aiPlanner.vibes(ask).catch(() => []) : [];
    const next: Quest[] = quests.map((q, i) => ({
      vibe: q.vibe,
      read: ask[i] && ai[i]?.length ? { activities: ai[i]!, took: q.vibe.trim(), how: 'ai' } : reads[i]!, // prettier-ignore
    }));
    setBusy(false);
    set({ quests: next, at: 0, picks: [] });
  }

  return (
    <Screen>
      <PageContainer padded={false} style={styles.page}>
        <ScreenHeader inline title="Plan your day" fallback="/home" />
        <PlanModes at="sidequest" />
        {/* Also opens the list a finished sidequest is kept in. */}
        <Unfinished limit={1} />
        <View style={styles.gap}>
          <Text variant="h2" accessibilityRole="header">
            What’s the vibe?
          </Text>
          <Text tone="secondary">
            A feeling, a mood or something broad. Leave it empty and we surprise you. You pick from
            20 real places for each one, and we plan them in this order.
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
        <View style={styles.pair}>
          <View style={styles.half}>
            <Checkbox checked={nearMe} onChange={(v) => void near.toggle(v)} label="Near me" />
            <Text variant="caption" tone="secondary" accessibilityLiveRegion="polite">
              {!nearMe
                ? 'Tick this for places close to where you are now.'
                : near.locating
                  ? 'Finding you…'
                  : me
                    ? 'Only places within about 2.5 km, or 5 km if there are few. Your location stays on this device.'
                    : `Around ${home}, measured from its middle, because we could not get your exact spot.`}
            </Text>
          </View>
          <View style={styles.half}>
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
        </View>
        {care ? null : (
          <>
            <When date={date} today={today} finish={false} starts={clock12(setOff)} />
            <View style={styles.tight}>
              <PlaceField
                label="Set off from, and come home to"
                value={from}
                onChange={(v) => {
                  setNoStart(false);
                  ask({ from: v, fromTouched: true });
                }}
                placeholder="Address, postal code or station"
                exact
              />
              {noStart ? (
                <Text variant="caption" tone="accent" role="alert">
                  Say where you set off from, so the way there and back home is in the plan. A town
                  is enough.
                </Text>
              ) : null}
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
              disabled={busy || near.locating}
            />
          </>
        )}
      </PageContainer>
    </Screen>
  );
}

/** Somebody who writes this needs a person, not a day out. */
function Care() {
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" role="alert">
        That sounds really heavy. You don’t have to carry it alone.
      </Text>
      <Text>
        If you might hurt yourself or are in danger now, call 995. To talk to someone at any hour,
        free, call Samaritans of Singapore on 1767, or the national mindline on 1771. Telling
        someone you trust today helps too.
      </Text>
      <View style={styles.wrap}>
        <PillButton
          label="Call 1767"
          variant="signal"
          onPress={() => void Linking.openURL('tel:1767')}
        />
        <PillButton
          label="Call 1771"
          variant="ink"
          onPress={() => void Linking.openURL('tel:1771')}
        />
      </View>
      <Text variant="caption" tone="secondary">
        What you wrote stays on this page. We don’t save it or send it anywhere.
      </Text>
    </Card>
  );
}

function Picking({ at }: { at: number }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { quests, blind, nearMe, picks, set } = useSidequest();
  const plan = useMakePlan();
  const { date, setOff } = useDay();
  const quest = quests[at]!;
  const read = quest.read ?? aiPlanner.readVibe(quest.vibe);
  const x = useExplore(
    nearMe ? 'near' : 'you',
    EMPTY_EXPLORE_FILTERS,
    read.activities,
    aiPlanner.nameIn(quest.vibe, read),
  );
  const [seed] = useState(() => Date.now());
  const [round, setRound] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const [width, setWidth] = useState(0);
  const before = picks.filter((p) => p.quest < at).at(-1)?.candidate ?? null;
  // Settled for a round: a pick must not deal the cards again under someone's thumb.
  const [taken] = useState(() => picks.filter((p) => p.quest !== at).map((p) => p.key));
  const ready = !x.pending && !x.looking && !x.finding;
  const spots = useMemo(
    () =>
      ready
        ? sidequestSpots<ExploreJudged>(x.everything, {
            wanted: read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []),
            mine: !blind,
            cheap: read.cheap,
            said: aiPlanner.nameIn(quest.vibe, read),
            today: x.today,
            had: new Set([...taken, ...seen]),
            around: nearMe && x.near ? { lat: x.near.lat, lng: x.near.lng } : null,
            near: before ? { lat: before.lat, lng: before.lng } : null,
            random: seededRandom(seedOf(seed, at, round)),
          })
        : [],
    // Dealt once a round. What loads later, or a heart, does not move the cards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, round, blind],
  );
  const named = aiPlanner.nameIn(quest.vibe, read);
  /** The nearest thing there is, when nothing they asked for is close by. */
  const nearest = nearMe && x.near && named ? Math.min(...spots.map(({ judged: { card } }) => haversineMetres(x.near!, { lat: card.lat!, lng: card.lng! }))) : 0; // prettier-ignore
  const mine = picks.filter((p) => p.quest === at);
  const [view, setView] = useState<'all' | 'map' | 'swipe'>('all');
  // The same twenty as stops, for the map and the cards.
  const [made] = useState(() => new Date().toISOString());
  const stops = useMemo(
    () =>
      spots.flatMap(({ judged: j, why }) => {
        const c = j.card.item.kind === 'place' ? spotCandidate(j.card.item.place, made) : null;
        return c ? [{ j, why, c }] : [];
      }),
    [spots, made],
  );
  const cards = useMemo(() => stops.map((x) => x.c), [stops]);
  const spotOf = (c: aiPlanner.Candidate) => stops.find((x) => x.c.id === c.id)!;
  const kindOf = (c: aiPlanner.Candidate) => {
    const { j } = spotOf(c);
    return j.lane ?? j.card.niche?.label ?? kindLabel(j.card.placeKind) ?? 'Place';
  };
  const [typing, setTyping] = useState(false);
  const from = useFrom(null, typing);
  /** Swiped this round, oldest first: which, and whether that swipe is what picked it. */
  const [swiped, setSwiped] = useState<readonly { key: string; picked: boolean }[]>([]);
  const left = stops.filter(({ j }) => !swiped.some((w) => w.key === j.card.key) && !mine.some((p) => p.key === j.card.key)).map((x) => x.c); // prettier-ignore
  const next = quests[at + 1];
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
  const deal = () => {
    const keep = new Set(mine.map((p) => p.key));
    set({ picks: picks.filter((p) => p.quest !== at || keep.has(p.key)) });
    setSeen(new Set([...seen, ...spots.map((s) => s.judged.card.key)]));
    setSwiped([]);
    setRound(round + 1);
  };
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
                {said(
                  read,
                  quest.vibe,
                  spots.length,
                  blind,
                  based,
                  nearMe ? (x.exact ? 'near you' : `around ${x.town}`) : '',
                  nearest > 5000 && nearest < Infinity ? nearest : 0,
                )}
              </Text>
              {spots.length ? (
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
              ) : null}
              {view === 'map' && cards.length ? (
                <MeetMap
                  stopId={`${at}/${round}`}
                  cards={cards}
                  from={from}
                  after={before}
                  before={picks.filter((p) => p.quest < at).map((p) => p.candidate)}
                  liked={mine.map((p) => p.candidate.id)}
                  onToggle={(c) => pick(spotOf(c).j)}
                  typeOf={kindOf}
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
                          ? `You picked ${mine.length}. Carry on, or see 20 others.`
                          : 'None of them did it? See 20 others.'}
                      </Text>
                    </Card>
                  )}
                </View>
              ) : (
                <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
                  {cardWidth
                    ? spots.map(({ judged, why }) => (
                        <SpotCard
                          key={judged.card.key}
                          judged={judged}
                          why={why}
                          shared={x.shared}
                          width={cardWidth}
                          on={picks.some((p) => p.key === judged.card.key)}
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
              <PillButton
                label={spots.length ? 'Give me 20 others' : 'Start again'}
                variant="ghost"
                iconLeft={RotateCcw}
                onPress={
                  spots.length
                    ? deal
                    : () => {
                        setSeen(new Set());
                        setRound(round + 1);
                      }
                }
                style={styles.start}
              />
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
          <Text
            variant="bodyStrong"
            style={[styles.flex, { color: theme.colors.onBackground }]}
            numberOfLines={1}
          >
            {mine.length ? `${mine.length} picked` : 'Pick what you like'}
          </Text>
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
function said(
  r: aiPlanner.VibeRead,
  vibe: string,
  n: number,
  blind: boolean,
  based: readonly string[],
  /** "near you", when they asked for that. */
  where: string,
  /** Metres to the nearest, when none is within reach. */
  beyond: number,
): string {
  if (!n)
    return where
      ? `We know nothing else like that ${where}. Try another vibe, or go back and untick “Near me”.`
      : 'You have seen everything we know for this one.';
  if (beyond)
    return `None within 5 km ${where}. ${n === 1 ? 'This is the nearest' : `These ${n} are the nearest`}, from ${Math.round(beyond / 1000)} km away.`;
  const count = `${n === 1 ? '1 place' : `${n} places`}${where ? ` ${where}` : ''}`;
  const about = based.length ? ` Based on what you like: ${based.slice(0, 3).join(', ')}${based.length > 3 ? ' and more' : ''}.` : blind ? ' Your interests are not used.' : ''; // prettier-ignore
  if (!vibe.trim()) return `${count}, dealt at random.${about}`;
  if (r.how === 'none') return `We couldn’t place “${vibe.trim()}”, so here are ${count} at random.${about}`; // prettier-ignore
  if (r.how === 'ai' || r.how === 'guess') {
    const kinds = r.activities.slice(0, 4).flatMap((k) => ACTIVITY_BY_KEY.get(k)?.label.toLowerCase() ?? []); // prettier-ignore
    return `We took that as ${kinds.join(', ')}. ${count}.${about}`;
  }
  return `${count} for ${r.took!.toLowerCase()}.${about}`;
}

const styles = StyleSheet.create({
  title: { paddingTop: space.md },
  page: { gap: space.md, maxWidth: 880 },
  wide: { gap: space.sm, maxWidth: 1120 },
  gap: { gap: space.sm },
  tight: { gap: space.xs },
  // Side by side on every screen, phones too.
  pair: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  half: { flex: 1, minWidth: 0, gap: space.xs },
  deck: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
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
