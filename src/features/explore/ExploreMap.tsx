import { EXPLORE_TOPICS, type ExploreFilters } from '@kaki/shared';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ChevronRight,
  ChipGroup,
  LayoutGrid,
  PillButton,
  PressableScale,
  SlidersHorizontal,
  Text,
  X,
} from '@/components';
import { LiveMap, type LiveSpot } from '@/features/map/LiveMap';
import { formatDistance } from '@/features/places/nearMe';
import { radius, space, useTheme } from '@/theme';

import { worthLine } from './discoverCards';
import { REST, useOpenOnMap } from './openOnMap';
import { topicLook } from './topicStyle';
import type { useExplore } from './useExplore';

/** Enough round each pin for its name, so a name is never on top of another. */
const ROOM = { w: 104, h: 54 };
const PAD = { top: 56, right: 48, bottom: 180, left: 32 };

/**
 * Everything Explore found, on a map (ADR-080). The same tab, categories and filters as the cards,
 * and the same order: the best are drawn first and more appear as you zoom in.
 */
export function ExploreMap(props: {
  x: ReturnType<typeof useExplore>;
  title: string;
  filters: ExploreFilters;
  filtersOn: number;
  doing: string | null;
  onTopics: (t: ExploreFilters['topics']) => void;
  onDoing: (key: string | null) => void;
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
  const [first, setFirst] = useState(true);
  const ours = x.items;
  const open = useOpenOnMap(x.browsing);
  const { alsoHere } = x;
  const also = useMemo(() => (open.found ? alsoHere(open.found) : []), [open.found, alsoHere]);
  // Ours stay first, so a place we know keeps its pin when its neighbours turn up.
  const items = useMemo(() => {
    const had = new Set(ours.map((j) => j.card.key));
    return [...ours, ...also.filter((j) => !had.has(j.card.key))];
  }, [ours, also]);
  const spots = useMemo<LiveSpot[]>(
    () =>
      items.flatMap(({ card: c }) =>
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
                ...(c.kind === 'event' ? { kind: 'listing' as const, glyph: '\u2605' } : {}),
              },
            ],
      ),
    [items],
  );
  const what = `${filters.topics.join()}/${doing ?? ''}/${filters.query}/${filters.type}/${filters.budget ?? ''}/${filters.weather ?? ''}`;
  const j = items.find((i) => i.card.key === picked) ?? null;
  const nowhere = items.length - spots.length;
  // The first view holds everything of ours; what turns up later never moves the map.
  const fitTo = useMemo(() => spots.slice(0, ours.length), [spots, ours.length]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }]}>
      <View style={styles.top}>
        <View style={styles.row}>
          <Text variant="h2" accessibilityRole="header" style={styles.flex} numberOfLines={1}>
            {props.title}
          </Text>
          <PillButton
            size="sm"
            variant="ghost"
            iconLeft={SlidersHorizontal}
            label={props.filtersOn ? `Filters · ${props.filtersOn}` : 'Filters'}
            onPress={props.onFilters}
          />
          <PillButton
            size="sm"
            variant="ink"
            iconLeft={LayoutGrid}
            label="List"
            accessibilityLabel="Back to the list"
            onPress={props.onClose}
          />
        </View>
        <ChipGroup
          options={EXPLORE_TOPICS.map((t) => ({ value: t.key, label: t.label }))}
          selected={filters.topics}
          onChange={props.onTopics}
          accessibilityLabel="Categories"
        />
        {x.activities.length > 1 ? (
          <ChipGroup
            options={x.activities.map((n) => ({ value: n.key, label: n.label }))}
            selected={doing ? [doing] : []}
            multiple={false}
            onChange={(v) => props.onDoing(v[0] ?? null)}
            accessibilityLabel="What do you want to do?"
          />
        ) : null}
      </View>
      <View style={styles.flex}>
        <LiveMap
          spots={spots}
          room={ROOM}
          selected={picked}
          onPinPress={(id) => {
            setPicked(id);
            setFirst(false);
          }}
          // Fits again for another choice, not while you look round.
          fitKey={spots.length ? what : undefined}
          fitTo={fitTo}
          onView={open.onView}
          waiting={
            !x.browsing
              ? null
              : !open.near
                ? filters.topics.length || filters.budget || filters.weather
                  ? 'Zoom in for many more'
                  : `Zoom in for ${REST} more`
                : open.loading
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
                  ? `Tap a pin to see it.${nowhere ? ` ${nowhere} more ${nowhere === 1 ? 'has' : 'have'} no fixed place, so ${nowhere === 1 ? 'it is' : 'they are'} only in the list.` : ''}`
                  : 'Nothing here has a place on the map. Try another category.'}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function Thumb({ judged: { card } }: { judged: ReturnType<typeof useExplore>['items'][number] }) {
  const { item } = card;
  const look = topicLook(card.topic);
  const photo =
    item.kind === 'place'
      ? (item.place.photoThumbUrl ?? item.place.photoUrl)
      : (item.listing.imageThumbUrl ?? item.listing.imageUrl);
  return (
    <View style={[styles.thumb, { backgroundColor: look.tint[0] }]}>
      <look.icon size={24} color="rgba(255,255,255,0.9)" />
      {photo ? (
        <Image
          source={photo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessible={false}
          accessibilityLabel=""
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  top: { gap: space.xs, padding: space.md, paddingBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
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
