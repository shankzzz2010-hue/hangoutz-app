import { costText, type CostRange } from '@kaki/shared';
import { Image } from 'expo-image';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  Avatar,
  Card,
  ChipGroup,
  Clock,
  ExternalLink,
  MapPin,
  PillButton,
  RepresentativeLabel,
  Text,
  TrainFront,
  Users,
  Wallet,
  type ChipOption,
} from '@/components';
import { LegSteps, RouteMap } from '@/features/plans/RouteMap';
import { useRoutes } from '@/lib/queries';
import { googlePlaceUrl, openExternalUrl } from '@/lib/share';
import { palette, radius, space, useTheme } from '@/theme';

/** One stop as the hangout view shows it: the plan's facts plus what the app knows of the venue. */
export type HangoutStop = {
  id: string;
  kind: 'place' | 'event';
  name: string;
  /** "HH:MM", Singapore time. */
  start: string;
  durationMinutes: number;
  travelToNextMinutes: number | null;
  /** Saved plans: minutes between this stop and the next, which is not a journey time. */
  gapToNextMinutes?: number | null;
  cost: CostRange | null;
  /** What the person said they wanted to do here. */
  activity?: string | null;
  why?: string | null;
  area: string | null;
  address: string | null;
  mrt: string | null;
  walkMinutes: number | null;
  lat: number | null;
  lng: number | null;
  photoUrl: string | null;
  photoRepresentative: boolean;
  /** The Google Maps place behind this stop, to link to. */
  googlePlaceId?: string | null;
  /** Our own place, for what people who have been there say. */
  placeId?: string | null;
  /** The short tag: "Movie", "Meal", "Bowling alley". */
  type?: string;
  /** Our own record's kinds, for what to know and bring. */
  about?: { category: string | null; tags: string[]; indoor: boolean | null; kind: string | null };
  /** Food and drink stops go in their own budget line. */
  food: boolean;
};

export type HangoutPerson = {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** "Going", "Maybe", "Invited" ... when known. */
  state?: string | null;
};

type Props = {
  title: string;
  /** YYYY-MM-DD, Singapore. */
  date: string;
  stops: readonly HangoutStop[];
  people: readonly HangoutPerson[];
  /** How many are going, for the group total (at least the people listed). */
  groupSize: number;
  totalPerPerson: CostRange | null;
  warnings?: readonly string[];
  /** A status pill next to the title ("Draft", "Confirmed"). */
  badge?: string | null;
  /** Buttons under each stop (swap, move, remove) when the plan can be changed here. */
  stopActions?: (index: number) => ReactNode;
  onOpenStop?: (stop: HangoutStop) => void;
  /** Extra content under the people list (a "who's coming" picker). */
  peopleFooter?: ReactNode;
};

type Section = 'all' | 'itinerary' | 'map' | 'budget' | 'people';
const SECTIONS: ChipOption<Section>[] = [
  { value: 'all', label: 'Overview' },
  { value: 'itinerary', label: 'Itinerary' },
  { value: 'map', label: 'Map' },
  { value: 'budget', label: 'Budget' },
  { value: 'people', label: 'People' },
];

