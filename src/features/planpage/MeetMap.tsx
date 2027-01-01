import { aiPlanner } from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  BottomSheet,
  Heart,
  MapPin,
  PillButton,
  PressableScale,
  Sparkles,
  Text,
  Users,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { GOOGLE_MAP_READY } from '@/features/map/GoogleRouteMap';
import { AboutPlace, type About } from '@/features/map/AboutPlace';
import { LiveMap, type LiveSpot } from '@/features/map/LiveMap';
import type { MapMeet, MapPath } from '@/features/map/mapHtml';
import { backend, isDemo } from '@/lib/backend';
import { palette, radius, space, useTheme } from '@/theme';

import { costOf } from './draftPage';
import { MetList } from './MetList';
import { openPhotos, PlaceArt } from './OptionTile';
import { stars } from './StopSheet';
import { Who } from './Who';

type Candidate = aiPlanner.Candidate;
export type Starter = { name: string; lat: number; lng: number };

/** One colour a person, bright enough for the night map. Ink text is readable on all of them. */
export const PEOPLE = [
  '#FF7A5C',
  '#5BB8FF',
  '#3DDC97',
  '#E68BFF',
  '#FFCB4D',
  '#6EE7E0',
  '#FF8FB8',
  '#B8E04A',
  '#C7B8FF',
] as const;
const ROOM = { w: 34, h: 34 };
/** A gentle curve in to the middle: plainly a picture of coming together, not a road. */
export function curveTo(a: aiPlanner.Point, b: aiPlanner.Point): [number, number][] {
  const mid = { lat: (a.lat + b.lat) / 2 - (b.lng - a.lng) * 0.18, lng: (a.lng + b.lng) / 2 + (b.lat - a.lat) * 0.18 }; // prettier-ignore
  return Array.from({ length: 61 }, (_, i) => {
    const t = i / 60;
    const on = (x: number, y: number, z: number) =>
      (1 - t) ** 2 * x + 2 * t * (1 - t) * y + t * t * z;
    return [on(a.lat, mid.lat, b.lat), on(a.lng, mid.lng, b.lng)];
  });
}
const PAD = { top: 64, right: 48, bottom: 72, left: 48 };

