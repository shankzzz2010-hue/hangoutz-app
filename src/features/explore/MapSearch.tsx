import { useQuery } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Compass, MapPin, SlidersHorizontal, SearchBar, Text } from '@/components';
import { backend, type LocationHit, type Place } from '@/lib/backend';
import { radius, space, useTheme } from '@/theme';

import type { ExploreJudged } from './find';
import { mayShow } from './openOnMap';
import { KINDS } from './mapFilters';

export type Goal =
  | { kind: 'kind'; key: string }
  | { kind: 'card'; key: string } | { kind: 'place'; place: Place } | { kind: 'spot'; at: LocationHit }; // prettier-ignore

/**
 * Search on the map: what is on it first, then all 37,000 open places, then any address, station or
 * postal code. Choosing one goes there. The last few are never kept.
 */
export function MapSearch({
  items,
  onGo,
}: {
  items: readonly ExploreJudged[];
  onGo: (g: Goal) => void;
}) {
  const theme = useTheme();
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const q = useDeferredValue(typed.trim());
  const far = useQuery({
    queryKey: ['map-search', q.toLowerCase()],
    queryFn: async () => {
      const [places, spots] = await Promise.all([
        backend.places.searchOpen(q).catch(() => []),
        backend.locations.search(q).catch(() => []),
      ]);
      return { places: places.slice(0, 40), spots: spots.slice(0, 4) };
    },
    enabled: open && q.length >= 3,
    staleTime: 5 * 60_000,
    // Addresses people look for are not worth keeping.
    gcTime: 60_000,
  });
  const low = q.toLowerCase();
  const near =
    open && q.length >= 2
      ? items
          .filter((j) => j.card.lat != null && j.card.name.toLowerCase().includes(low))
          .sort(
            (a, b) =>
              Number(b.card.name.toLowerCase().startsWith(low)) -
              Number(a.card.name.toLowerCase().startsWith(low)),
          ) // prettier-ignore
          .slice(0, 5)
      : [];
  const had = new Set(near.map((j) => j.card.name.toLowerCase()));
  // "korean", "gym", "cafe": first of all, every one of them on the map.
  const all = open && low.length >= 3
    ? KINDS.flatMap((g) => g.list.filter((x) => x.label.toLowerCase().split(/[^a-z]+/).some((w) => w.startsWith(low.replace(/s$/, ''))))).slice(0, 2)
    : []; // prettier-ignore
  const byName = (p: Place) => Number(p.name.toLowerCase().includes(low));
  const rows: { key: string; title: string; under: string; spot: boolean; goal: Goal }[] = [
    ...all.map((x) => ({
      key: `kind-${x.key}`,
      title: x.label,
      under: 'Show all of them on the map',
      spot: false,
      goal: { kind: 'kind', key: x.key } as const,
    })),
    ...near.map((j) => ({
      key: j.card.key,
      title: j.card.name,
      under: j.card.area ?? 'Singapore',
      spot: false,
      goal: { kind: 'card', key: j.card.key } as const,
    })),
    // Nothing for adults only, and nothing we already hold.
    ...mayShow(open ? (far.data?.places ?? []) : [], [])
      .filter((p) => !had.has(p.name.toLowerCase()))
      // "korean" already has its own row above: under it, only places with the word in their name.
      .filter((p) => !all.length || byName(p))
      .sort((a, b) => byName(b) - byName(a))
      .slice(0, 5)
      .map((place) => ({
        key: place.id,
        title: place.name,
        under: place.address,
        spot: false,
        goal: { kind: 'place', place } as const,
      })),
    ...(open ? (far.data?.spots ?? []) : [])
      .filter((s) => !had.has(s.name.toLowerCase()))
      .map((at, i) => ({
        key: `spot-${i}`,
        title: at.name,
        under: at.address,
        spot: true,
        goal: { kind: 'spot', at } as const,
      })),
  ].slice(0, 9);
  const go = (r: (typeof rows)[number]) => {
    setTyped(r.title);
    setOpen(false);
    onGo(r.goal);
  };
  return (
    <View style={styles.wrap}>
      <SearchBar
        value={typed}
        onChangeText={(t) => {
          setTyped(t);
          setOpen(t.trim().length > 1);
        }}
        placeholder="Search a place, address or postal code"
        onSubmit={() => rows[0] && go(rows[0])}
      />
      {open && (rows.length || (q.length >= 3 && !far.isFetching)) ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.list,
            { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
          ]}
        >
          {rows.length ? (
            rows.map((r) => (
              <Pressable
                key={r.key}
                onPress={() => go(r)}
                accessibilityRole="button"
                accessibilityLabel={`Go to ${r.title}, ${r.under}`}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                {r.goal.kind === 'kind' ? (
                  <SlidersHorizontal size={18} color={theme.colors.onBackground} />
                ) : r.spot ? (
                  <MapPin size={18} color={theme.colors.onBackgroundMuted} />
                ) : (
                  <Compass size={18} color={theme.colors.onBackgroundMuted} />
                )}
                <View style={styles.flex}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {r.title}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {r.under}
                  </Text>
                </View>
              </Pressable>
            ))
          ) : (
            <Text tone="secondary" style={styles.none}>
              {`Nothing called “${q}”. Try fewer words or a postal code.`}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Over the chips and the map, not pushing them down.
  wrap: { zIndex: 20 },
  list: {
    position: 'absolute',
    top: 52,
    left: 0,
    right: 0,
    borderWidth: 1,
    borderRadius: radius.card,
    overflow: 'hidden',
    zIndex: 20,
    boxShadow: '0 12px 32px rgba(0,0,0,0.35)',
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: 6,
  },
  pressed: { opacity: 0.6 },
  flex: { flex: 1, minWidth: 0 },
  none: { padding: space.md },
});
