import {
  aiPlanner,
  dayMonthOf,
  kindOf as cardKind,
  oneEach,
  typedChain,
  type Ask,
  type Grouped,
  type Spot,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ChipGroup,
  errorMessage,
  LayoutGrid,
  MapIcon,
  PillButton,
  Plus,
  PressableScale,
  Skeleton,
  Text,
  Users,
  useToast,
  WandSparkles,
} from '@/components';
import { SignInNeeded, useRequireSignIn } from '@/features/auth/useRequireSignIn';
import { FilmsRow } from '@/features/explore/FilmsRow';
import { townPoint } from '@/features/explore/discoverCards';
import type { Place } from '@/lib/backend';
import { aboutPlace } from '@/features/map/AboutPlace';
import { openChain } from '@/features/chains/openChain';
import { nameOf, useAllBranches } from '@/features/chains/useAllBranches';
import type { ExploreJudged } from '@/features/explore/useExplore';
import { useNoteMissing } from '@/features/finds/useNoteMissing';
import { MeetMap, type Starter } from '@/features/planpage/MeetMap';
import { PeopleSheet } from '@/features/planpage/PeopleSheet';
import { useStarts } from '@/features/planpage/useFrom';
import { useNearMe } from '@/features/places/nearMe';
import { useMakePlan } from '@/features/planpage/useMakePlan';
import { SpotCard } from '@/features/sidequest/SpotCard';
import { asDay, spotCandidate } from '@/features/sidequest/spots';
import { useMyBasics, useToggleHeart } from '@/lib/queries';
import { radius, space, useTheme } from '@/theme';

import { Reply, Said } from './Bubbles';
import { Care } from './Care';
import { replyTo } from './reply';
import { Switches } from './Switches';
import { useAnswer } from './useAnswer';

const NOBODY: Starter[] = [];
const NO_STOPS: [] = [];
const BEST = 3;
const MORE = 20;
/** More than this on one map helps nobody, and an old phone cannot draw it. */
const MOST_PINS = 1200;
/** A day out, not a list. */
const MOST_STOPS = 6;

/** "17 Dec to 31 Jan", not the way a database writes it. */
const whenOf = ({ card: c }: ExploreJudged) => {
  if (!c.startsOn) return c.whenText ?? null;
  const from = dayMonthOf(c.startsOn);
  return c.endsOn && c.endsOn !== c.startsOn ? `${from} to ${dayMonthOf(c.endsOn)}` : from;
};

/** Where "near me" is: their own spot on this device, or the middle of their town if that is off. */
export function useHere(on: boolean) {
  const { me, locating, locate } = useNearMe();
  const looked = useNearMe((s) => s.town);
  const own = useMyBasics().data?.homeArea ?? null;
  const home = looked ?? own;
  const town = useMemo(() => (home ? townPoint(home) : null), [home]);
  return { here: on ? (me ?? town) : null, exact: !!me, town, locating, locate };
}

/**
 * Explore's answer (ADR-100): what they said, what we say back, the same few switches every time, the
 * three best, and then all of it. Anything that is only similar is under its own heading.
 */