/** The same list until what is in it changes, so the map never redraws for nothing. */
function useSame<T>(value: T, key: string): T {
  const [had, setHad] = useState({ key, value });
  if (had.key === key) return had.value;
  setHad({ key, value });
  return value;
}
function useSettled<T>(value: T, ms: number): T {
  const [now, setNow] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setNow(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return now;
}

/** "Mei starts near Tampines MRT": said in words as well as drawn. */
const near = (p: aiPlanner.Point) => {
  const s = aiPlanner.nearStationName(p);
  return s ? `, near ${s}` : '';
};
const whose = (n: string) => (/^you$/i.test(n) ? 'Your start' : `${n}’s start`);

/**
 * Picking on a map (ADR-080): everyone's start, every place that fits, and one line each to the
 * place being looked at, by that person's quickest way. Opening it shows how the middle is found:
 * everybody's reach grows at one speed until all of it meets.
 */
export function MeetMap(props: {
  stopId: string;
  /** Best first. */
  cards: readonly Candidate[];
  from: readonly Starter[];
  /** The place before this one. From the second activity on, near means near this (ADR-082). */
  after: (aiPlanner.Point & { name: string }) | null;
  /** Every place chosen so far, in the day's order, numbered on the map. */
  before: readonly (aiPlanner.Point & { name: string })[];
  liked: readonly string[];
  onToggle: (c: Candidate) => void;
  typeOf: (c: Candidate) => string;
  /** What we know of it. Left out: what the candidate itself carries. */
  aboutOf?: (c: Candidate) => About;
  date: string;
  leaveAt: string | null;
  /** Their own start came with the plan, so only friends are asked about here. */
  ownKnown: boolean;
  onAsking: (open: boolean) => void;
  /** Without the line about who is coming: the page has one. */
  bare?: boolean;
  /** Opens the place's own page. */
  onOpen?: (c: Candidate) => void;
}) {
  const { stopId, date } = props;
  const liked = useSame(props.liked, props.liked.join());
  const theme = useTheme();
  const { status } = useAuth();
  const session = status === 'ready' || status === 'guest';
  const { height } = useWindowDimensions();
  const cards = useSame(props.cards, props.cards.map((c) => c.id).join());
  const starts = JSON.stringify(props.from);
  const from = useSame(props.from, starts);
  const before = useSame(props.before, JSON.stringify(props.before.map((b) => [b.name, b.lat])));
  const after = useSame(props.after, props.after ? `${props.after.name}/${props.after.lat}` : '');
  const [asking, setAsking] = useState(false);
  /** Several places under one pin, to choose from. */
  const [stack, setStack] = useState<readonly string[]>([]);
  const [looking, setLooking] = useState<{ stop: string; id: string } | null>(null);
  const ask = (open: boolean) => {
    setAsking(open);
    props.onAsking(open);
  };

  const tags = useMemo(() => aiPlanner.meetTags(cards, from, after), [cards, from, after]);
  const tapped = looking?.stop === stopId ? cards.find((c) => c.id === looking.id) : undefined;
  const look = (id: string | null) => {
    if (id) setStack([]);
    setLooking(id ? { stop: stopId, id } : null);
  };
  /** Who travels: everybody from home to the first place, then all together from the last one. */
  const legsFrom = useMemo<readonly (Starter & { color: string })[]>(
    () =>
      after
        ? [{ name: after.name, lat: after.lat, lng: after.lng, color: palette.gold }]
        : from.map((p, i) => ({ ...p, color: PEOPLE[i % PEOPLE.length]! })),
    [after, from],
  );
  const travellers = JSON.stringify(legsFrom);

  const meet = useMemo<(MapMeet & { near: string | null }) | null>(() => {
    const m = after ? null : aiPlanner.middleOf(from);
    if (!m || m.km < 0.3) return null;
    const near = aiPlanner.nearStationName(m);
    return {
      near,
      at: { lat: m.lat, lng: m.lng },
      km: m.km,
      label: near ? `The middle, near ${near}` : 'The middle',
      points: from.map((p, i) => ({
        lat: p.lat,
        lng: p.lng,
        color: PEOPLE[i % PEOPLE.length]!,
        path: curveTo(p, m),
      })),
    };
  }, [from, after]);

  // Opening the map shows only the people first, their lines coming together in the middle. It always
  // plays to the end: something tapped meanwhile opens when it is over, never on top of it (ADR-100).
  const google = cards.some((c) => c.provider === 'google_places');
  const [met, setMet] = useState<string | null>(null);
  const meeting = !!meet && met !== starts && !asking && (!google || GOOGLE_MAP_READY);
  // Nothing is chosen until they choose it, so every pin starts out the same.
  const at = meeting ? null : (tapped ?? null);
  useEffect(() => {
    if (!meeting) return;
    const t = setTimeout(() => setMet(starts), 9000);
    return () => clearTimeout(t);
  }, [meeting, starts]);

  const to = useSettled(at, 350);
  const leaveAt = /^([01]\d|2[0-3]):[0-5]\d$/.test(props.leaveAt ?? '') ? props.leaveAt! : '12:00';
  const routes = useQuery({
    // Where people start stays in this page's memory and goes when it does.
    queryKey: ['pick-ways', date, leaveAt, to?.id, travellers],
    queryFn: () =>
      backend.aiPlanner.fan(
        date,
        { id: 'to', lat: to!.lat, lng: to!.lng, leaveAt },
        legsFrom.map((p, i) => ({ id: `from-${i}`, lat: p.lat, lng: p.lng, leaveAt })),
      ),
    enabled: !!to && legsFrom.length > 0 && !isDemo && session,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
  });
  const legs = to?.id === at?.id ? routes.data : undefined;
  const waiting = to?.id !== at?.id || routes.isFetching;
  /** Each person's trip to it: the real way when we have it, else about how long. */
  const trips = legsFrom.map((p, i) => {
    const leg = legs?.[i];
    const points = (leg?.segments ?? []).flatMap((s) =>
      s.path ? aiPlanner.decodePath(s.path) : [],
    );
    const real = points.length > 1;
    return {
      ...p,
      points,
      real,
      minutes: real ? leg!.minutes : at ? aiPlanner.tripMinutes(p, at) : 0,
      how: real ? leg!.note.replace(' (OneMap route)', '') : null,
    };
  });
  const drawn = `${at?.id}/${travellers}/${waiting ? 'wait' : trips.map((t) => t.points.length).join()}`;
  const paths = useSame<MapPath[]>(
    at && !waiting
      ? trips.map((t) => ({
          points: t.real
            ? t.points
            : [
                [t.lat, t.lng],
                [at.lat, at.lng],
              ],
          color: t.color,
          guess: !t.real,
        }))
      : [],
    drawn,
  );

  const spots = useMemo<LiveSpot[]>(
    () => [
      ...from.map((p, i) => ({
        id: `from-${i}`,
        lat: p.lat,
        lng: p.lng,
        label: `${whose(p.name)}${near(p)}`,
        person: true,
        glyph: p.name.slice(0, 1).toUpperCase(),
        tag: whose(p.name),
        color: PEOPLE[i % PEOPLE.length]!,
      })),
      ...(meeting ? [] : before).map((b, i) => ({
        id: `done-${i}`,
        lat: b.lat,
        lng: b.lng,
        label: `Activity ${i + 1}, ${b.name}`,
        person: true,
        glyph: String(i + 1),
        tag: b.name,
        color: palette.gold,
      })),
      ...(meeting ? [] : cards).map((c) => {
        const tip = tags.get(c.id)?.text;
        return {
          id: c.id,
          lat: c.lat,
          lng: c.lng,
          label: [c.name, tip].filter(Boolean).join('. '),
          tag: c.name,
          ...(tip ? { tip } : {}),
          ...(liked.includes(c.id) ? { liked: true } : {}),
        };
      }),
    ],
    [from, before, cards, tags, liked, meeting],
  );
  const some = cards.length > 50 ? cards.slice(0, 50) : cards;
  const fitTo = useMemo(
    // Later on the day is in one part of town: homes stay marked, but need not all be in view.
    () => (after ? [after, ...some] : meeting ? from : [...from, ...some]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [from, cards, after, meeting],
  );
  const on = !!at && liked.includes(at.id);
  const real = trips.some((t) => t.real);

  const tag = at ? tags.get(at.id) : undefined;
  const rated = at ? stars(at) : null;

  return (
    <View style={styles.gap}>
      {props.bare ? null : (
        <View style={styles.row}>
          <Text tone="secondary" style={styles.flex}>
            {after
              ? `Near ${after.name} this time, so the day flows.`
              : from.length > 1
                ? meet
                  ? `${theme.dark ? 'White' : 'Red'} ring: your exact middle${meet.near ? `, near ${meet.near}` : ''}.`
                  : 'Everyone starts close together.'
                : 'Add anyone and where they set off from, and the map finds the middle. They don’t need an account.'}
          </Text>
          <PillButton
            size="sm"
            variant={from.length > 1 || after ? 'ghost' : 'signal'}
            iconLeft={Users}
            label={from.length > 1 ? 'Who’s coming' : 'Add people'}
            onPress={() => ask(true)}
          />
        </View>
      )}
      {tags.size ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tags}
        >
          {[...tags].map(([id, t]) => (
            <PillButton
              key={id}
              size="sm"
              variant={at?.id === id ? 'ink' : 'ghost'}
              iconLeft={t.key === 'best' ? Sparkles : MapPin}
              label={t.text}
              accessibilityLabel={`${t.text}: ${cards.find((c) => c.id === id)?.name}`}
              onPress={() => look(at?.id === id ? null : id)}
            />
          ))}
        </ScrollView>
      ) : null}
      <View style={[styles.map, { height: Math.min(700, Math.max(480, height * 0.66)) }]}>
        {google && !GOOGLE_MAP_READY ? (
          <Text tone="white" style={styles.none}>
            These places came from Google, and Google’s map is not set up here. The list has them
            all.
          </Text>
        ) : (
          <LiveMap
            spots={spots}
            room={ROOM}
            // Every branch of every business is a lot of pins: those with no room yet are dots.
            rest={cards.length > 400 ? 'hide' : cards.length > 80 ? 'dots' : 'same'}
            onStack={(ids) => {
              look(null);
              setStack(ids);
            }}
            what={cards.length === 1 ? 'place' : 'places'}
            google={google}
            night={theme.dark}
            selected={at?.id ?? null}
            onPinPress={(id) =>
              id.startsWith('from-') && !meeting
                ? ask(true)
                : id.startsWith('done-')
                  ? undefined
                  : look(id === at?.id ? null : id)
            }
            onBlank={() => {
              look(null);
              setStack([]);
            }}
            fitKey={`${stopId}/${starts}/${cards.length}/${after?.name ?? ''}/${meeting}`}
            fitTo={fitTo}
            pad={PAD}
            paths={paths}
            meet={meet}
            onMet={() => setMet(starts)}
            says={meeting ? 'Finding your middle' : null}
          />
        )}
        {at ? (
          <View style={styles.over} pointerEvents="box-none">
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.colors.raised,
                  borderColor: on
                    ? palette.signal
                    : tag?.key === 'best'
                      ? palette.gold
                      : theme.colors.line,
                },
              ]}
              accessibilityLiveRegion="polite"
            >
              <AboutPlace
                // A new place starts with what it is, its way shut again.
                key={at.id}
                art={
                  <View style={styles.thumb}>
                    <PlaceArt c={at} height={84} />
                  </View>
                }
                name={at.name}
                kind={[props.typeOf(at), rated].filter(Boolean).join(' · ')}
                tag={
                  !tag
                    ? null
                    : tag.key === 'best'
                      ? `We recommend: ${rated ? 'well rated and close' : 'the closest'} to ${after ? after.name : from.length > 1 ? 'all of you' : 'you'}`
                      : tag.text
                }
                about={
                  props.aboutOf?.(at) ?? {
                    text: at.about ?? null,
                    facts: [costOf(at.cost)].filter((f): f is string => !!f),
                    address: aiPlanner.whereSaid(at),
                    place: at.provider === 'google_places' ? null : { id: at.providerId, name: at.name, address: at.address, lat: at.lat, lng: at.lng }, // prettier-ignore
                  }
                }
                onClose={() => look(null)}
                {...(props.onOpen ? { onOpen: () => props.onOpen!(at) } : {})}
                way={
                  trips.length ? (
                    <ScrollView style={styles.trips} contentContainerStyle={styles.tripsIn}>
                      {trips.map((t, i) => (
                        <View key={i} style={styles.trip}>
                          <View style={[styles.dot, { backgroundColor: t.color }]} />
                          <Text variant="caption" style={styles.flex}>
                            {`${after ? `From ${t.name}` : t.name}: ${t.real ? `${t.minutes} min. ${t.how}` : `about ${t.minutes} min`}`}
                          </Text>
                        </View>
                      ))}
                      {trips.length ? (
                        <Text variant="caption" tone="secondary">
                          {waiting && !isDemo && session
                            ? 'Finding the quickest way…'
                            : real
                              ? 'Quickest way by bus, MRT or on foot, from OneMap.'
                              : isDemo
                                ? 'Dotted lines are straight, not routes. The live app draws the real way.'
                                : session
                                  ? 'No route came back, so the dotted line is straight.'
                                  : 'Dotted lines are straight. Sign in to see the real way.'}
                        </Text>
                      ) : null}
                    </ScrollView>
                  ) : undefined
                }
                buttons={
                  <>
                    <PillButton
                      size="sm"
                      variant={on ? 'ink' : 'signal'}
                      iconLeft={Heart}
                      label={on ? 'Liked' : 'Like it'}
                      accessibilityLabel={on ? `Stop liking ${at.name}` : `Like ${at.name}`}
                      onPress={() => props.onToggle(at)}
                    />
                    {props.onOpen ? (
                      <PillButton
                        size="sm"
                        variant="ghost"
                        label="More about it"
                        accessibilityLabel={`More about ${at.name}`}
                        onPress={() => props.onOpen!(at)}
                      />
                    ) : null}
                    <PillButton
                      size="sm"
                      variant="ghost"
                      label="Photos & reviews"
                      accessibilityLabel={`Photos and reviews of ${at.name} on Google Maps`}
                      onPress={() => openPhotos(at)}
                    />
                  </>
                }
              >
                <MetList met={at.met} short />
              </AboutPlace>
            </View>
          </View>
        ) : stack.length ? (
          <View style={styles.over} pointerEvents="box-none">
            <View
              style={[
                styles.card,
                { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
              ]}
            >
              <Text variant="bodyStrong" accessibilityLiveRegion="polite">
                {`${stack.length} places right here`}
              </Text>
              <ScrollView style={styles.stack}>
                {cards
                  .filter((c) => stack.includes(c.id))
                  .map((c) => (
                    <PressableScale
                      key={c.id}
                      onPress={() => look(c.id)}
                      accessibilityRole="button"
                      style={styles.one}
                    >
                      <Text variant="bodyStrong" numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text variant="caption" tone="secondary" numberOfLines={1}>
                        {[props.typeOf(c), aiPlanner.whereSaid(c)].filter(Boolean).join(' · ')}
                      </Text>
                    </PressableScale>
                  ))}
              </ScrollView>
            </View>
          </View>
        ) : null}
      </View>
      {from.length ? (
        <View style={styles.wrap} accessibilityLabel="Where everyone starts">
          {from.map((p, i) => (
            <View
              key={i}
              style={[
                styles.start,
                { borderColor: theme.colors.line, backgroundColor: theme.colors.raised },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: PEOPLE[i % PEOPLE.length]! }]} />
              <Text variant="caption">{`${whose(p.name)}${near(p)}`}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <BottomSheet visible={asking} onClose={() => ask(false)} title="Who’s coming">
        <View style={styles.sheet}>
          <Who own={!props.ownKnown} />
          <PillButton variant="signal" label="Show the middle" onPress={() => ask(false)} />
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  tags: { gap: space.xs },
  map: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: palette.blush },
  none: { padding: space.lg },
  over: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 50,
    alignItems: 'center',
    zIndex: 3,
  },
  card: {
    width: '94%',
    maxWidth: 480,
    borderWidth: 1.5,
    borderRadius: radius.card,
    padding: space.sm,
    gap: space.xs,
  },
  stack: { maxHeight: 240 },
  one: { minHeight: 48, justifyContent: 'center' },
  trips: { maxHeight: 118, flexGrow: 0 },
  tripsIn: { gap: space.xxs },
  start: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
  },
  thumb: { width: 84, borderRadius: radius.sm, overflow: 'hidden' },
  trip: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  dot: { width: 12, height: 12, borderRadius: 6, marginTop: 2 },
  sheet: { gap: space.md, paddingBottom: space.md },
});
