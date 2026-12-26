import { COMMUNITY_CLUBS_ATTRIBUTION } from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  Card,
  ChevronDown,
  ChevronRight,
  EmptyState,
  LoadingCards,
  Overline,
  QueryView,
  Screen,
  ScreenHeader,
  SearchBar,
  Text,
} from '@/components';
import { LeafletMap } from '@/features/map/LeafletMap';
import {
  clubCounts,
  clubNeighbourhoods,
  type Neighbourhood,
} from '@/features/organisations/directory';
import type { OrganisationSummary } from '@/lib/backend';
import { useOrganisationDirectory } from '@/lib/queries';
import { palette, radius, space, useTheme } from '@/theme';

const openClub = (id: string) => router.push({ pathname: '/organisation/[id]', params: { id } });

/**
 * Every Community Club by neighbourhood (ADR-040), after onePA's outlet finder: search a
 * neighbourhood or club, open a neighbourhood to see its clubs, and see them on the map. Clubs come
 * from People's Association open data; no location permission is asked for.
 */
export default function ClubsDirectory() {
  const dir = useOrganisationDirectory();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <Screen>
      <ScreenHeader fallback="/ideas" />
      <View style={styles.stack}>
        <View>
          <Overline parts={['Organisations', 'Community Clubs']} />
          <Text variant="h1" accessibilityRole="header">
            Community Clubs
          </Text>
          <Text variant="caption" tone="secondary">
            Every People&apos;s Association Community Club, by neighbourhood.
          </Text>
        </View>
        <SearchBar
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            setSelected(null);
          }}
          placeholder="Search for neighbourhood or CC"
        />
        <QueryView query={dir} loading={<LoadingCards count={4} height={64} />}>
          {(all) => {
            const hoods = clubNeighbourhoods(all, query);
            if (!hoods.length) {
              return query.trim() ? (
                <EmptyState
                  headline="No clubs {arrow} match"
                  body="Try a neighbourhood such as Ang Mo Kio, or part of a club's name."
                />
              ) : (
                <EmptyState
                  headline="No Community Clubs {arrow} yet"
                  body="Clubs appear here once our team adds them."
                />
              );
            }
            // Searching opens every match; otherwise the neighbourhoods the person opened.
            const searching = !!query.trim();
            const shown = searching ? hoods : hoods.filter((h) => open.includes(h.area));
            const onMap = (shown.length ? shown : hoods).flatMap((h) => h.clubs);
            const picked = all.find((o) => o.id === selected) ?? null;
            const counted = clubCounts(hoods.flatMap((h) => h.clubs));
            return (
              <View style={styles.stack}>
                <ClubMap
                  clubs={onMap}
                  selected={selected}
                  onSelect={setSelected}
                  fitKey={`${query}|${open.join(',')}`}
                />
                {picked ? <Picked club={picked} /> : null}
                <Text variant="caption" tone="secondary">
                  {counted.clubs} {counted.clubs === 1 ? 'club' : 'clubs'} in {counted.areas}{' '}
                  {counted.areas === 1 ? 'neighbourhood' : 'neighbourhoods'}
                </Text>
                <Card variant="paper" padding={0} contentStyle={styles.list}>
                  {hoods.map((h, i) => (
                    <Hood
                      key={h.area}
                      hood={h}
                      first={i === 0}
                      expanded={searching || open.includes(h.area)}
                      onToggle={
                        searching
                          ? undefined
                          : () =>
                              setOpen((o) =>
                                o.includes(h.area) ? o.filter((a) => a !== h.area) : [...o, h.area],
                              )
                      }
                    />
                  ))}
                </Card>
                <Text variant="caption" tone="secondary">
                  {COMMUNITY_CLUBS_ATTRIBUTION}. Clubs that have opened or moved since may be
                  missing or out of date; check the club&apos;s onePA page. Neighbourhoods follow
                  URA planning areas. Clubs named SAMPLE are examples, not the real clubs.
                </Text>
              </View>
            );
          }}
        </QueryView>
      </View>
    </Screen>
  );
}

function ClubMap({
  clubs,
  selected,
  onSelect,
  fitKey,
}: {
  clubs: OrganisationSummary[];
  selected: string | null;
  onSelect: (id: string) => void;
  fitKey: string;
}) {
  const pins = clubs.flatMap((c) =>
    c.location ? [{ id: c.id, ...c.location, label: c.name, count: 0 }] : [],
  );
  return (
    <View style={styles.map}>
      <LeafletMap
        pins={pins}
        selected={selected}
        focus={null}
        me={null}
        onPinPress={onSelect}
        fitKey={fitKey}
      />
    </View>
  );
}

function Picked({ club }: { club: OrganisationSummary }) {
  return (
    <Card
      variant="ink"
      onPress={() => openClub(club.id)}
      contentStyle={styles.row}
      accessibilityLabel={`${club.name}, ${club.address ?? club.planningArea}. Open club`}
    >
      <View style={styles.flex}>
        <Text variant="bodyStrong" tone="white">
          {club.name}
        </Text>
        <Text variant="caption" tone="white" numberOfLines={2}>
          {club.address ?? club.planningArea}
        </Text>
      </View>
      <ChevronRight size={18} color={palette.white} />
    </Card>
  );
}

function Hood({
  hood,
  first,
  expanded,
  onToggle,
}: {
  hood: Neighbourhood;
  first: boolean;
  expanded: boolean;
  onToggle?: () => void;
}) {
  const { colors } = useTheme();
  const n = hood.clubs.length;
  const rule = first
    ? null
    : { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line };
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <View style={rule}>
      <Pressable
        onPress={onToggle}
        disabled={!onToggle}
        style={styles.hood}
        accessibilityRole="button"
        accessibilityLabel={`${hood.area}, ${n} ${n === 1 ? 'club' : 'clubs'}`}
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
      >
        <View style={styles.flex}>
          <Text variant="bodyStrong">{hood.area}</Text>
          <Text variant="caption" tone="secondary">
            {n} {n === 1 ? 'club' : 'clubs'}
          </Text>
        </View>
        {onToggle ? <Chevron size={18} color={palette.muted} /> : null}
      </Pressable>
      {expanded
        ? hood.clubs.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => openClub(c.id)}
              style={styles.club}
              accessibilityRole="button"
              accessibilityLabel={[
                c.name,
                c.address,
                c.openCount ? `${c.openCount} open listings` : null,
              ]
                .filter(Boolean)
                .join(', ')}
            >
              <View style={styles.flex}>
                <Text variant="body">{c.name}</Text>
                {c.address ? (
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {c.address}
                  </Text>
                ) : null}
                {c.openCount ? (
                  <Text variant="caption" tone="accent">
                    {c.openCount} open {c.openCount === 1 ? 'listing' : 'listings'}
                  </Text>
                ) : null}
              </View>
              <ChevronRight size={16} color={palette.muted} />
            </Pressable>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  list: { gap: 0 },
  map: { height: 260, borderRadius: radius.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, gap: 2 },
  hood: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  club: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.md + space.md,
    paddingRight: space.md,
    paddingVertical: space.sm,
  },
});
