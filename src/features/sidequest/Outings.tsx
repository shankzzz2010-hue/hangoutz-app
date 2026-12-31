import {
  readHowLong,
  sayMinutes,
  aiPlanner,
  haversineMetres,
  hear,
  makeOutings,
  fitsAsk,
  seededRandom,
  swapStop,
  type Outing,
} from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ArrowLeft,
  Card,
  Dices,
  KindArt,
  kindIcon,
  LayoutGrid,
  LoadingCards,
  PageContainer,
  PillButton,
  PressableScale,
  RefreshCw,
  Screen,
  SearchBar,
  Text,
  WandSparkles,
} from '@/components';
import { lift, surfaceStyle } from '@/components/glass';
import { loadOpenPlaces } from '@/features/aiplanner/device';
import { Reply, Said } from '@/features/ask/Bubbles';
import { Care } from '@/features/ask/Care';
import { Switches } from '@/features/ask/Switches';
import { useAnswer, whereOf } from '@/features/ask/useAnswer';
import { topicLook } from '@/features/explore/topicStyle';
import type { ExploreJudged } from '@/features/explore/useExplore';
import { formatDistance } from '@/features/places/nearMe';
import { useDraft } from '@/features/planpage/draftStore';
import { useStarts } from '@/features/planpage/useFrom';
import { useMakePlan } from '@/features/planpage/useMakePlan';
import { openToPlace } from '@/lib/backend/openPlaces';
import { useNow } from '@/lib/useNow';
import { palette, radius, space, useTheme } from '@/theme';

import { nearRows } from './around';
import { spotCandidate, setOffAt } from './spots';
import { useSidequest } from './store';

type Mine = Outing<ExploreJudged>;
const NONE: ReadonlySet<string> = new Set();
const spell = (n: number) => (n === 1 ? 'One idea' : `${n} ideas`);

/**
 * One outing, decided for them (ADR-103): behind "Pick for me", never in the way of the places. Any
 * stop can be swapped, another one dealt, or every place chosen by hand.
 */
