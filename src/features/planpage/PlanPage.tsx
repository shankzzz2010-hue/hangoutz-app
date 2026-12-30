import { clock12, type aiPlanner, type BringItem, type Fact } from '@kaki/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  Avatar,
  Backpack,
  BookOpen,
  Bus,
  Car,
  Checkbox,
  ChevronDown,
  Clock,
  Coffee,
  Dumbbell,
  Film,
  Footprints,
  Landmark,
  Lightbulb,
  MapPin,
  ShoppingBag,
  Text,
  TrainFront,
  Trees,
  Waves,
  Utensils,
  UtensilsCrossed,
  type LucideIcon,
} from '@/components';
import { LegSteps } from '@/features/plans/RouteMap';
import { openSite } from '@/features/site/openSite';
import { palette, radius, space, useTheme } from '@/theme';

import type { PageLeg, PagePerson, PageStop } from './types';
import { useTicks } from './useTicks';

const ICON: Record<aiPlanner.CandidateCategory, LucideIcon> = {
  restaurant: Utensils,
  food_court: UtensilsCrossed,
  cafe: Coffee,
  cinema: Film,
  activity: Dumbbell,
  park: Trees,
  museum: Landmark,
  shopping: ShoppingBag,
  library: BookOpen,
  other: MapPin,
};

/** The colour behind that icon, so a stop without a photo still looks like something. */
const WASH: Partial<Record<keyof typeof ICON, [string, string]>> = {
  restaurant: ['#2F6FD6', '#13305F'],
  food_court: ['#2F6FD6', '#13305F'],
  cafe: ['#A8643A', '#4A2611'],
  cinema: ['#C9141E', '#5E070C'],
  activity: ['#D9692A', '#6A2A08'],
  park: ['#5F9E2F', '#284A0D'],
  museum: ['#8A5BD6', '#3A1A72'],
  shopping: ['#D1457A', '#5E1032'],
  library: ['#C98A12', '#5E3E00'],
};
const SEA: [string, string] = ['#1B87B8', '#0B3A52'];
const PLAIN: [string, string] = ['#433F3A', '#1A1816'];
export const STOP_ICON = ICON;
export const stopWash = (c: aiPlanner.CandidateCategory) => WASH[c] ?? PLAIN;

export const lengthText = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return !h ? `${m} min` : m ? `${h}h ${m}m` : `${h}h`;
};

type Props = {
  title: string;
  /** "Sat 26 Dec · 12 pm to 7:45 pm", and the price a person when it is known. */
  when: string;
  people: readonly PagePerson[];
  /** Everyone coming except the viewer. */
  friends: number;
  /** Under the header: anything the person must know before reading on. */
  notice?: ReactNode;
  map: ReactNode;
  stops: readonly PageStop[];
  legs: readonly PageLeg[];
  start?: { label: string; time: string | null } | null;
  home?: { time: string } | null;
  onStop?: (id: string) => void;
  stopHint?: string;
  /** Stops nothing could fill, right after the timeline. */
  missing?: ReactNode;
  worth: readonly Fact[];
  bring: readonly BringItem[];
  /** Where this plan's ticks are kept, on this device only. */
  bringKey: string;
  actions: ReactNode;
  /** The quiet last part. */
  children?: ReactNode;
};

/**
 * The plan page (ADR-064): something you'd want to send to a friend. Who is going and a name for
 * the day, a small map, then the timeline, which is the main thing. What to know, what to bring,
 * Share and Confirm come after it, and changing things is last and quiet.
 */