export function AnswerView(props: {
  ask: Ask;
  /** Everything said so far, oldest first. */
  said: readonly string[];
  onAsk: (patch: Partial<Ask>) => void;
  onNearMe: (on: boolean) => void;
  onOver: () => void;
  width: number;
}) {
  const { ask, said, width } = props;
  const theme = useTheme();
  const toast = useToast();
  const { guard, signedIn } = useRequireSignIn();
  const toggleHeart = useToggleHeart();
  const { here, exact, town, locating } = useHere(ask.me);
  const [asking, setAsking] = useState(false);
  const [onMap, setAskingOnMap] = useState(false);
  const [made] = useState(() => new Date().toISOString());
  // Everyone's start. With people coming, their trips decide, not one spot (ADR-101).
  const { from: starts, looking } = useStarts(here && exact ? here : null, asking || onMap);
  const from = starts.length > 1 ? starts : NOBODY;
  const group = from.length > 1;
  const middle = group ? aiPlanner.middleOf(from) : null;
  const at = middle ?? here ?? ask.near;
  const whom = group ? 'whoever is furthest' : here ? (exact ? 'you' : (town?.name ?? 'you')) : (ask.near?.name ?? null); // prettier-ignore
  const a = useAnswer(ask, { at, from, mine: true });
  const [more, setMore] = useState({ of: ask, n: 1 });
  const pages = more.of === ask ? more.n : 1;
  const [view, setView] = useState<'list' | 'map'>('list');
  const [picks, setPicks] = useState<ExploreJudged[]>([]);
  const plan = useMakePlan();

  const real = a.spots.filter((s) => !s.similar);
  const like = a.spots.filter((s) => s.similar);
  // One card for each business, its closest branch, under everything there is only one of (ADR-111).
  const gather = (js: readonly Spot<ExploreJudged>[], stay = false) =>
    oneEach(js, { name: (s) => nameOf(s.judged), metres: (s) => a.metres(s.judged), said: ask.want, stay }); // prettier-ignore
  const looked = real.slice(0, BEST + pages * MORE);
  const sorted = gather(looked);
  const alone = sorted.filter((g) => !g.key || typedChain(ask.want, g.key));
  const many = sorted.filter((g) => !alone.includes(g));
  const taken = new Set(sorted.flatMap((g) => g.key ?? []));
  const akin = gather(like, true).filter((g) => !g.key || !taken.has(g.key));
  const best = (real.length ? alone : akin).slice(0, BEST);
  const others = real.length ? akin : akin.slice(BEST);
  const shown = real.length ? alone.slice(BEST) : [];
  // Only similar ones join once everything real has been seen, and never a wall of them.
  const alike = looked.length === real.length ? others.slice(0, Math.max(9, pages * MORE - looked.length)) : []; // prettier-ignore
  const near = real.map((s) => a.metres(s.judged)).filter((m) => m != null);
  useNoteMissing(
    signedIn &&
      a.ready &&
      !real.length &&
      a.read.how !== 'feeling' &&
      ask.want.split(' ').length <= 4 &&
      !/\d{3,}/.test(ask.want)
      ? ask.want
      : null,
  );

  const columns = width >= 1000 ? 4 : width >= 640 ? 3 : 2;
  const cardWidth = width ? Math.floor((width - space.sm * (columns - 1)) / columns) : 0;
  const bestWidth = width >= 640 ? Math.floor((width - space.sm * 2) / 3) : width;
  const [now] = useState(() => new Date());
  const open = (j: ExploreJudged) =>
    j.card.item.kind === 'place'
      ? router.push({ pathname: '/place/[id]', params: { id: j.card.item.place.id } })
      : router.push({ pathname: '/listing/[id]', params: { id: j.card.item.listing.id } });
  const pick = (j: ExploreJudged) => {
    if (picks.some((p) => p.card.key === j.card.key))
      return setPicks(picks.filter((p) => p.card.key !== j.card.key));
    if (picks.length >= MOST_STOPS) return toast(`${MOST_STOPS} stops is a full day.`);
    setPicks([...picks, j]);
  };
  /** Why this one is up here: how close, how rare, and who likes it. */
  const reason = (j: ExploreJudged, why: string | null, i: number) => {
    const friends = a.x.friends.get(j.card.key) ?? [];
    if (friends.length) return `${friends[0]!.displayName.split(' ')[0]}${friends.length > 1 ? ` and ${friends.length - 1} more like` : ' likes'} this`; // prettier-ignore
    if (real.length === 1) return 'The only one we know in Singapore';
    const m = a.metres(j);
    if (m != null && m === Math.min(...near))
      return group ? 'Fairest for all of you' : `Closest to ${whom}`;
    return why ?? (i === 0 && real.length ? 'Best match' : null);
  };
  const pickBranch = (p: Place, on: boolean) => {
    const key = `place:${p.id}`;
    const j = a.spots.find((s) => s.judged.card.key === key)?.judged ?? a.x.alsoHere([p], true)[0];
    if (!j || (on && picks.length >= MOST_STOPS)) {
      if (j) toast(`${MOST_STOPS} stops is a full day.`);
      return false;
    }
    setPicks((had) => (on ? [...had.filter((x) => x.card.key !== key), j] : had.filter((x) => x.card.key !== key))); // prettier-ignore
    return true;
  };
  const card = (
    { item: s, key, branches }: Grouped<Spot<ExploreJudged>>,
    w: number,
    i: number | null,
  ) => {
    // prettier-ignore
    const { judged: j } = s;
    const id = j.card.item.kind === 'place' ? j.card.item.place.id : null;
    return (
      <SpotCard
        key={j.card.key}
        judged={j}
        why={i == null ? s.why : reason(j, s.why, i)}
        similar={s.similar}
        label={s.label}
        far={a.metres(j)}
        of={whom}
        shared={a.x.shared}
        width={w}
        on={picks.some((p) => p.card.key === j.card.key)}
        onPick={() => pick(j)}
        onOpen={() => open(j)}
        {...(key
          ? {
              branches,
              onBranches: () =>
                openChain(j.card.name, {
                  tab: 'ideas',
                  at,
                  of: group ? 'all of you' : whom,
                  pick: { on: picks.map((p) => p.card.key.slice(6)), toggle: pickBranch },
                }),
            }
          : {})}
        find={{
          hearted: !!id && a.x.hearts.has(id),
          onHeart: async (on) => {
            if (!signedIn) {
              guard('heart places', () => undefined)();
              throw new SignInNeeded();
            }
            try {
              if (id) await toggleHeart(id, on);
            } catch (e) {
              toast(errorMessage(e));
              throw e;
            }
          },
        }}
      />
    );
  };
  const listed = [...best, ...shown, ...many, ...alike];
  // The map has every branch of them, each where it is.
  const every = useAllBranches(listed.flatMap((g) => g.key ?? []), at, view === 'map', a.x.everything, a.x.alsoHere); // prettier-ignore
  const pins = [
    ...listed.filter((g) => !g.key || !every.length).map((g) => g.item.judged),
    ...every,
  ].slice(0, MOST_PINS);
  const cards = pins.flatMap((j) => {
    const c = j.card.item.kind === 'place' ? spotCandidate(j.card.item.place, made) : null;
    return c ? [{ j, c }] : [];
  });

  return (
    <View style={styles.box}>
      <View style={styles.thread}>
        {said.map((s, i) => (
          <Said key={i}>{s}</Said>
        ))}
        {a.care ? (
          <Care />
        ) : (
          <Reply>
            <Text>
              {!a.ready
                ? 'Looking through every place I know…'
                : ask.events || (!ask.want && ask.days)
                  ? a.events.length
                    ? `${a.events.length === 1 ? 'One thing is' : `${a.events.length} things are`} on that I know of.`
                    : 'I don’t know of anything on then.'
                  : replyTo({
                      sorts: [...new Set(a.spots.flatMap((x) => x.label ?? []))],
                      ask,
                      read: a.read,
                      total: Math.max(a.total, real.length),
                      shown: a.spots.length,
                      none: a.none,
                      stretched: a.stretched,
                      might: a.might,
                      sureOpen: a.sureOpen,
                      today: a.x.today,
                      similar: like.length,
                      priced: a.priced,
                      nearest: near.length ? Math.min(...near) : null,
                      whom,
                    })}
            </Text>
            {a.ready && (!a.spots.length || a.none) && ask.want ? (
              <PillButton
                size="sm"
                variant="ghost"
                label="Look further than my own list"
                onPress={() => router.push({ pathname: '/plan/ai', params: { idea: ask.want } })}
                style={styles.start}
              />
            ) : null}
          </Reply>
        )}
      </View>
      {a.care ? null : (
        <>
          <Switches
            ask={ask}
            onChange={props.onAsk}
            onNearMe={props.onNearMe}
            locating={locating}
          />
          <View style={styles.people}>
            <PillButton
              size="sm"
              variant={group ? 'signal' : 'ghost'}
              iconLeft={Users}
              label={
                looking
                  ? 'Finding everyone…'
                  : group
                    ? `${from.length} people coming`
                    : 'Add people'
              }
              onPress={() => setAsking(true)}
            />
            <Text variant="caption" tone="secondary" style={styles.flex}>
              {group
                ? 'Ranked by everybody’s trip, not only yours.'
                : 'Say where friends set off from, and I’ll find somewhere fair.'}
            </Text>
          </View>
          <PeopleSheet
            visible={asking}
            onClose={() => setAsking(false)}
            ownKnown={!!here && exact}
          />
          {!a.ready ? (
            <View style={styles.grid}>
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} width={bestWidth || '100%'} height={190} radius={radius.card} />
              ))}
            </View>
          ) : null}
          {a.ready && a.events.length ? (
            <View style={styles.list}>
              <Text variant="h2" accessibilityRole="header">
                Happening
              </Text>
              {a.events.map((j) => (
                <PressableScale
                  key={j.card.key}
                  onPress={() => open(j)}
                  accessibilityRole="button"
                  style={[styles.event, { borderColor: theme.colors.line, backgroundColor: theme.colors.raised }]} // prettier-ignore
                >
                  <Text variant="bodyStrong">{j.card.name}</Text>
                  <Text variant="caption" tone="secondary">
                    {[whenOf(j), j.card.area].filter(Boolean).join(' · ')}
                  </Text>
                </PressableScale>
              ))}
            </View>
          ) : null}
          {a.ready ? <FilmsRow query={ask.want} /> : null}
          {a.ready && listed.length ? (
            <>
              {cards.length ? (
                <ChipGroup
                  options={[
                    { value: 'list', label: 'List', icon: LayoutGrid },
                    { value: 'map', label: 'Map', icon: MapIcon },
                  ]}
                  selected={[view]}
                  multiple={false}
                  accessibilityLabel="How to look through them"
                  onChange={(v) => v[0] && setView(v[0] as typeof view)}
                />
              ) : null}
              {view === 'map' ? (
                <MeetMap
                  stopId="explore"
                  cards={cards.map((c) => c.c)}
                  from={starts}
                  after={null}
                  before={NO_STOPS}
                  liked={picks.map(
                    (p) => cards.find((c) => c.j.card.key === p.card.key)?.c.id ?? '',
                  )}
                  onToggle={(c) => pick(cards.find((x) => x.c.id === c.id)!.j)}
                  onOpen={(c) => open(cards.find((x) => x.c.id === c.id)!.j)}
                  aboutOf={(c) =>
                    aboutPlace(cards.find((x) => x.c.id === c.id)!.j.card, a.x.shared, now)
                  }
                  typeOf={(c) => cardKind(cards.find((x) => x.c.id === c.id)!.j)}
                  date={a.x.today}
                  leaveAt={null}
                  ownKnown={!!here && exact}
                  onAsking={setAskingOnMap}
                />
              ) : (
                <>
                  {best.length ? (
                    <Text variant="h2" accessibilityRole="header">
                      {!real.length
                        ? 'Not it, but similar'
                        : real.length > BEST
                          ? 'Start with these'
                          : real.length === 1
                            ? 'The only one'
                            : 'All there is'}
                    </Text>
                  ) : null}
                  <View style={styles.grid}>{best.map((s, i) => card(s, bestWidth, i))}</View>
                  {shown.length ? (
                    <>
                      <Text variant="h2" accessibilityRole="header">
                        More that match
                      </Text>
                      <View style={styles.grid}>{shown.map((s) => card(s, cardWidth, null))}</View>
                    </>
                  ) : null}
                  {many.length ? (
                    <>
                      <Text variant="h2" accessibilityRole="header">
                        More than one branch
                      </Text>
                      <Text variant="caption" tone="secondary">
                        {at
                          ? `One of each: the branch ${group ? 'fairest for all of you' : `closest to ${whom}`}. Tap it for all of them.`
                          : 'One of each. Tap it for all of them.'}
                      </Text>
                      <View style={styles.grid}>{many.map((s) => card(s, cardWidth, null))}</View>
                    </>
                  ) : null}
                  {alike.length ? (
                    <>
                      <Text variant="h2" accessibilityRole="header">
                        {real.length ? 'Not it, but similar' : 'More like that'}
                      </Text>
                      <View style={styles.grid}>{alike.map((s) => card(s, cardWidth, null))}</View>
                    </>
                  ) : null}
                </>
              )}
              {looked.length < real.length || alike.length < others.length ? (
                <PillButton
                  label={`Show ${MORE} more`}
                  variant="ghost"
                  iconLeft={Plus}
                  onPress={() => setMore({ of: ask, n: pages + 1 })}
                  style={styles.start}
                />
              ) : null}
              <Text variant="caption" tone="secondary">
                I only know the opening hours shown on a card, so check before you go.
              </Text>
            </>
          ) : null}
          {picks.length ? (
            <View
              style={[
                styles.plan,
                { borderColor: theme.colors.line, backgroundColor: theme.colors.raised },
              ]}
            >
              <Text variant="bodyStrong" style={styles.flex} numberOfLines={2}>
                {picks.map((p) => p.card.name).join(', ')}
              </Text>
              <PillButton
                variant="signal"
                iconLeft={WandSparkles}
                label={
                  plan.busy
                    ? 'Working out times…'
                    : picks.length === 1
                      ? 'Plan it'
                      : `Plan these ${picks.length}`
                }
                disabled={plan.busy}
                onPress={() => {
                  const now = new Date().toISOString();
                  const cs = picks.flatMap((p) => (p.card.item.kind === 'place' ? (spotCandidate(p.card.item.place, now) ?? []) : [])); // prettier-ignore
                  void plan.make({ shared: asDay(cs) });
                }}
              />
            </View>
          ) : null}
        </>
      )}
      <PillButton
        label="Start over"
        variant="ghost"
        size="sm"
        onPress={props.onOver}
        style={styles.start}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.md },
  thread: { gap: space.xs },
  list: { gap: space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  start: { alignSelf: 'flex-start' },
  flex: { flex: 1, minWidth: 0 },
  people: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  event: { borderWidth: 1, borderRadius: radius.sm, padding: space.sm, gap: 2, minHeight: 44 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.sm,
  },
});