export function Outings() {
  const { quests, blind, long, tune, said, set } = useSidequest();
  const theme = useTheme();
  const plan = useMakePlan();
  const now = useNow();
  const date = useDraft((s) => s.date);
  const startTime = useDraft((s) => s.startTime);
  const today = aiPlanner.sgDateOf(new Date(now));
  const late = new Date(now + 8 * 3_600_000).getUTCHours() >= 20;
  const day = date ?? (late ? aiPlanner.addDays(today, 1) : today);
  const setOff = startTime ?? setOffAt(day, now);
  const { from, looking } = useStarts(null, false);
  const minutes = readHowLong(long || '3h', aiPlanner.toMin(setOff)) ?? 180;
  // Door to door for whoever has the longest way, or only the time out when nobody said.
  const trip = from.length
    ? (j: ExploreJudged) =>
        Math.max(
          ...from.map((f) => aiPlanner.tripMinutes(f, { lat: j.card.lat!, lng: j.card.lng! })),
        )
    : null;
  const spot = aiPlanner.centreOf({ after: null, from });
  const lat = tune.near?.lat ?? spot?.lat ?? null;
  const lng = tune.near?.lng ?? spot?.lng ?? null;
  const at = useMemo(() => (lat == null || lng == null ? null : { lat, lng }), [lat, lng]);
  const [seed, setSeed] = useState(() => Date.now() % 100_000);
  /** Shown already: "three more" is never one of these. */
  const [had, setHad] = useState<ReadonlySet<string>>(NONE);
  const [typed, setTyped] = useState('');
  const a = useAnswer(tune, {
    at,
    from: tune.near ? undefined : from,
    mine: !blind,
    seed,
    batches: 2,
  });
  const rows = useQuery({
    queryKey: ['open-rows'],
    queryFn: async () => (await loadOpenPlaces()) ?? [],
    staleTime: Infinity,
  });
  const ready = !looking && a.ready && !!rows.data;
  const { alsoHere, everything } = a.x;
  const dealt = useMemo<Mine[]>(() => {
    if (!ready) return [];
    const ours = everything.filter((j) => j.card.kind === 'place' && !j.card.openData && j.card.lat != null); // prettier-ignore
    const seen = new Map<string, readonly ExploreJudged[]>();
    return makeOutings(a.spots, {
      minutes,
      trip,
      wanted: a.wanted,
      today: a.x.today,
      had,
      random: seededRandom(seed),
      count: 1,
      fits: (j) => fitsAsk(whereOf(j), tune),
      around: (j) => {
        const key = j.card.key;
        if (!seen.has(key)) {
          const p = { lat: j.card.lat!, lng: j.card.lng! };
          seen.set(key, [...ours.filter((x) => haversineMetres(p, { lat: x.card.lat!, lng: x.card.lng! }) < 2200), ...alsoHere(nearRows(rows.data ?? [], p).map(openToPlace), true)]); // prettier-ignore
        }
        return seen.get(key)!;
      },
    });
    // Dealt once for these answers: a heart or a clock tick does not change what is on the table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, a.spots, minutes, from.length, had, seed]);
  const [edits, setEdits] = useState<Record<string, Mine>>({});
  const outings = dealt.map((o) => edits[o.key] ?? o);

  const reset = () => {
    setHad(NONE);
    setEdits({});
  };
  const say = () => {
    const t = typed.trim();
    if (!t) return;
    setTyped('');
    reset();
    if (/^(more|again|another|others?|next|something else|different|re ?roll|three more|show me (more|others))$/i.test(t)) return again(); // prettier-ignore
    const next = hear(tune, t, a.x.today);
    const fresh = next.want !== tune.want;
    set({ tune: next, said: fresh ? [t] : [...said, t].slice(-4), quests: [{ vibe: next.want, read: null }] }); // prettier-ignore
  };
  function again() {
    setHad(new Set([...had, ...outings.flatMap((o) => o.stops.map((s) => s.judged.card.key))]));
    setEdits({});
    setSeed(seed + 1);
  }
  const far = (o: Mine) => {
    const p = { lat: o.stops[0]!.judged.card.lat!, lng: o.stops[0]!.judged.card.lng! };
    if (tune.near) return `${formatDistance(haversineMetres(tune.near, p))} from ${tune.near.name}`;
    if (from.length > 1) return `${formatDistance(Math.max(...from.map((f) => haversineMetres(f, p))))} for whoever is furthest`; // prettier-ignore
    return at ? `${formatDistance(haversineMetres(at, p))} from you` : null;
  };
  const go = (o: Mine) => {
    const made = new Date().toISOString();
    const stops = o.stops.flatMap((s) => {
      const c = s.judged.card.item.kind === 'place' ? spotCandidate(s.judged.card.item.place, made) : null; // prettier-ignore
      return c ? [{ kind: 'activity' as const, minutes: s.minutes, candidate: c }] : [];
    });
    void plan.make({ shared: { timeOfDay: 'any', stops }, date: day, begins: setOff });
  };
  const vibe = quests[0]?.vibe.trim() ?? '';
  const kinds = a.wanted.slice(0, 4).map((w) => w.label.toLowerCase());
  const took = kinds.length ? `${kinds.slice(0, -1).join(', ')}${kinds.length > 1 ? ' and ' : ''}${kinds.at(-1)}` : ''; // prettier-ignore

  return (
    <Screen>
      <PageContainer padded={false} style={styles.page}>
        <View style={styles.head}>
          <PressableScale
            onPress={() => set({ mode: 'pick', at: 0, quests: [{ vibe: tune.want, read: null }] })}
            accessibilityRole="button"
            accessibilityLabel="Back to all the places"
            style={styles.back}
          >
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </PressableScale>
          <Text variant="h1" accessibilityRole="header" style={styles.flex}>
            Your sidequest
          </Text>
        </View>
        <SearchBar
          value={typed}
          onChangeText={setTyped}
          onSubmit={say}
          send
          label="Reply"
          placeholder="Cheaper, closer, outdoors, something else"
        />
        <View style={styles.tight}>
          {said.map((s, i) => (
            <Said key={i}>{s}</Said>
          ))}
          {a.care ? (
            <Care />
          ) : (
            <Reply>
              <Text>
                {!ready
                  ? 'Putting one together…'
                  : outings.length
                    ? `${spell(outings.length)} for ${sayMinutes(minutes)}${trip ? ', travel included' : ', not counting travel'}${vibe && took ? `. I took “${vibe}” as ${took}` : ''}. Swap any stop you don’t like.`
                    : had.size
                      ? 'That’s all I have for this one. Try another vibe, or go further.'
                      : a.none || !a.spots.length
                        ? `I don’t know what to do with “${vibe}” yet, and I won’t guess. Try a feeling like bored, chill or something weird.`
                        : trip
                          ? `Nothing fits in ${sayMinutes(minutes)} once you count getting there and back. Give it longer, or keep it close.`
                          : 'Nothing near these goes together well enough. Try going further, or pick the places yourself.'}
              </Text>
              {ready && a.none && outings.length ? (
                <Text variant="caption" tone="secondary">
                  {`I don’t know a place for “${vibe}” itself, so these are only similar.`}
                </Text>
              ) : null}
            </Reply>
          )}
        </View>
        {a.care ? null : (
          <>
            <Switches
              ask={tune}
              onChange={(p) => {
                reset();
                set({ tune: { ...tune, ...p } });
              }}
            />
            {!ready ? <LoadingCards /> : null}
            {outings.map((o) => (
              <OutingCard
                key={o.key}
                outing={o}
                far={far(o)}
                busy={plan.busy}
                onSwap={(i) => setEdits({ ...edits, [o.key]: swapStop(o, i, { minutes, trip }) })}
                onGo={() => go(o)}
              />
            ))}
            {plan.problem ? (
              <Card variant="paper">
                <Text role="alert">{plan.problem}</Text>
              </Card>
            ) : null}
            {ready ? (
              <View style={styles.wrap}>
                {outings.length ? (
                  <PillButton
                    label="Another one"
                    iconLeft={Dices}
                    variant="ghost"
                    onPress={again}
                  />
                ) : null}
                <PillButton
                  label="See all the places"
                  iconLeft={LayoutGrid}
                  variant="ghost"
                  onPress={() => set({ mode: 'pick', at: 0, picks: [], quests: [{ vibe: tune.want, read: null }] })} // prettier-ignore
                />
              </View>
            ) : null}
            <Text variant="caption" tone="secondary">
              I don’t have opening hours for most places, so check before you go.
            </Text>
          </>
        )}
      </PageContainer>
    </Screen>
  );
}

function OutingCard(props: {
  outing: Mine;
  far: string | null;
  busy: boolean;
  onSwap: (i: number) => void;
  onGo: () => void;
}) {
  const { outing: o, far } = props;
  const { dark, colors } = useTheme();
  const total = o.stops.reduce((n, s) => n + s.minutes + s.walk / 70, 0);
  const area = o.stops[0]!.judged.card.area;
  return (
    <View {...lift} testID="outing" style={[styles.card, surfaceStyle(dark)]}>
      <View style={styles.cardHead}>
        <Text variant="h2">
          {o.stops
            .map((s, i) => (i ? s.what.charAt(0).toLowerCase() + s.what.slice(1) : s.what))
            .join(', then ')}
        </Text>
        <Text variant="caption" tone="secondary">
          {[
            area,
            o.there == null
              ? `${sayMinutes(Math.round(total / 5) * 5)} out`
              : `about ${o.there} min there, ${sayMinutes(Math.round(total / 5) * 5)} out, ${o.back} min home`,
            far,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      {o.stops.map((s, i) => {
        const { card } = s.judged;
        const place = card.item.kind === 'place' ? card.item.place : null;
        const photo = place && !place.photoRepresentative ? (place.photoThumbUrl ?? place.photoUrl) : null; // prettier-ignore
        const look = topicLook(card.topic);
        const art = kindIcon(card.niche?.key, card.placeKind, card.kinds) ?? { icon: look.icon, hue: look.tint[0] }; // prettier-ignore
        return (
          <View key={card.key} style={[styles.stop, { borderTopColor: colors.line }]}>
            <PressableScale
              onPress={() => place && router.push({ pathname: '/place/[id]', params: { id: place.id } })} // prettier-ignore
              accessibilityRole="button"
              accessibilityHint="Opens the place"
              style={styles.stopIn}
            >
              <View style={styles.thumb}>
                {photo ? (
                  <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} accessibilityLabel="" /> // prettier-ignore
                ) : (
                  <KindArt
                    icon={art.icon}
                    hue={art.hue}
                    size={20}
                    style={StyleSheet.absoluteFill}
                  />
                )}
              </View>
              <View style={styles.flex}>
                <Text variant="h3" numberOfLines={2}>
                  {card.name}
                </Text>
                <Text variant="caption" tone="secondary">
                  {[
                    s.what,
                    `about ${s.minutes} min`,
                    s.walk ? `${formatDistance(s.walk)} away` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            </PressableScale>
            {i && s.others.length ? (
              <PressableScale
                onPress={() => props.onSwap(i)}
                accessibilityRole="button"
                accessibilityLabel={`Swap ${card.name}`}
                style={styles.swap}
              >
                <RefreshCw size={18} color={dark ? palette.signalOnDark : palette.signalText} />
              </PressableScale>
            ) : null}
          </View>
        );
      })}
      <PillButton
        label={props.busy ? 'Working out times…' : 'Let’s do this'}
        iconLeft={WandSparkles}
        variant="signal"
        onPress={props.onGo}
        disabled={props.busy}
        style={styles.go}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md, maxWidth: 760 },
  head: { flexDirection: 'row', alignItems: 'center', paddingTop: space.sm },
  back: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  tight: { gap: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  card: { borderRadius: radius.card, overflow: 'hidden' },
  cardHead: { padding: space.md, paddingBottom: space.sm, gap: 2 },
  stop: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  stopIn: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, paddingLeft: space.md }, // prettier-ignore
  thumb: { width: 56, height: 56, borderRadius: radius.sm, overflow: 'hidden' },
  swap: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  go: { margin: space.md, alignSelf: 'stretch' },
});