const minutesOf = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const hhmm = (mins: number) => {
  const t = Math.max(0, Math.min(mins, 23 * 60 + 59));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
const hoursText = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h ${m}m` : `${h}h`;
};
const sum = (costs: readonly (CostRange | null)[], times = 1): CostRange => {
  let min = 0;
  let max: number | null = 0;
  let verified = true;
  for (const c of costs) {
    if (!c) {
      max = null;
      verified = false;
      continue;
    }
    min += c.min;
    max = max == null || c.max == null ? null : max + c.max;
    verified = verified && c.verified;
  }
  return { min: min * times, max: max == null ? null : max * times, verified };
};

/** A typical adult card fare on MRT or bus, per trip: shown as an estimate, never as a price. */
const FARE = { min: 1, max: 2.5 };
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

/**
 * A plan laid out like a hangout page: photo header, a summary bar (time, stops, cost), the full
 * timeline with photos and travel legs, a route map, a budget breakdown, the people and the
 * places. Everything shown comes from the plan and the stored venue data; costs and travel are
 * labelled as estimates where they are.
 */
export function HangoutPlan({
  title,
  date,
  stops,
  people,
  groupSize,
  totalPerPerson,
  warnings = [],
  badge,
  stopActions,
  onOpenStop,
  peopleFooter,
}: Props) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const [section, setSection] = useState<Section>('all');
  const show = (s: Section) => section === 'all' || section === s;

  const first = stops[0];
  const last = stops[stops.length - 1];
  const startMin = first ? minutesOf(first.start) : 0;
  const endMin = last ? minutesOf(last.start) + last.durationMinutes : 0;
  const hero =
    stops.find((s) => s.photoUrl && !s.photoRepresentative) ?? stops.find((s) => s.photoUrl);
  const areas = [...new Set(stops.map((s) => s.area).filter((a): a is string => !!a))];
  const travelTotal = stops.reduce((n, s) => n + (s.travelToNextMinutes ?? 0), 0);
  const legs = Math.max(0, stops.length - 1);
  const perPerson = totalPerPerson ?? sum(stops.map((s) => s.cost));
  // With no price known at all, "From $0" would read like a price.
  const known = totalPerPerson != null || stops.some((s) => s.cost);
  const priced = (of: readonly HangoutStop[], range: CostRange) =>
    of.length && !of.some((s) => s.cost) ? 'Not known' : costText(range);
  const size = Math.max(1, groupSize, people.length);
  const dayText = new Date(`${date}T12:00:00+08:00`).toLocaleDateString('en-SG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Singapore',
  });

  const pinned = useMemo(
    () =>
      stops.flatMap((s, i) =>
        s.lat != null && s.lng != null
          ? [
              {
                id: `${s.id}-${i}`,
                name: s.name,
                lat: s.lat,
                lng: s.lng,
                leaveAt: hhmm(minutesOf(s.start) + s.durationMinutes),
              },
            ]
          : [],
      ),
    [stops],
  );
  // The map and the lines between stops use the same answer from the routing service.
  const routes = useRoutes(date, pinned);
  const routed = useMemo(() => routes.data ?? [], [routes.data]);

  const food = sum(stops.filter((s) => s.food).map((s) => s.cost));
  const activities = sum(stops.filter((s) => !s.food).map((s) => s.cost));
  const transport = { min: legs * FARE.min, max: legs * FARE.max };
  const lines = [
    {
      key: 'food',
      label: 'Food and drink',
      color: palette.signal,
      value: food.max ?? food.min,
      text: priced(
        stops.filter((s) => s.food),
        food,
      ),
    },
    {
      key: 'activities',
      label: 'Activities and places',
      color: theme.dark ? palette.paper2 : palette.ink3,
      value: activities.max ?? activities.min,
      text: priced(
        stops.filter((s) => !s.food),
        activities,
      ),
    },
    {
      key: 'transport',
      label: 'Transport (estimate)',
      color: palette.success,
      value: transport.max,
      text: legs
        ? `About ${money(transport.min)} to ${money(transport.max)}`
        : 'None between stops',
    },
  ];
  const barTotal = lines.reduce((n, l) => n + l.value, 0);

  const header = (
    <View style={styles.gap}>
      <View style={[styles.hero, { backgroundColor: theme.colors.raised }]}>
        {hero?.photoUrl ? (
          <>
            <Image
              source={hero.photoUrl}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={150}
              accessible={false}
              accessibilityLabel=""
            />
            {hero.photoRepresentative ? <RepresentativeLabel style={styles.heroLabel} /> : null}
          </>
        ) : (
          <View style={styles.heroEmpty}>
            <MapPin size={36} color={palette.mutedInk} strokeWidth={1.5} />
          </View>
        )}
      </View>
      <View style={styles.titleRow}>
        <Text variant="h1" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        {badge ? (
          <View style={[styles.badge, { borderColor: theme.colors.line }]}>
            <Text variant="caption" style={styles.bold}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.meta}>
        <MetaBit icon={<Clock size={14} color={theme.colors.onBackgroundMuted} />}>
          {first ? `${dayText} · ${first.start} to ${hhmm(endMin)}` : dayText}
        </MetaBit>
        {areas.length ? (
          <MetaBit icon={<MapPin size={14} color={theme.colors.onBackgroundMuted} />}>
            {areas.slice(0, 3).join(' · ')}
          </MetaBit>
        ) : null}
        <MetaBit icon={<Users size={14} color={theme.colors.onBackgroundMuted} />}>
          {size === 1 ? 'Just you' : `${size} people`}
        </MetaBit>
      </View>
      {people.length ? (
        <View
          style={styles.avatars}
          role="group"
          accessibilityLabel={people.map((p) => p.name).join(', ')}
        >
          {people.slice(0, 6).map((p, i) => (
            <View key={p.id} style={i ? styles.overlap : null}>
              <Avatar name={p.name} url={p.avatarUrl} seed={p.id} size={30} />
            </View>
          ))}
          {people.length > 6 ? (
            <Text variant="caption" tone="secondary" style={styles.more}>
              {`+${people.length - 6}`}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.summary,
          { borderColor: theme.colors.line, backgroundColor: theme.colors.raised },
        ]}
      >
        <Stat label="Total time" value={hoursText(Math.max(0, endMin - startMin))} />
        <Stat label="Stops" value={String(stops.length)} />
        <Stat label="Per person" value={known ? costText(perPerson) : 'Not known'} />
        <Stat
          label={`For ${size}`}
          value={known ? costText(sum([perPerson], size)) : 'Not known'}
        />
      </View>
      <ChipGroup
        options={SECTIONS}
        selected={[section]}
        onChange={(v) => setSection(v[0] ?? 'all')}
        multiple={false}
        wrap
        accessibilityLabel="Show part of the plan"
      />
    </View>
  );

  const itinerary = (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3">Itinerary</Text>
      {stops.map((s, i) => {
        const begin = minutesOf(s.start);
        return (
          <View key={`${s.id}-${i}`}>
            <View style={styles.stop}>
              <View style={styles.timeCol}>
                <Text variant="caption" style={styles.bold}>
                  {s.start}
                </Text>
                <Text variant="caption" tone="secondary">
                  {hhmm(begin + s.durationMinutes)}
                </Text>
              </View>
              <View style={styles.rail}>
                <View style={[styles.dot, { backgroundColor: palette.signal }]}>
                  <Text variant="caption" tone="white" style={styles.dotText}>
                    {String(i + 1)}
                  </Text>
                </View>
                {i < stops.length - 1 ? (
                  <View style={[styles.railLine, { backgroundColor: theme.colors.line }]} />
                ) : null}
              </View>
              <View style={styles.flex}>
                <View style={styles.stopRow}>
                  <Thumb stop={s} size={wide ? 72 : 56} />
                  <View style={styles.flex}>
                    <Pressable
                      accessibilityRole="link"
                      disabled={!onOpenStop}
                      onPress={() => onOpenStop?.(s)}
                    >
                      <Text variant="h3">{s.name}</Text>
                    </Pressable>
                    {s.activity ? (
                      <Text variant="caption" style={styles.bold}>
                        {`For: ${s.activity}`}
                      </Text>
                    ) : null}
                    <Text variant="caption" tone="secondary">
                      {[
                        s.kind === 'event' ? 'Event' : null,
                        s.area,
                        s.mrt
                          ? s.walkMinutes != null
                            ? `${s.walkMinutes} min from ${s.mrt}`
                            : `Near ${s.mrt}`
                          : null,
                        `about ${hoursText(s.durationMinutes)}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    {s.why ? <Text variant="caption">{s.why}</Text> : null}
                    <View style={styles.row}>
                      <View style={[styles.cost, { borderColor: theme.colors.line }]}>
                        <Text variant="caption" style={styles.bold}>
                          {s.cost ? costText(s.cost) : 'Cost not known'}
                        </Text>
                      </View>
                      {s.photoRepresentative ? (
                        <Text variant="caption" tone="secondary">
                          Representative photo
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </View>
                {s.googlePlaceId ? (
                  <PillButton
                    size="sm"
                    variant="ghost"
                    iconLeft={ExternalLink}
                    label="See this place on Google Maps"
                    onPress={() => openExternalUrl(googlePlaceUrl(s.googlePlaceId!, s.name))}
                    style={styles.start}
                  />
                ) : null}
                {stopActions ? <View style={styles.row}>{stopActions(i)}</View> : null}
              </View>
            </View>
            {routed.some((l) => l.fromId === `${s.id}-${i}` && l.segments?.length) ? (
              (() => {
                const leg = routed.find((l) => l.fromId === `${s.id}-${i}`)!;
                const from = pinned.find((p) => p.id === leg.fromId);
                const to = pinned.find((p) => p.id === leg.toId);
                return (
                  <LegSteps leg={leg} ends={from && to ? { from, to } : null} source="OneMap" />
                );
              })()
            ) : s.gapToNextMinutes ? (
              <View style={styles.leg}>
                <Text variant="caption" tone="secondary">
                  {`${s.gapToNextMinutes} min until the next stop${routes.isLoading ? '. Finding the route…' : ''}`}
                </Text>
              </View>
            ) : s.travelToNextMinutes != null ? (
              <View style={styles.leg}>
                <TrainFront size={14} color={theme.colors.onBackgroundMuted} />
                <Text variant="caption" tone="secondary">
                  {`About ${s.travelToNextMinutes} min to the next stop by public transport (estimate)`}
                </Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </Card>
  );

  const map = (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <View style={styles.between}>
        <Text variant="h3">Map</Text>
        <Text variant="caption" tone="secondary">
          {legs
            ? routed.length === legs
              ? `About ${routed.reduce((n, l) => n + l.minutes, 0)} min of travel`
              : travelTotal
                ? `About ${travelTotal} min of travel (estimate)`
                : ''
            : 'One stop'}
        </Text>
      </View>
      {pinned.length ? (
        <RouteMap
          stops={pinned}
          legs={routed}
          loading={routes.isLoading}
          onStop={(id) => {
            const s = stops.find((x, i) => `${x.id}-${i}` === id);
            if (s) onOpenStop?.(s);
          }}
        />
      ) : (
        <Text tone="secondary">These stops have no map pin yet.</Text>
      )}
    </Card>
  );

  const budget = (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <View style={styles.between}>
        <Text variant="h3">Budget</Text>
        <Wallet size={18} color={theme.colors.onBackgroundMuted} />
      </View>
      <Text variant="h2">{known ? `${costText(perPerson)} a person` : 'Prices not known yet'}</Text>
      {size > 1 && known ? (
        <Text tone="secondary">{`${costText(sum([perPerson], size))} for ${size} people`}</Text>
      ) : null}
      {barTotal > 0 ? (
        <View
          style={styles.bar}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {lines
            .filter((l) => l.value > 0)
            .map((l) => (
              <View key={l.key} style={{ flex: l.value, backgroundColor: l.color }} />
            ))}
        </View>
      ) : null}
      {lines.map((l) => (
        <View key={l.key} style={styles.between}>
          <View style={styles.row}>
            <View style={[styles.swatch, { backgroundColor: l.color }]} />
            <Text variant="caption">{l.label}</Text>
          </View>
          <Text variant="caption" style={styles.bold}>
            {l.text}
          </Text>
        </View>
      ))}
      <Text variant="caption" tone="secondary">
        {`Stop prices come from organisers or price bands. Transport is not in the total: MRT and bus trips usually cost about ${money(FARE.min)} to ${money(FARE.max)} each.`}
      </Text>
    </Card>
  );

  const peopleCard = (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <View style={styles.between}>
        <Text variant="h3">People</Text>
        <Text variant="caption" tone="secondary">
          {size === 1 ? 'Just you' : `${size} going`}
        </Text>
      </View>
      {people.map((p) => (
        <View key={p.id} style={styles.person}>
          <Avatar name={p.name} url={p.avatarUrl} seed={p.id} size={32} />
          <Text style={styles.flex}>{p.name}</Text>
          {p.state ? (
            <Text variant="caption" tone="secondary">
              {p.state}
            </Text>
          ) : null}
        </View>
      ))}
      {peopleFooter}
    </Card>
  );

  const placesCard = (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <Text variant="h3">Places in this plan</Text>
      {stops.map((s, i) => (
        <Pressable
          key={`${s.id}-${i}`}
          accessibilityRole="link"
          disabled={!onOpenStop}
          onPress={() => onOpenStop?.(s)}
          style={styles.place}
        >
          <View style={[styles.dot, { backgroundColor: palette.signal }]}>
            <Text variant="caption" tone="white" style={styles.dotText}>
              {String(i + 1)}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.bold}>{s.name}</Text>
            <Text variant="caption" tone="secondary">
              {[s.address ?? s.area, s.mrt ? `MRT: ${s.mrt}` : null].filter(Boolean).join(' · ') ||
                (s.kind === 'event' ? 'Event' : 'Place')}
            </Text>
          </View>
        </Pressable>
      ))}
    </Card>
  );

  const notes = warnings.length ? (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <Text variant="h3">Good to know</Text>
      {warnings.map((w) => (
        <Text key={w} variant="caption" tone="secondary">
          {w}
        </Text>
      ))}
    </Card>
  ) : null;

  const side = (
    <>
      {show('map') ? map : null}
      {show('budget') ? budget : null}
      {show('people') ? peopleCard : null}
      {section === 'all' ? placesCard : null}
    </>
  );

  return (
    <View style={styles.gapLg}>
      {header}
      {wide ? (
        <View style={styles.columns}>
          <View style={[styles.main, styles.gapLg]}>
            {show('itinerary') ? itinerary : null}
            {section === 'all' ? notes : null}
          </View>
          <View style={[styles.side, styles.gapLg]}>{side}</View>
        </View>
      ) : (
        <View style={styles.gapLg}>
          {show('itinerary') ? itinerary : null}
          {side}
          {section === 'all' ? notes : null}
        </View>
      )}
    </View>
  );
}

function Thumb({ stop, size }: { stop: HangoutStop; size: number }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  if (!stop.photoUrl || failed) {
    return (
      <View
        style={[
          styles.thumb,
          styles.thumbEmpty,
          { width: size, height: size, backgroundColor: theme.colors.raised },
        ]}
      >
        <MapPin size={20} color={palette.mutedInk} strokeWidth={1.5} />
      </View>
    );
  }
  return (
    <Image
      source={stop.photoUrl}
      onError={() => setFailed(true)}
      style={[styles.thumb, { width: size, height: size }]}
      contentFit="cover"
      transition={150}
      accessible={false}
      accessibilityLabel=""
    />
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="overline" tone="secondary">
        {label}
      </Text>
      <Text variant="h3" numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

function MetaBit({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <View style={styles.row}>
      {icon}
      <Text variant="caption" tone="secondary">
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  gapLg: { gap: space.lg },
  flex: { flex: 1, gap: 2 },
  bold: { fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
  },
  hero: { height: 220, borderRadius: radius.card, overflow: 'hidden' },
  heroEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroLabel: { position: 'absolute', left: 12, bottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
  },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  avatars: { flexDirection: 'row', alignItems: 'center' },
  overlap: { marginLeft: -8 },
  more: { marginLeft: space.xs },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.sm,
    gap: space.sm,
  },
  stat: { flexGrow: 1, flexBasis: 120, gap: 2 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg },
  main: { flex: 3 },
  side: { flex: 2 },
  stop: { flexDirection: 'row', gap: space.sm },
  timeCol: { width: 46, alignItems: 'flex-end', paddingTop: 4 },
  rail: { width: 24, alignItems: 'center' },
  railLine: { flex: 1, width: 2, marginTop: 4, minHeight: 24 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dotText: { fontWeight: '700', fontSize: 13, lineHeight: 16 },
  stopRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  thumb: { width: 72, height: 72, borderRadius: radius.sm },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  cost: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.xs,
    paddingVertical: 2,
  },
  leg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingLeft: 46 + 24 + space.sm * 2,
    paddingVertical: space.xs,
  },
  map: { height: 280, borderRadius: radius.sm, overflow: 'hidden' },
  bar: { flexDirection: 'row', height: 12, borderRadius: radius.pill, overflow: 'hidden' },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  place: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 4 },
});
