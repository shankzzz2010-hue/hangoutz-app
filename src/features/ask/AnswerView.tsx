import {
  asksForPlain,
  aiPlanner,
  dayMonthOf,
  kindOf as cardKind,
  nichenessOf,
  NICHE_ENOUGH,
  oneEach,
  properWords,
  typedChain,
  type Ask,
  type Grouped,
  type Spot,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  errorMessage,
  MoreOnScroll,
  PillButton,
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
import { kindsOf, nameOf, spotOf, useAllBranches } from '@/features/chains/useAllBranches';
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
import { layout, radius, space, useTheme } from '@/theme';

import { Care } from './Care';
import { lineTo, notesTo } from './reply';
import { Switches } from './Switches';
import { useAnswer } from './useAnswer';

const NOBODY: Starter[] = [];
const NO_STOPS: [] = [];
/** Two rows on a phone. */
const BEST = 4;
const NO_VOTES = { hearts: new Map<string, number>(), popular: new Set<string>() };
/** Drawn at a time, as they scroll. */
const PAGE = 24;
/** Batches of fifty: everything we know. */
const ALL = 30;
/** More than this on one map helps nobody, and an old phone cannot draw it. */
const MOST_PINS = 2500;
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
  /** One of them taken off again. */
  onUnsay: (i: number) => void;
  onNearMe: (on: boolean) => void;
  width: number;
  /** Behind the floating button, like all of Explore. */
  view: 'list' | 'map';
}) {
  const { ask, said, width, view } = props;
  const theme = useTheme();
  const toast = useToast();
  const { guard, signedIn } = useRequireSignIn();
  const toggleHeart = useToggleHeart();
  const { here, exact, town } = useHere(ask.me);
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
  const a = useAnswer(ask, { at, from, mine: true, batches: ALL });
  const [picks, setPicks] = useState<ExploreJudged[]>([]);
  const [seen, setSeen] = useState({ of: ask, n: PAGE });
  const count = seen.of === ask ? seen.n : PAGE;
  const plan = useMakePlan();

  const real = a.spots.filter((s) => !s.similar);
  const like = a.spots.filter((s) => s.similar);
  const said_ = properWords(ask.want);
  // One card for each business, its closest branch, and everything generic last (ADR-111, 114).
  const sorted = oneEach(a.spots, { name: (s) => nameOf(s.judged), spot: (s) => spotOf(s.judged), metres: (s) => a.metres(s.judged), kinds: (s) => kindsOf(s.judged), like: (s) => s.similar, said: said_ }); // prettier-ignore
  /** A business they typed the name of is what they asked for, never a pick of ours. */
  const typed = sorted.filter((g) => g.key && typedChain(said_, g.key));
  const may = asksForPlain(said_) ? [] : sorted.filter((g) => !g.item.similar);
  const own = may.filter((g) => g.plain === 0);
  const few = may.filter((g) => g.plain === 1);
  // Of the closest ones, those we can say something for come first.
  const proven = (g: (typeof own)[number]) => nichenessOf(g.item.judged, NO_VOTES).total >= NICHE_ENOUGH; // prettier-ignore
  const round = own.slice(0, 20);
  // Never a long way off when the same thing is close.
  const metresOf = (g: (typeof own)[number]) => a.metres(g.item.judged) ?? 0;
  const closeBy = Math.max(2500, 2 * Math.min(...round.map(metresOf)));
  const first = (g: (typeof own)[number]) => proven(g) && metresOf(g) <= closeBy;
  const ours = own.length ? [...round.filter(first), ...round.filter((g) => !first(g))] : few;
  const best = (typed.length ? typed : ours.length ? ours : sorted)
    .slice(0, BEST)
    // Whichever they are, the closest of them is first (ADR-115).
    .sort((g, h) => metresOf(g) - metresOf(h));
  const title = typed.length ? 'What you asked for' : ours.length ? 'Our picks' : 'The closest we have'; // prettier-ignore
  const others = sorted.filter((g) => !best.includes(g));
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

  const columns = width >= 1000 ? 5 : width >= 760 ? 4 : width >= 540 ? 3 : 2;
  const cardWidth = width ? Math.floor((width - space.sm * (columns - 1)) / columns) : 0;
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
  const listed = [...best, ...others];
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

  const reply = {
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
  };
  // The soonest first. It is only "now" when something really is, today or in the next two weeks.
  const events = [...a.events].sort((x, y) => (x.card.startsOn ?? '9').localeCompare(y.card.startsOn ?? '9')); // prettier-ignore
  const soon = new Date(Date.parse(a.x.today) + 14 * 86_400_000).toISOString().slice(0, 10);
  const nowOn = !!events[0]?.card.startsOn && events[0].card.startsOn <= soon;
  return (
    <View style={styles.box}>
      {a.care ? (
        <Care />
      ) : (
        <>
          <Text
            variant="caption"
            tone="secondary"
            numberOfLines={1}
            accessibilityLiveRegion="polite"
          >
            {!a.ready
              ? 'Looking through every place I know…'
              : ask.events || (!ask.want && ask.days)
                ? a.events.length
                  ? `${a.events.length} ${a.events.length === 1 ? 'thing' : 'things'} on that I know of`
                  : 'I don’t know of anything on then'
                : lineTo(reply)}
          </Text>
          <Switches
            ask={ask}
            said={said}
            onUnsay={props.onUnsay}
            onChange={(patch) => {
              props.onAsk(patch);
              // "Close by" means close to them, so it asks where that is.
              if (patch.reach === 'close' && !ask.near && !here) props.onNearMe(true);
            }}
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
            <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.flex}>
              {group ? 'Fairest for everybody first.' : 'They don’t need an account.'}
            </Text>
          </View>
          <PeopleSheet
            visible={asking}
            onClose={() => setAsking(false)}
            ownKnown={!!here && exact}
          />
          {!a.ready ? (
            <View style={styles.grid}>
              {Array.from({ length: columns * 2 }, (_, i) => (
                <Skeleton key={i} width={cardWidth || '48%'} height={150} radius={radius.card} />
              ))}
            </View>
          ) : view === 'map' && cards.length ? (
            <MeetMap
              stopId="explore"
              // Adding people has its own line on this page.
              bare={from.length < 2}
              cards={cards.map((c) => c.c)}
              from={starts}
              after={null}
              before={NO_STOPS}
              liked={picks.map((p) => cards.find((c) => c.j.card.key === p.card.key)?.c.id ?? '')}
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
              {events.length ? (
                <>
                  <Text variant="h3" accessibilityRole="header">
                    {nowOn ? 'Happening now' : 'Coming up'}
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.bleed}
                    contentContainerStyle={styles.rail}
                  >
                    {events.map((j) => (
                      <PressableScale
                        key={j.card.key}
                        onPress={() => open(j)}
                        accessibilityRole="button"
                        style={[styles.event, { borderColor: theme.colors.line, backgroundColor: theme.colors.raised }]} // prettier-ignore
                      >
                        <Text variant="bodyStrong" numberOfLines={2}>
                          {j.card.name}
                        </Text>
                        <Text variant="caption" tone="accent" numberOfLines={1}>
                          {[whenOf(j) ?? 'Dates not out yet', j.card.area]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </PressableScale>
                    ))}
                  </ScrollView>
                </>
              ) : null}
              <FilmsRow query={ask.want} />
              {best.length ? (
                <>
                  <Text variant="h3" accessibilityRole="header">
                    {title}
                  </Text>
                  <View style={styles.grid}>{best.map((s, i) => card(s, cardWidth, i))}</View>
                </>
              ) : null}
              {others.length ? (
                <>
                  <Text variant="h3" accessibilityRole="header">
                    Other relevant places
                  </Text>
                  <View style={styles.grid}>
                    {others.slice(0, count).map((s) => card(s, cardWidth, null))}
                  </View>
                  <MoreOnScroll
                    left={others.length - count}
                    onMore={() => setSeen({ of: ask, n: count + PAGE })}
                  />
                </>
              ) : null}
              {(!a.spots.length || a.none) && ask.want ? (
                <PillButton
                  size="sm"
                  variant="ghost"
                  label="Look further than my own list"
                  onPress={() => router.push({ pathname: '/plan/ai', params: { idea: ask.want } })}
                  style={styles.start}
                />
              ) : null}
              {a.spots.length ? (
                <Text variant="caption" tone="secondary">
                  {notesTo(reply)}
                </Text>
              ) : null}
            </>
          )}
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
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  bleed: { marginHorizontal: -layout.screenPadding },
  rail: { gap: space.sm, paddingHorizontal: layout.screenPadding },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  start: { alignSelf: 'flex-start' },
  flex: { flex: 1, minWidth: 0 },
  people: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  event: { width: 170, borderWidth: 1, borderRadius: radius.sm, padding: space.sm, gap: 2 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.sm,
  },
});