export function PlanPage(p: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const count = `${p.stops.length} stop${p.stops.length === 1 ? '' : 's'}`;
  const who =
    p.friends === 0 ? 'just you for now' : `${p.friends} friend${p.friends === 1 ? '' : 's'}`;
  const after = (
    <>
      {p.worth.length ? <WorthKnowing facts={p.worth} /> : null}
      {p.bring.length ? <ThingsToBring items={p.bring} storeKey={p.bringKey} /> : null}
      {p.actions}
    </>
  );
  return (
    <View style={styles.page}>
      <View style={styles.header}>
        <Faces people={p.people} />
        <View style={styles.flex}>
          <Text variant="h1" accessibilityRole="header">
            {p.title}
          </Text>
          <Text tone="secondary">{`${count} · ${who}`}</Text>
          <Text variant="caption" tone="secondary">
            {p.when}
          </Text>
        </View>
      </View>
      {p.notice}
      <View style={wide ? styles.columns : styles.page}>
        <View style={[styles.page, wide && styles.main]}>
          {wide ? null : p.map}
          <Timeline {...p} />
          {p.missing}
        </View>
        <View style={[styles.page, wide && styles.side]}>
          {wide ? p.map : null}
          {after}
        </View>
      </View>
      {p.children}
    </View>
  );
}

function Faces({ people }: { people: readonly PagePerson[] }) {
  const theme = useTheme();
  if (!people.length) return null;
  const shown = people.slice(0, 4);
  return (
    <View
      style={styles.faces}
      role="group"
      accessibilityLabel={`In this plan: ${people.map((x) => x.name).join(', ')}`}
    >
      {shown.map((x, i) => (
        <View
          key={x.id}
          style={[
            styles.face,
            { borderColor: theme.colors.background, marginLeft: i ? -16 : 0, zIndex: 10 - i },
          ]}
        >
          <Avatar name={x.name} url={x.avatarUrl} seed={x.id} size={40} />
        </View>
      ))}
      {people.length > shown.length ? (
        <Text variant="caption" tone="secondary" style={styles.more}>
          {`+${people.length - shown.length}`}
        </Text>
      ) : null}
    </View>
  );
}

function Timeline(p: Props) {
  const legTo = (id: string) => p.legs.find((l) => l.toId === id) ?? null;
  const homeLeg = legTo('home');
  return (
    <View role="list" accessibilityLabel="The day, stop by stop">
      {p.start ? (
        <Row time={p.start.time} mark="start" more={p.stops.length > 0}>
          <Text variant="bodyStrong" style={styles.edge}>
            {p.start.label}
          </Text>
        </Row>
      ) : null}
      {p.stops.map((s, i) => {
        const leg = i || p.start ? legTo(s.id) : null;
        const last = i === p.stops.length - 1 && !p.home;
        return (
          <View key={s.id}>
            {leg ? (
              <Row time={null} mark="none" more>
                <Travel leg={leg} />
              </Row>
            ) : null}
            <Row time={s.start} mark="stop" more={!last}>
              <StopCard
                stop={s}
                onPress={p.onStop ? () => p.onStop!(s.id) : undefined}
                hint={p.stopHint}
              />
            </Row>
          </View>
        );
      })}
      {p.home ? (
        <>
          {homeLeg ? (
            <Row time={null} mark="none" more>
              <Travel leg={homeLeg} />
            </Row>
          ) : null}
          <Row time={p.home.time} mark="start" more={false}>
            <Text variant="bodyStrong" style={styles.edge}>
              Home
            </Text>
          </Row>
        </>
      ) : null}
    </View>
  );
}

/** Time on the left, a ring on the dotted line, and the card. */
function Row({
  time,
  mark,
  more,
  children,
}: {
  time: string | null;
  mark: 'stop' | 'start' | 'none';
  more: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.row} role="listitem">
      <View style={styles.time}>
        {time ? (
          <Text variant="caption" style={styles.bold}>
            {clock12(time)}
          </Text>
        ) : null}
      </View>
      <View style={styles.rail} aria-hidden importantForAccessibility="no-hide-descendants">
        {mark === 'none' ? null : (
          <View
            style={[
              styles.ring,
              { borderColor: mark === 'stop' ? palette.signal : theme.colors.onBackgroundMuted },
            ]}
          >
            <View
              style={[
                styles.dot,
                {
                  backgroundColor:
                    mark === 'stop' ? palette.signal : theme.colors.onBackgroundMuted,
                },
              ]}
            />
          </View>
        )}
        {more ? (
          <View style={[styles.dots, { borderColor: theme.colors.onBackgroundMuted }]} />
        ) : null}
      </View>
      <View style={[styles.flex, styles.cell]}>{children}</View>
    </View>
  );
}

