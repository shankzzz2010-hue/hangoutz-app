import { EXPLORE_TOPICS, kindLabel, type ExploreFilters } from '@kaki/shared';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import {
  ChevronRight,
  ChipGroup,
  KindArt,
  kindIcon,
  PillButton,
  PressableScale,
  SlidersHorizontal,
  UserPlus,
  Text,
  X,
} from '@/components';
import { useNav } from '@/components/navScroll';
import { LiveMap, type LiveSpot } from '@/features/map/LiveMap';
import { formatDistance } from '@/features/places/nearMe';
import { backend, type LocationHit, type Place } from '@/lib/backend';
import type { MapPath } from '@/features/map/mapHtml';
import { PeopleSheet } from '@/features/planpage/PeopleSheet';
import { useStarts } from '@/features/planpage/useFrom';
import { usePeopleOnMap } from '@/features/planpage/usePeopleOnMap';
import { palette, radius, space, useTheme } from '@/theme';

import { worthLine } from './discoverCards';
import { countOf, NO_FILTERS, openNames, passes, type MapFilters } from './mapFilters';
import { MapFilterSheet } from './MapFilterSheet';
import { MapSearch, type Goal } from './MapSearch';
import { REST, useOpenOnMap } from './openOnMap';
import { topicLook } from './topicStyle';
import type { useExplore } from './useExplore';

/** Enough round each pin for its name, so a name is never on top of another. */
const ROOM = { w: 104, h: 54 };
const NO_PATHS: MapPath[] = [];
const PAD = { top: 56, right: 48, bottom: 180, left: 32 };

/**
 * Everything Explore found, on a map (ADR-080). The same tab, categories and filters as the cards,
 * and the same order: the best are drawn first and more appear as you zoom in.
 */
