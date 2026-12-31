import type { Ask } from '@kaki/shared';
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
  useToast,
  WandSparkles,
} from '@/components';
import { SignInNeeded, useRequireSignIn } from '@/features/auth/useRequireSignIn';
import { FilmsRow } from '@/features/explore/FilmsRow';
import { townPoint } from '@/features/explore/discoverCards';
import type { ExploreJudged } from '@/features/explore/useExplore';
import { useNoteMissing } from '@/features/finds/useNoteMissing';
import { LiveMap, type LiveSpot } from '@/features/map/LiveMap';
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

const BEST = 3;
const MORE = 20;
/** A day out, not a list. */
const MOST_STOPS = 6;

/** Where "near me" is: their own spot on this device, or the middle of their town if that is off. */
export function useHere(on: boolean) {
  const { me, locating, locate } = useNearMe();
  const home = useMyBasics().data?.homeArea ?? null;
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
  const at = here ?? ask.near;
  const whom = here ? (exact ? 'you' : (town?.name ?? 'you')) : (ask.near?.name ?? null);
  const a = useAnswer(ask, { at, mine: true });
  const [more, setMore] = useState({ of: ask, n: 1 });
  const pages = more.of === ask ? more.n : 1;
  const [view, setView] = useState<'list' | 'map'>('list');
  const [picks, setPicks] = useState<ExploreJudged[]>([]);
  const plan = useMakePlan();

  const real = a.spots.filter((s) => !s.similar);
  const like = a.spots.filter((s) => s.similar);
  const best = (real.length ? real : like).slice(0, BEST);
  const rest = real.slice(BEST);
  const others = real.length ? like : like.slice(BEST);
  const shown = rest.slice(0, pages * MORE);
  // Only similar ones join once everything real has been seen, and never a wall of them.
  const alike = shown.length === rest.length ? others.slice(0, Math.max(9, pages * MORE - shown.length)) : []; // prettier-ignore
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
    if (m != null && m === Math.min(...near)) return `Closest to ${whom}`;
    return why ?? (i === 0 && real.length ? 'Best match' : null);
  };
  const card = (s: (typeof a.spots)[number], w: number, i: number | null) => {
    const { judged: j } = s;
    const id = j.card.item.kind === 'place' ? j.card.item.place.id : null;
    return (
      <SpotCard
        key={j.card.key}
        judged={j}
        why={i == null ? s.why : reason(j, s.why, i)}
        similar={s.similar}
        far={a.metres(j)}
        of={whom}
        shared={a.x.shared}
        width={w}
        on={picks.some((p) => p.card.key === j.card.key)}
        onPick={() => pick(j)}
        onOpen={() => open(j)}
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
  const pins = [...best, ...shown, ...alike];
  const spots = pins.map<LiveSpot>(({ judged: { card: c } }) => ({ id: c.key, lat: c.lat!, lng: c.lng!, label: c.name, tag: c.name })); // prettier-ignore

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
                      ask,
                      read: a.read,
                      total: a.total || real.length,
                      shown: a.spots.length,
                      none: a.none,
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
                    {[j.card.startsOn ?? j.card.whenText, j.card.area].filter(Boolean).join(' · ')}
                  </Text>
                </PressableScale>
              ))}
            </View>
          ) : null}
          {a.ready ? <FilmsRow query={ask.want} /> : null}
          {a.ready && best.length ? (
            <>
              {spots.length > 1 ? (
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
                <View style={styles.map}>
                  <LiveMap
                    spots={spots}
                    room={{ w: 34, h: 34 }}
                    rest="dots"
                    selected={null}
                    night={theme.dark}
                    what={spots.length === 1 ? 'place' : 'places'}
                    onPinPress={(id) => {
                      const s = pins.find((p) => p.judged.card.key === id);
                      if (s) open(s.judged);
                    }}
                    fitKey={spots.map((s) => s.id).join()}
                    fitTo={spots}
                  />
                </View>
              ) : (
                <>
                  <Text variant="h2" accessibilityRole="header">
                    {!real.length
                      ? 'Not it, but similar'
                      : real.length > BEST
                        ? 'Start with these'
                        : real.length === 1
                          ? 'The only one'
                          : 'All there is'}
                  </Text>
                  <View style={styles.grid}>{best.map((s, i) => card(s, bestWidth, i))}</View>
                  {shown.length ? (
                    <>
                      <Text variant="h2" accessibilityRole="header">
                        More that match
                      </Text>
                      <View style={styles.grid}>{shown.map((s) => card(s, cardWidth, null))}</View>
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
              {shown.length < rest.length || alike.length < others.length ? (
                <PillButton
                  label={`Show ${MORE} more`}
                  variant="ghost"
                  iconLeft={Plus}
                  onPress={() => setMore({ of: ask, n: pages + 1 })}
                  style={styles.start}
                />
              ) : null}
              <Text variant="caption" tone="secondary">
                I don’t have opening hours for most places, so check before you go.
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
  map: { height: 520, borderRadius: radius.card, overflow: 'hidden' },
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