function StopCard({
  stop: s,
  onPress,
  hint,
}: {
  stop: PageStop;
  onPress?: () => void;
  hint?: string;
}) {
  const theme = useTheme();
  const box = [
    styles.card,
    { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
  ];
  const body = (
    <>
      <Photo stop={s} />
      <View style={styles.words}>
        <Text variant="h3">{s.name}</Text>
        <View style={styles.tags}>
          <View
            style={[styles.tag, { backgroundColor: theme.dark ? palette.ink3 : palette.paper2 }]}
          >
            <Text variant="caption" style={styles.bold} numberOfLines={1}>
              {s.type}
            </Text>
          </View>
          <View style={styles.bit}>
            <Clock size={13} color={theme.colors.onBackgroundMuted} />
            <Text variant="caption" tone="secondary">
              {lengthText(s.minutes)}
            </Text>
          </View>
          {s.cost ? (
            <Text variant="caption" tone="secondary">
              {s.cost}
            </Text>
          ) : null}
        </View>
        {s.line ? <Text variant="caption">{s.line}</Text> : null}
        {s.address ? (
          <View style={styles.bit}>
            <MapPin size={13} color={theme.colors.onBackgroundMuted} />
            <Text variant="caption" tone="secondary" numberOfLines={2} style={styles.flex}>
              {s.address}
            </Text>
          </View>
        ) : null}
        {s.credit || s.photoRepresentative ? (
          <Text variant="caption" tone="secondary">
            {[s.credit, s.photoRepresentative ? 'Representative photo' : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
      </View>
    </>
  );
  if (!onPress) return <View style={box}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      style={({ pressed }) => [box, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

/** The place's own photo, or an icon for its kind. Never a stand-in photo passed off as real. */
function Photo({ stop: s }: { stop: PageStop }) {
  const [failed, setFailed] = useState(false);
  // A saved plan knows a stop's type by name only.
  const kind = s.category === 'other' && /museum|gallery/i.test(s.type) ? 'museum' : s.category;
  const water = /\b(beach|sea|swim\w*|kayak\w*)\b/i.test(s.type);
  const Icon = water ? Waves : (ICON[kind] ?? MapPin);
  if (s.photoUrl && !failed)
    return (
      <Image
        source={s.photoUrl}
        onError={() => setFailed(true)}
        style={styles.photo}
        contentFit="cover"
        transition={150}
        accessible={false}
        accessibilityLabel=""
      />
    );
  return (
    <LinearGradient
      colors={water ? SEA : (WASH[kind] ?? PLAIN)}
      style={[styles.photo, styles.center]}
    >
      <Icon size={26} color={palette.white} strokeWidth={1.75} />
    </LinearGradient>
  );
}

/** "Bus 105 · 18 min". Tap for every step. */
export function Travel({ leg }: { leg: PageLeg }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const modes = (leg.leg?.segments ?? []).map((x) => x.mode);
  const Icon =
    leg.leg?.mode === 'drive'
      ? Car
      : modes.includes('mrt') && !modes.includes('bus')
        ? TrainFront
        : leg.leg?.mode === 'walk' || (modes.length && modes.every((m) => m === 'walk'))
          ? Footprints
          : Bus;
  return (
    <View style={[styles.travel, { backgroundColor: theme.dark ? palette.ink2 : palette.paper2 }]}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        disabled={!leg.leg}
        accessibilityRole="button"
        accessibilityLabel={`${leg.text}. ${open ? 'Hide' : 'Show'} directions`}
        aria-expanded={open}
        style={styles.travelHead}
      >
        <Icon size={15} color={theme.colors.onBackground} />
        <Text variant="caption" style={[styles.bold, styles.flex]}>
          {leg.text}
        </Text>
        {leg.leg ? (
          <ChevronDown
            size={16}
            color={theme.colors.onBackgroundMuted}
            style={open ? styles.up : undefined}
          />
        ) : null}
      </Pressable>
      {open && leg.leg ? (
        <LegSteps
          leg={leg.leg}
          ends={leg.ends}
          source={ROUTE_SOURCE[leg.leg.prov.source] ?? 'Our estimate'}
        />
      ) : null}
    </View>
  );
}
const ROUTE_SOURCE: Record<string, string> = {
  onemap: 'Route from OneMap',
  google_routes: 'Route from Google Maps',
};

function WorthKnowing({ facts }: { facts: readonly Fact[] }) {
  return (
    <Box icon={Lightbulb} title="Worth knowing">
      {facts.map((f) => (
        <View key={`${f.key}-${f.text}`} style={styles.fact}>
          <Text>{f.text}</Text>
          <Text
            variant="caption"
            tone="secondary"
            {...(f.sourceUrl
              ? {
                  accessibilityRole: 'link' as const,
                  onPress: () => openSite(f.sourceUrl!, f.sourceName),
                  style: { textDecorationLine: 'underline' as const },
                }
              : {})}
          >
            {`${f.sourceName}, ${dayMonth(f.asOf)}`}
          </Text>
        </View>
      ))}
    </Box>
  );
}

function ThingsToBring({ items, storeKey }: { items: readonly BringItem[]; storeKey: string }) {
  const [ticks, toggle] = useTicks(storeKey);
  return (
    <Box icon={Backpack} title="Things to bring">
      <View style={styles.bring}>
        {items.map((b) => (
          <View key={b.key} style={styles.item}>
            <Checkbox
              label={b.label}
              checked={ticks.includes(b.key)}
              onChange={() => toggle(b.key)}
            />
            <Text variant="caption" tone="secondary" style={styles.why}>
              {b.why}
            </Text>
          </View>
        ))}
      </View>
    </Box>
  );
}

function Box({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: theme.dark ? palette.ink2 : palette.paper,
          borderColor: theme.colors.line,
        },
      ]}
    >
      <View style={styles.boxHead}>
        <Icon size={20} color={palette.signal} />
        <Text variant="h3" accessibilityRole="header">
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayMonth = (iso: string) =>
  `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''}`;

const styles = StyleSheet.create({
  page: { gap: space.lg },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xxl },
  main: { flex: 3, minWidth: 0 },
  side: { flex: 2, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { borderWidth: 2, borderRadius: 24 },
  more: { marginLeft: space.xxs },
  bold: { fontWeight: '700' },
  row: { flexDirection: 'row', gap: space.xs },
  time: { width: 62, paddingTop: space.md, alignItems: 'flex-start' },
  rail: { width: 18, alignItems: 'center' },
  ring: {
    marginTop: 16,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dots: { flex: 1, width: 0, borderWidth: 1, borderStyle: 'dotted', opacity: 0.6 },
  cell: { paddingBottom: space.xs },
  edge: { paddingTop: 14, minHeight: 40 },
  card: {
    flexDirection: 'row',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.sm,
  },
  pressed: { opacity: 0.85 },
  words: { flex: 1, minWidth: 0, gap: space.xxs },
  photo: { width: 64, height: 64, borderRadius: radius.sm },
  center: { alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  tag: {
    maxWidth: '100%',
    borderRadius: radius.pill,
    paddingHorizontal: space.xs,
    paddingVertical: 2,
  },
  bit: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  travel: { borderRadius: radius.sm, paddingHorizontal: space.sm },
  travelHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  up: { transform: [{ rotate: '180deg' }] },
  box: { borderWidth: 1, borderRadius: radius.card, padding: space.md, gap: space.sm },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  fact: { gap: 2 },
  bring: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  item: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
  why: { marginLeft: 34, marginTop: -4, marginBottom: space.xs },
});