export function ExploreMap(props: {
  x: ReturnType<typeof useExplore>;
  filters: ExploreFilters;
  filtersOn: number;
  doing: readonly string[];
  /** Discover, For you, New and the rest: the same tabs as the list. */
  views: readonly { key: string; label: string }[];
  view: string;
  onView: (v: string) => void;
  onTopics: (t: ExploreFilters['topics']) => void;
  onDoing: (keys: string[]) => void;
  onFilters: () => void;
  onOpen: (key: string) => void;
  onAdd: (key: string) => void;
  onClose: () => void;
  me: { lat: number; lng: number } | null;
  /** Room for the floating tabs. */
  under: number;
}) {
  const { x, filters, doing } = props;
  const theme = useTheme();
  const [picked, setPicked] = useState<string | null>(null);
  /** Every place under one pin, to choose from. */
  const [stack, setStack] = useState<readonly string[]>([]);
  const [first, setFirst] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [f, setF] = useState<MapFilters>(NO_FILTERS);
  const [focus, setFocus] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const [spot, setSpot] = useState<LocationHit | null>(null);
  const [sought, setSought] = useState<Place[]>([]);
  const ours = x.items;
  const [asking, setAsking] = useState(false);
  const { from } = useStarts(props.me, asking);
  const open = useOpenOnMap(x.browsing);
  const { alsoHere } = x;
  // Asked for by kind, they come from all over Singapore, however far out the map is.
  const names = useMemo(() => openNames(f.kinds), [f.kinds]);
  const ofKind = useQuery({
    queryKey: ['open-kinds', names.join()],
    queryFn: () => backend.places.openOfKinds(names),
    enabled: names.length > 0,
    staleTime: 30 * 60_000,
  });
  const byKind = names.length ? ofKind.data : undefined;
  const also = useMemo(() => {
    const seen = new Set<string>();
    return [
      ...(open.found ? alsoHere(open.found) : []),
      ...(byKind ? alsoHere(byKind, true) : []),
    ].filter((j) => !seen.has(j.card.key) && !!seen.add(j.card.key));
  }, [open.found, byKind, alsoHere]);
  // Ours stay first, so a place we know keeps its pin when its neighbours turn up.
  const all = useMemo(() => {
    const had = new Set(ours.map((j) => j.card.key));
    return [...ours, ...also.filter((j) => !had.has(j.card.key))];
  }, [ours, also]);
  const narrowed = countOf(f);
  const on = props.filtersOn + narrowed;
  const { today, near, friends, hearts } = x;
  const items = useMemo(() => {
    const kept = narrowed ? all.filter((j) => passes(j, f, { today, near, friends, hearts })) : all;
    // A place they searched for stays, whatever the filters say.
    const had = new Set(kept.map((j) => j.card.key));
    return [...alsoHere(sought, true).filter((j) => !had.has(j.card.key)), ...kept];
  }, [all, f, narrowed, today, near, friends, hearts, sought, alsoHere]);
  const go = (g: Goal) => {
    setFirst(false);
    if (g.kind === 'kind') {
      setSpot(null);
      setPicked(null);
      setF({ ...f, kinds: [g.key] });
      return;
    }
    if (g.kind === 'spot') {
      setPicked(null);
      setSpot(g.at);
      setFocus({ lat: g.at.lat, lng: g.at.lng, zoom: 17 });
      return;
    }
    setSpot(null);
    if (g.kind === 'place') {
      setSought([g.place]);
      setPicked(`place:${g.place.id}`);
      setFocus({ lat: g.place.lat, lng: g.place.lng, zoom: 17 });
      return;
    }
    const c = all.find((j) => j.card.key === g.key)?.card;
    setPicked(g.key);
    if (c?.lat != null && c.lng != null) setFocus({ lat: c.lat, lng: c.lng, zoom: 17 });
  };
  const seen = items.find((i) => i.card.key === picked)?.card;
  const people = usePeopleOnMap(
    from,
    seen?.lat != null && seen.lng != null ? { id: seen.key, lat: seen.lat, lng: seen.lng } : null,
    asking,
  );
  const { group, fair } = people;
  // With people coming, the fairest places keep their pins first, and the best of them says so.
  const placed = useMemo(() => {
    if (!group) return items;
    const far = new Map(items.map((i) => [i, i.card.lat == null || i.card.lng == null ? Infinity : fair({ lat: i.card.lat, lng: i.card.lng })])); // prettier-ignore
    return [...items].sort((a, b) => far.get(a)! - far.get(b)!);
  }, [items, group, fair]);
  const spots = useMemo<LiveSpot[]>(
    () =>
      placed.flatMap(({ card: c }, i) =>
        c.lat == null || c.lng == null
          ? []
          : [
              {
                id: c.key,
                lat: c.lat,
                lng: c.lng,
                label: c.name,
                tag: c.name,
                color: topicLook(c.topic).tint[0],
                ...(group && i === 0 ? { tip: 'Fairest for all of you' } : {}),
                ...(c.kind === 'event' ? { kind: 'listing' as const, glyph: '\u2605' } : {}),
              },
            ],
      ),
    [placed, group],
  );
  const pins = useMemo<LiveSpot[]>(
    () =>
      people.meeting
        ? people.pins
        : spot
          ? [
              ...people.pins,
              {
                id: 'spot',
                lat: spot.lat,
                lng: spot.lng,
                label: spot.name,
                tag: spot.name,
                person: true,
                glyph: '\u2316',
                color: palette.gold,
              },
              ...spots,
            ]
          : [...people.pins, ...spots],
    [spot, spots, people.pins, people.meeting],
  );
  const what = `${filters.topics.join()}/${doing.join()}/${filters.query}/${filters.type}/${filters.budget ?? ''}/${filters.weather ?? ''}/${JSON.stringify(f)}`;
  // The lines meet first; a place tapped meanwhile opens after.
  const j = people.meeting ? null : (items.find((i) => i.card.key === picked) ?? null);
  const here = useMemo(() => {
    const ids = new Set(stack);
    return ids.size ? items.filter((i) => ids.has(i.card.key)) : [];
  }, [items, stack]);
  const nowhere = items.length - spots.length;
  // The first view holds everything of ours; what turns up later never moves the map.
  const fitTo = useMemo(
    () =>
      people.pins.length > 1
        ? [...people.pins, ...(people.meeting ? [] : spots.slice(0, 12))]
        : narrowed
          ? spots
          : spots.slice(0, ours.length),
    [spots, ours.length, narrowed, people.pins, people.meeting],
  );
  // Escape, or tapping Explore again, closes the map too.
  const close = useEffectEvent(props.onClose);
  useEffect(() => {
    const had = useNav.getState().toTop;
    useNav.setState({ toTop: () => (close(), true) });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    if (Platform.OS === 'web') window.addEventListener('keydown', key);
    return () => {
      useNav.setState({ toTop: had });
      if (Platform.OS === 'web') window.removeEventListener('keydown', key);
    };
  }, []);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }]}>
      <View style={styles.top}>
        {/* Over the chips, or what the search finds is hidden behind them. */}
        <View style={[styles.row, styles.over]}>
          <PressableScale
            onPress={props.onClose}
            accessibilityRole="button"
            accessibilityLabel="Close the map"
            style={[
              styles.round,
              { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
            ]}
          >
            <X size={22} color={theme.colors.onBackground} />
          </PressableScale>
          <View style={styles.search}>
            <MapSearch items={all} onGo={go} />
          </View>
          <PressableScale
            onPress={() => setAsking(true)}
            accessibilityRole="button"
            accessibilityLabel={group ? `Who’s coming, ${from.length} people` : 'Add people'}
            style={[
              styles.round,
              {
                backgroundColor: theme.colors.raised,
                borderColor: group ? palette.signal : theme.colors.line,
              },
            ]}
          >
            <UserPlus size={20} color={theme.colors.onBackground} />
            {group ? (
              <View style={styles.count}>
                <Text variant="caption" tone="white">
                  {String(from.length)}
                </Text>
              </View>
            ) : null}
          </PressableScale>
          <PressableScale
            onPress={() => setSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={on ? `Filters, ${on} on` : 'Filters'}
            style={[
              styles.round,
              {
                backgroundColor: theme.colors.raised,
                borderColor: on ? palette.signal : theme.colors.line,
              },
            ]}
          >
            <SlidersHorizontal size={20} color={theme.colors.onBackground} />
            {on ? (
              <View style={styles.count}>
                <Text variant="caption" tone="white">
                  {String(on)}
                </Text>
              </View>
            ) : null}
          </PressableScale>
        </View>
        <ChipGroup
          options={props.views.map((v) => ({ value: v.key, label: v.label }))}
          selected={[props.view]}
          multiple={false}
          onChange={(v) => props.onView(v[0] ?? 'home')}
          accessibilityLabel="Which places"
        />
        <ChipGroup
          options={EXPLORE_TOPICS.map((t) => ({ value: t.key, label: t.label }))}
          selected={filters.topics}
          onChange={props.onTopics}
          accessibilityLabel="Categories"
        />
        {x.activities.length > 1 ? (
          <ChipGroup
            options={x.activities.map((n) => ({ value: n.key, label: n.label }))}
            selected={[...doing]}
            onChange={props.onDoing}
            accessibilityLabel="What do you want to do?"
          />
        ) : null}
      </View>
      <View style={styles.flex}>
        <LiveMap
          spots={pins}
          focus={focus}
          onBlank={() => {
            setPicked(null);
            setStack([]);
          }}
          room={ROOM}
          selected={j ? picked : null}
          meet={people.meet}
          paths={j ? people.paths : NO_PATHS}
          onMet={people.onMet}
          says={people.meeting ? 'Finding your middle' : null}
          onPinPress={(id) => {
            if (id === 'spot' || people.meeting) return;
            if (id.startsWith('from-')) return setAsking(true);
            setPicked(id);
            setStack([]);
            setFirst(false);
          }}
          onStack={(ids) => {
            setPicked(null);
            setStack(ids);
            setFirst(false);
          }}
          // Fits again for another choice, not while you look round.
          fitKey={
            spots.length
              ? `${what}/${people.pins.map((p) => `${p.lat},${p.lng}`).join()}/${people.meeting}`
              : undefined
          }
          fitTo={fitTo}
          onView={open.onView}
          waiting={
            !x.browsing
              ? null
              : !open.near
                ? narrowed || filters.topics.length || filters.budget || filters.weather
                  ? 'Zoom in for many more'
                  : `Zoom in for ${REST} more`
                : open.loading || ofKind.isFetching
                  ? 'Finding more…'
                  : null
          }
          pad={PAD}
          me={props.me}
          foot={props.under}
        />
        <View style={[styles.bottom, { bottom: props.under + 36 }]} pointerEvents="box-none">
          {j ? (
            <View
              style={[
                styles.card,
                { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
              ]}
              accessibilityLiveRegion="polite"
            >
              <PressableScale
                onPress={() => props.onOpen(j.card.key)}
                accessibilityRole="button"
                accessibilityHint={j.card.kind === 'place' ? 'Opens the place' : 'Opens the event'}
                style={styles.open}
              >
                <Thumb judged={j} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong" numberOfLines={2}>
                    {j.card.name}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {[
                      j.lane ?? j.card.niche?.label,
                      j.card.area,
                      j.metres != null ? formatDistance(j.metres) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  <Text variant="caption" numberOfLines={2}>
                    {worthLine(j.card, x.shared) ?? j.reason ?? ''}
                  </Text>
                </View>
                <ChevronRight size={20} color={theme.colors.onBackgroundMuted} />
              </PressableScale>
              {group ? (
                <View style={styles.trips}>
                  {people.trips.map((t, i) => (
                    <View key={i} style={styles.trip}>
                      <View style={[styles.dot, { backgroundColor: t.color }]} />
                      <Text variant="caption">
                        {`${t.name}: ${t.real ? '' : 'about '}${t.minutes} min`}
                      </Text>
                    </View>
                  ))}
                  {people.trips.some((t) => !t.real) && !people.finding ? (
                    <Text variant="caption" tone="secondary">
                      Dotted lines are straight, not routes.
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <View style={styles.row}>
                <PillButton
                  size="sm"
                  variant="signal"
                  label="Add to a plan"
                  onPress={() => props.onAdd(j.card.key)}
                />
                <View style={styles.flex} />
                <PillButton
                  size="sm"
                  variant="ghost"
                  iconLeft={X}
                  label="Close"
                  onPress={() => setPicked(null)}
                />
              </View>
            </View>
          ) : here.length ? (
            <View
              style={[
                styles.card,
                { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
              ]}
            >
              <View style={styles.row}>
                <Text variant="bodyStrong" style={styles.flex} accessibilityLiveRegion="polite">
                  {`${here.length} places right here`}
                </Text>
                <PillButton
                  size="sm"
                  variant="ghost"
                  iconLeft={X}
                  label="Close"
                  onPress={() => setStack([])}
                />
              </View>
              <ScrollView style={styles.stack}>
                {here.map(({ card: c, lane }) => (
                  <PressableScale
                    key={c.key}
                    onPress={() => setPicked(c.key)}
                    accessibilityRole="button"
                    style={styles.one}
                  >
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {[lane ?? c.niche?.label ?? kindLabel(c.placeKind), c.address]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </PressableScale>
                ))}
              </ScrollView>
            </View>
          ) : !x.pending && (first || !spots.length) ? (
            <View
              pointerEvents="none"
              style={[
                styles.card,
                { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
              ]}
            >
              <Text variant="caption">
                {spots.length
                  ? people.meeting
                    ? 'Finding a fair place for everyone.'
                    : `Tap a pin to see it.${group ? ' The fairest for all of you is marked.' : ' Add people to find somewhere fair for everyone.'}${nowhere ? ` ${nowhere} more ${nowhere === 1 ? 'has' : 'have'} no fixed place, so ${nowhere === 1 ? 'it is' : 'they are'} only in the list.` : ''}`
                  : narrowed
                    ? 'Nothing fits all of those yet. Zoom in, or take a filter off.'
                    : 'Nothing here has a place on the map. Try another category.'}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <PeopleSheet visible={asking} onClose={() => setAsking(false)} ownKnown={!!props.me} />
      <MapFilterSheet
        visible={sheet}
        value={f}
        onChange={setF}
        onClose={() => setSheet(false)}
        onMore={() => {
          setSheet(false);
          props.onFilters();
        }}
        total={spots.length}
        views={props.views}
        view={props.view}
        onView={props.onView}
        topics={filters.topics}
        onTopics={props.onTopics}
        nearWhat={x.exact ? 'you' : near ? x.town : null}
      />
    </View>
  );
}

function Thumb({ judged: { card } }: { judged: ReturnType<typeof useExplore>['items'][number] }) {
  const { item } = card;
  const look = topicLook(card.topic);
  const art = kindIcon(card.niche?.key, card.placeKind, card.kinds) ?? { icon: look.icon, hue: look.tint[0] }; // prettier-ignore
  const photo =
    item.kind === 'place'
      ? (item.place.photoThumbUrl ?? item.place.photoUrl)
      : (item.listing.imageThumbUrl ?? item.listing.imageUrl);
  return (
    <KindArt {...art} size={24} style={styles.thumb}>
      {photo ? (
        <Image
          source={photo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessible={false}
          accessibilityLabel=""
        />
      ) : null}
    </KindArt>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  top: { zIndex: 5, gap: space.xs, padding: space.md, paddingBottom: space.sm },
  search: { flex: 1, minWidth: 0, zIndex: 20 },
  round: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.signalText,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  over: { zIndex: 20 },
  trips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: 2 },
  trip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  stack: { maxHeight: 240 },
  one: { minHeight: 48, justifyContent: 'center', paddingVertical: 6 },
  bottom: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 3 },
  card: {
    width: '94%',
    maxWidth: 520,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.sm,
    gap: space.xs,
  },
  open: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: radius.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
