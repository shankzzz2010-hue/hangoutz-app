import { aiPlanner } from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { BottomSheet, Heart, MapPin, PillButton, Sparkles, Text, Users } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { GOOGLE_MAP_READY } from '@/features/map/GoogleRouteMap';
import { LiveMap, type LiveSpot } from '@/features/map/LiveMap';
import type { MapMeet, MapPath } from '@/features/map/mapHtml';
import { backend, isDemo } from '@/lib/backend';
import { palette, radius, space, useTheme } from '@/theme';

import { openPhotos, PlaceArt } from './OptionTile';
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
const PAD = { top: 64, right: 44, bottom: 56, left: 44 };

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
  after: (aiPlanner.Point & { name: string }) | null;
  liked: readonly string[];
  onToggle: (c: Candidate) => void;
  typeOf: (c: Candidate) => string;
  date: string;
  leaveAt: string | null;
  /** Their own start came with the plan, so only friends are asked about here. */
  ownKnown: boolean;
  onAsking: (open: boolean) => void;
}) {
  const { stopId, date } = props;
  const liked = useSame(props.liked, props.liked.join());
  const theme = useTheme();
  const { session } = useAuth();
  const { height } = useWindowDimensions();
  const cards = useSame(props.cards, props.cards.map((c) => c.id).join());
  const starts = JSON.stringify(props.from);
  const from = useSame(props.from, starts);
  const { after } = props;
  const [asking, setAsking] = useState(false);
  const [looking, setLooking] = useState<{ stop: string; id: string } | null>(null);
  const ask = (open: boolean) => {
    setAsking(open);
    props.onAsking(open);
  };

  const tags = useMemo(() => aiPlanner.meetTags(cards, from, after), [cards, from, after]);
  const tapped = looking?.stop === stopId ? cards.find((c) => c.id === looking.id) : undefined;
  const first = [...tags].find(([, t]) => t.key === 'all')?.[0];
  const at = tapped ?? cards.find((c) => c.id === first) ?? cards[0] ?? null;
  const look = (id: string) => setLooking({ stop: stopId, id });

  const meet = useMemo<(MapMeet & { near: string | null }) | null>(() => {
    const m = aiPlanner.middleOf(from);
    if (!m || m.km < 0.3) return null;
    const near = aiPlanner.nearStationName(m);
    return {
      near,
      at: { lat: m.lat, lng: m.lng },
      km: m.km,
      label: near ? `The middle, near ${near}` : 'The middle',
      points: from.map((p, i) => ({ lat: p.lat, lng: p.lng, color: PEOPLE[i % PEOPLE.length]! })),
    };
  }, [from]);

  const to = useSettled(at, 350);
  const leaveAt = /^([01]\d|2[0-3]):[0-5]\d$/.test(props.leaveAt ?? '') ? props.leaveAt! : '12:00';
  const routes = useQuery({
    // Where people start stays in this page's memory and goes when it does.
    queryKey: ['pick-ways', date, leaveAt, to?.id, starts],
    queryFn: () =>
      backend.aiPlanner.fan(
        date,
        { id: 'to', lat: to!.lat, lng: to!.lng, leaveAt },
        from.map((p, i) => ({ id: `from-${i}`, lat: p.lat, lng: p.lng, leaveAt })),
      ),
    enabled: !!to && from.length > 0 && !isDemo && !!session,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
  });
  const legs = to?.id === at?.id ? routes.data : undefined;
  const waiting = to?.id !== at?.id || routes.isFetching;
  /** Each person's trip to it: the real way when we have it, else about how long. */
  const trips = from.map((p, i) => {
    const leg = legs?.[i];
    const points = (leg?.segments ?? []).flatMap((s) =>
      s.path ? aiPlanner.decodePath(s.path) : [],
    );
    const real = points.length > 1;
    return {
      ...p,
      color: PEOPLE[i % PEOPLE.length]!,
      points,
      real,
      minutes: real ? leg!.minutes : at ? aiPlanner.tripMinutes(p, at) : 0,
      how: real ? leg!.note.replace(' (OneMap route)', '') : null,
    };
  });
  const drawn = `${at?.id}/${starts}/${waiting ? 'wait' : trips.map((t) => t.points.length).join()}`;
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
        label: `${p.name} sets off from here`,
        person: true,
        glyph: p.name.slice(0, 1).toUpperCase(),
        tag: p.name,
        color: PEOPLE[i % PEOPLE.length]!,
      })),
      ...cards.map((c) => {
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
    [from, cards, tags, liked],
  );
  const fitTo = useMemo(() => [...from, ...cards], [from, cards]);
  const google = cards.some((c) => c.provider === 'google_places');
  const longest = trips.reduce((a, b) => (b.minutes > a.minutes ? b : a), trips[0]!);
  const on = !!at && liked.includes(at.id);
  const real = trips.some((t) => t.real);

  return (
    <View style={styles.gap}>
      <View style={styles.row}>
        <Text tone="secondary" style={styles.flex}>
          {from.length > 1
            ? meet
              ? `The white ring is the exact middle of everyone${meet.near ? `, near ${meet.near}` : ''}. Tap a place to see each person’s way there.`
              : 'Everyone starts close together. Tap a place to see the way there.'
            : 'Say where your friends set off from and the map finds the middle.'}
        </Text>
        <PillButton
          size="sm"
          variant={from.length > 1 ? 'ghost' : 'signal'}
          iconLeft={Users}
          label={from.length > 1 ? 'Who’s coming' : 'Add friends'}
          onPress={() => ask(true)}
        />
      </View>
      <View style={[styles.map, { height: Math.min(640, Math.max(380, height * 0.58)) }]}>
        {google && !GOOGLE_MAP_READY ? (
          <Text tone="white" style={styles.none}>
            These places came from Google, and Google’s map is not set up here. The list has them
            all.
          </Text>
        ) : (
          <LiveMap
            spots={spots}
            room={ROOM}
            rest="dots"
            what={cards.length === 1 ? 'place' : 'places'}
            google={google}
            night
            selected={at?.id ?? null}
            onPinPress={(id) => (id.startsWith('from-') ? ask(true) : look(id))}
            fitKey={`${stopId}/${starts}/${cards.length}`}
            fitTo={fitTo}
            pad={PAD}
            paths={paths}
            meet={meet}
          />
        )}
      </View>
      {tags.size ? (
        <View style={styles.wrap}>
          {[...tags].map(([id, t]) => (
            <PillButton
              key={id}
              size="sm"
              variant={at?.id === id ? 'ink' : 'ghost'}
              iconLeft={Sparkles}
              label={t.text}
              accessibilityLabel={`${t.text}: ${cards.find((c) => c.id === id)?.name}`}
              onPress={() => look(id)}
            />
          ))}
        </View>
      ) : null}
      {at ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.raised,
              borderColor: on ? palette.signal : theme.colors.line,
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.row}>
            <View style={styles.thumb}>
              <PlaceArt c={at} height={64} />
            </View>
            <View style={styles.flex}>
              {tags.has(at.id) ? (
                <Text
                  variant="caption"
                  style={[
                    styles.bold,
                    { color: theme.dark ? palette.goldOnDark : palette.goldText },
                  ]}
                >
                  {tags.get(at.id)!.text}
                </Text>
              ) : null}
              <Text variant="h3">{at.name}</Text>
              <Text variant="caption" tone="secondary">
                {[
                  props.typeOf(at),
                  trips.length > 1
                    ? `longest trip ${real ? '' : 'about '}${longest.minutes} min, ${longest.name}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          </View>
          {trips.map((t, i) => (
            <View key={i} style={styles.trip}>
              <View style={[styles.dot, { backgroundColor: t.color }]} />
              <Text variant="bodyStrong" style={styles.name} numberOfLines={1}>
                {t.name}
              </Text>
              <Text style={styles.flex} tone="secondary" numberOfLines={2}>
                {t.real ? `${t.minutes} min. ${t.how}` : `About ${t.minutes} min`}
              </Text>
            </View>
          ))}
          <View style={styles.wrap}>
            <PillButton
              size="sm"
              variant={on ? 'ink' : 'signal'}
              iconLeft={Heart}
              label={on ? 'Liked' : 'Like it'}
              accessibilityLabel={on ? `Stop liking ${at.name}` : `Like ${at.name}`}
              onPress={() => props.onToggle(at)}
            />
            <PillButton
              size="sm"
              variant="ghost"
              iconLeft={MapPin}
              label="See it on Google Maps"
              onPress={() => openPhotos(at)}
            />
          </View>
          {trips.length ? (
            <Text variant="caption" tone="secondary">
              {waiting && !isDemo && session
                ? 'Finding each person’s quickest way…'
                : real
                  ? 'One line each: the quickest way by bus, MRT or on foot, from OneMap.'
                  : isDemo
                    ? 'Dotted lines are straight, not routes. The live app draws each person’s real quickest way.'
                    : session
                      ? 'No route came back, so the dotted lines are straight.'
                      : 'Dotted lines are straight. Sign in and each person’s real quickest way is drawn.'}
            </Text>
          ) : null}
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
  map: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: palette.ink },
  none: { padding: space.lg },
  card: { borderWidth: 1.5, borderRadius: radius.card, padding: space.sm, gap: space.xs },
  thumb: { width: 84, borderRadius: radius.sm, overflow: 'hidden' },
  bold: { fontWeight: '700' },
  trip: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  dot: { width: 14, height: 14, borderRadius: 7, marginTop: 4 },
  name: { width: 76 },
  sheet: { gap: space.md, paddingBottom: space.md },
});
