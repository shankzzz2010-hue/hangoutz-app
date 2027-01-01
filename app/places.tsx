import { FlashList } from '@shopify/flash-list';
import { interestFit } from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';

import {
  ChipGroup,
  EmptyState,
  ErrorState,
  List,
  LoadingCards,
  LocateFixed,
  MapIcon,
  PillButton,
  PlaceMini,
  PlaceTile,
  Screen,
  ScreenHeader,
  Search,
  Text,
  X,
  useToast,
  type ChipOption,
  type TileBadge,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { LeafletMap } from '@/features/map/LeafletMap';
import { AddPlaceCard } from '@/features/places/AddPlaceCard';
import {
  bestMatches,
  CLUSTERS,
  clusterByKey,
  isClusterKey,
  photosFirst,
  placesIn,
  subsWithCounts,
  todaysRow,
  type ClusterKey,
} from '@/features/places/clusters';
import { FilterBar } from '@/features/places/FilterBar';
import { activeFilterCount, applyFilters, useFilters } from '@/features/places/filters';
import { distanceTo, formatDistance, sortByDistance, useNearMe } from '@/features/places/nearMe';
import { PlaceRail } from '@/features/places/PlaceRail';
import { usePlaceCards } from '@/features/places/usePlaceCards';
import type { Place } from '@/lib/backend';
import { usePlaces } from '@/lib/queries';
import { fonts, layout, palette, radius, space, useTheme } from '@/theme';

const DAY = 86_400_000;
const MAX_WIDTH = 1200;
/** The list grows a page at a time as you scroll (infinite scroll stays, inside a group). */
const PAGE = 24;

const SORTS = [
  { key: 'default', label: 'Suggested' },
  { key: 'friends', label: 'Friends’ picks' },
  { key: 'near_me', label: 'Near me' },
] as const;
type SortKey = (typeof SORTS)[number]['key'];

/**
 * Places (founder request 2026-12-17, ADR-050). With no group, search or filter it is a
 * grouped overview: one short row per theme, each with a way into the whole group. Inside a
 * group: sub-group chips, filters, sorting, and a list or map view; the list grows as you
 * scroll. Search covers every place.
 */
export default function PlacesScreen() {
  const params = useLocalSearchParams<{ c?: string; s?: string }>();
  const cluster: ClusterKey | null = isClusterKey(params.c) ? params.c : null;
  const { profile } = useAuth();
  const theme = useTheme();
  const toast = useToast();
  const places = usePlaces();
  const { width } = useWindowDimensions();
  const [now] = useState(() => Date.now());
  const [sort, setSort] = useState<SortKey>('default');
  const [sub, setSub] = useState<string | null>(typeof params.s === 'string' ? params.s : null);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [pages, setPages] = useState(1);
  const [picked, setPicked] = useState<string | null>(null);
  const filters = useFilters();
  const near = useNearMe();
  const { cardProps, friendHearts } = usePlaceCards();

  const all = useMemo(() => places.data ?? [], [places.data]);
  const friendCount = (p: Place) => friendHearts?.get(p.id)?.length ?? 0;
  const searching = activeFilterCount(filters) > 0;
  const [typing, setTyping] = useState(false);
  const grouped = !cluster && !searching && sort === 'default';
  const info = cluster ? clusterByKey.get(cluster) : null;

  const shown = useMemo(() => {
    const base = cluster ? placesIn(all, cluster, sub) : all;
    const filtered = applyFilters(base, filters);
    switch (sort) {
      case 'friends': {
        const mine = profile?.interests ?? [];
        const score = (p: Place) =>
          (friendHearts?.get(p.id)?.length ?? 0) * 3 + interestFit(mine, p);
        return filtered.filter((p) => score(p) > 0).sort((a, b) => score(b) - score(a));
      }
      case 'near_me':
        return near.me ? sortByDistance(filtered, near.me) : filtered;
      default:
        return filters.query.trim() ? bestMatches(filtered, filters.query) : photosFirst(filtered);
    }
  }, [all, cluster, sub, filters, sort, near.me, profile?.interests, friendHearts]);

  // "New" is for something that turned up, not for the day we loaded two hundred hawker centres.
  const perDay = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of all)
      n.set(p.createdAt.slice(0, 10), (n.get(p.createdAt.slice(0, 10)) ?? 0) + 1);
    return n;
  }, [all]);
  const columns = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const paged = shown.slice(0, pages * PAGE);
  const subChips: ChipOption<string>[] = cluster
    ? subsWithCounts(all, cluster).map((s) => ({ value: s.key, label: `${s.label} · ${s.count}` }))
    : [];

  async function pickSort(next: SortKey) {
    setSort(next);
    setPages(1);
    if (next === 'near_me' && !near.me) {
      const r = await near.locate();
      if (r === 'denied') toast('Location is off. Turn it on to sort by distance.');
      if (r === 'error') toast('Could not find your location');
    }
  }

  function badgeFor(p: Place): TileBadge | null {
    const n = friendCount(p);
    if (n > 0) return { label: `${n} friend${n === 1 ? '' : 's'} ♥`, tone: 'signal' };
    if (
      now - Date.parse(p.createdAt) < 14 * DAY &&
      (perDay.get(p.createdAt.slice(0, 10)) ?? 0) <= 20
    )
      return { label: 'New', tone: 'paper' };
    if (p.priceBand === 0) return { label: 'Free', tone: 'ink' };
    return null;
  }
  const distance = (p: Place) =>
    sort === 'near_me' && near.me ? formatDistance(distanceTo(near.me, p)) : null;

  const pickedPlace = picked ? shown.find((p) => p.id === picked) : undefined;

  const header = (
    <View style={styles.header}>
      <ScreenHeader
        title={info ? info.title : 'Places'}
        fallback={cluster ? '/places' : '/ideas'}
      />
      {info ? (
        <Text tone="secondary">{info.blurb}</Text>
      ) : (
        <Text tone="secondary">
          {all.length ? `${all.length} places across Singapore, grouped so you can browse.` : ''}
        </Text>
      )}
      <View
        style={[
          styles.search,
          { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
        ]}
      >
        <Search size={18} color={theme.colors.onBackgroundMuted} />
        <TextInput
          value={filters.query}
          // The first letter swaps the rows for the list, which rebuilds this box: keep the keyboard.
          autoFocus={typing}
          onChangeText={(query) => {
            setTyping(true);
            filters.set({ query });
            setPages(1);
          }}
          placeholder={
            info ? `Search ${info.title.toLowerCase()}…` : 'Search every place, area, MRT…'
          }
          placeholderTextColor={theme.colors.onBackgroundMuted}
          accessibilityLabel="Search places"
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.searchInput, { color: theme.colors.onBackground }]}
        />
        {filters.query ? (
          <Pressable
            onPress={() => filters.set({ query: '' })}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={12}
          >
            <X size={18} color={theme.colors.onBackgroundMuted} />
          </Pressable>
        ) : null}
      </View>

      {subChips.length ? (
        <ChipGroup
          options={subChips}
          selected={sub ? [sub] : []}
          onChange={(next) => {
            setSub(next[0] ?? null);
            setPages(1);
          }}
          multiple={false}
          bleed
          accessibilityLabel={`Kinds of ${info?.title ?? 'place'}`}
        />
      ) : null}

      <View style={styles.toolbar}>
        <View style={styles.grow}>
          <FilterBar places={all} />
        </View>
      </View>
      <View style={styles.toolbar}>
        <View
          style={[styles.sorts, { borderBottomColor: theme.colors.line }]}
          accessibilityRole="tablist"
        >
          {SORTS.map((t) => {
            const on = t.key === sort;
            return (
              <Pressable
                key={t.key}
                onPress={() => void pickSort(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                aria-selected={on}
                style={[styles.sort, on && { borderBottomColor: palette.signal }]}
              >
                <Text variant="caption" tone={on ? 'primary' : 'secondary'} style={styles.sortText}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {!grouped ? (
          <PillButton
            label={view === 'list' ? 'Map' : 'List'}
            iconLeft={view === 'list' ? MapIcon : List}
            size="sm"
            variant="ghost"
            onPress={() => setView(view === 'list' ? 'map' : 'list')}
            accessibilityLabel={view === 'list' ? 'Show on a map' : 'Show as a list'}
          />
        ) : null}
      </View>

      {sort === 'near_me' && !near.me ? (
        <View style={styles.nearEmpty}>
          <Text tone="secondary">
            See the closest places first. Your location is used on this device only and never leaves
            it.
          </Text>
          <PillButton
            label={near.locating ? 'Finding you…' : 'Use my location'}
            iconLeft={LocateFixed}
            size="sm"
            variant="signal"
            loading={near.locating}
            onPress={() => void pickSort('near_me')}
          />
        </View>
      ) : null}
      {sort === 'friends' && places.data && shown.length === 0 ? (
        <Text tone="secondary">
          When friends save places, or places match your interests, they show up here.
        </Text>
      ) : null}

      {places.isPending ? <LoadingCards count={2} height={160} /> : null}
      {places.error ? (
        <ErrorState error={places.error} onRetry={() => void places.refetch()} />
      ) : null}
      {places.data && !grouped && shown.length === 0 && sort !== 'friends' ? (
        <EmptyState
          headline="Too many filters {arrow} take one off"
          body="Try another word or remove a filter."
          actionLabel="Clear filters"
          onAction={() => {
            filters.clear();
            setSub(null);
          }}
        />
      ) : null}
      {!grouped && shown.length ? (
        <Text variant="caption" tone="secondary">
          {`${shown.length} place${shown.length === 1 ? '' : 's'}`}
          {view === 'list' && shown.length > paged.length ? ` · showing ${paged.length}` : ''}
        </Text>
      ) : null}
    </View>
  );

  // Grouped overview: a short row per theme, then a clear end.
  if (grouped) {
    return (
      <Screen>
        <View style={styles.overview}>
          {header}
          {CLUSTERS.map((c) => {
            const inC = placesIn(all, c.key);
            if (inC.length < 3) return null;
            const ordered = todaysRow(inC, new Date(now).toDateString());
            return (
              <PlaceRail
                key={c.key}
                title={c.title}
                caption={`${inC.length} places · ${c.blurb}`}
                places={ordered}
                max={8}
                badge={badgeFor}
                onSeeAll={() => router.push({ pathname: '/places', params: { c: c.key } })}
              />
            );
          })}
          <View style={styles.end}>
            <Text variant="caption" tone="secondary">
              That is every group. Search above to find any one place.
            </Text>
            <AddPlaceCard initialName="" />
          </View>
        </View>
      </Screen>
    );
  }

  if (view === 'map') {
    const pins = shown.slice(0, 600).map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      label: p.name,
      count: friendCount(p),
    }));
    return (
      <Screen>
        <View style={styles.overview}>
          {header}
          <View style={[styles.map, { borderColor: theme.colors.line }]}>
            <LeafletMap
              pins={pins}
              selected={picked}
              focus={null}
              me={near.me}
              onPinPress={setPicked}
              fitKey={`${cluster ?? 'all'}-${sub ?? ''}-${shown.length}`}
            />
          </View>
          {pickedPlace ? (
            <PlaceMini {...cardProps(pickedPlace)} />
          ) : (
            <Text variant="caption" tone="secondary">
              Tap a pin to see the place.
            </Text>
          )}
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll={false} bleed>
      <FlashList
        key={columns}
        data={paged}
        numColumns={columns}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={header}
        onEndReached={() => {
          if (paged.length < shown.length) setPages((n) => n + 1);
        }}
        onEndReachedThreshold={0.6}
        ListFooterComponent={
          <View style={styles.footer}>
            {paged.length < shown.length ? (
              <PillButton
                label={`Show more (${shown.length - paged.length} left)`}
                size="sm"
                variant="ghost"
                onPress={() => setPages((n) => n + 1)}
              />
            ) : shown.length ? (
              <Text variant="caption" tone="secondary">
                {`That is all ${shown.length} in ${info ? info.title : 'this search'}.`}
              </Text>
            ) : null}
            <AddPlaceCard initialName={filters.query.trim()} />
          </View>
        }
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <PlaceTile {...cardProps(item)} badge={badgeFor(item)} extra={distance(item)} />
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  overview: { gap: space.xl, maxWidth: MAX_WIDTH, width: '100%' },
  footer: {
    paddingHorizontal: space.xs / 2,
    paddingTop: space.md,
    maxWidth: 720,
    gap: space.md,
    alignItems: 'flex-start',
  },
  end: { gap: space.md, maxWidth: 720 },
  list: { padding: layout.screenPadding - space.xs / 2, paddingBottom: space.xxl },
  header: {
    gap: space.sm,
    marginBottom: space.sm,
    paddingHorizontal: space.xs / 2,
    maxWidth: MAX_WIDTH,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: space.md,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 16, height: 44 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  sorts: { flex: 1, flexDirection: 'row', gap: space.md, borderBottomWidth: 1 },
  sort: {
    paddingVertical: space.xs,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
    minHeight: layout.minTouch,
    justifyContent: 'center',
  },
  sortText: { fontFamily: fonts.bodyMedium, fontSize: 13 },
  nearEmpty: { gap: space.sm, alignItems: 'flex-start' },
  map: { height: 460, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1 },
  cell: { flex: 1, paddingHorizontal: space.xs / 2, paddingBottom: space.lg },
});
