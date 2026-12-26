import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, PlaceImage, Text } from '@/components';
import type { Person, Place } from '@/lib/backend';
import { useFriendHearts, useFriendSavedCounts } from '@/lib/queries';
import { radius, space, useTheme } from '@/theme';

/**
 * "Your friends’ discoveries" (founder request 2026-12-18): one row, one card per friend,
 * most hearts in common first. Each card shows a place that friend really hearted (one you
 * haven't, with a photo, when there is one). Friends who share nothing are left out rather
 * than given a made-up pick.
 */
export function FriendsDiscoveries({
  friends,
  places,
  mine,
}: {
  friends: readonly Person[];
  places: readonly Place[];
  mine: ReadonlySet<string>;
}) {
  const theme = useTheme();
  const counts = useFriendSavedCounts();
  const hearts = useFriendHearts();

  const cards = useMemo(() => {
    const byId = new Map(places.map((p) => [p.id, p]));
    const theirs = new Map<string, Place[]>();
    for (const [placeId, people] of hearts.data ?? []) {
      const p = byId.get(placeId);
      if (!p) continue;
      for (const f of people) theirs.set(f.id, [...(theirs.get(f.id) ?? []), p]);
    }
    const c = new Map((counts.data ?? []).map((x) => [x.userId, x]));
    return friends
      .map((f) => {
        const list = theirs.get(f.id) ?? [];
        const pick =
          [...list].sort(
            (a, b) =>
              Number(mine.has(a.id)) - Number(mine.has(b.id)) ||
              Number(!a.photoUrl) - Number(!b.photoUrl) ||
              Number(a.photoRepresentative) - Number(b.photoRepresentative) ||
              a.name.localeCompare(b.name),
          )[0] ?? null;
        return { person: f, place: pick, inCommon: c.get(f.id)?.inCommon ?? 0 };
      })
      .filter((x): x is { person: Person; place: Place; inCommon: number } => !!x.place)
      .sort(
        (a, b) =>
          b.inCommon - a.inCommon || a.person.displayName.localeCompare(b.person.displayName),
      );
  }, [friends, places, mine, hearts.data, counts.data]);

  if (!cards.length) return null;

  return (
    <View style={styles.gap}>
      <View style={styles.gapXs}>
        <Text variant="h2" accessibilityRole="header">
          Your friends’ discoveries
        </Text>
        <Text variant="caption" tone="secondary">
          Most hearts in common first.
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.strip}
      >
        {cards.map(({ person, place, inCommon }) => (
          <Pressable
            key={person.id}
            onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
            accessibilityRole="link"
            accessibilityLabel={`${person.displayName} hearted ${place.name}. ${inCommon} hearts in common.`}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
              pressed && styles.pressed,
            ]}
          >
            <PlaceImage place={place} style={styles.photo} iconSize={24} />
            <View style={styles.body}>
              <View style={styles.who}>
                <Avatar
                  name={person.displayName}
                  url={person.avatarUrl}
                  seed={person.id}
                  size={22}
                />
                <Text variant="caption" numberOfLines={1} style={styles.name}>
                  {person.displayName.split(' ')[0]}
                </Text>
              </View>
              <Text variant="caption" numberOfLines={1}>
                {place.name}
              </Text>
              <Text variant="caption" tone={inCommon ? 'accent' : 'secondary'} numberOfLines={1}>
                {inCommon ? `${inCommon} in common` : 'Nothing in common yet'}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  gapXs: { gap: 2 },
  strip: { gap: space.sm, paddingVertical: 2 },
  card: { width: 160, borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  pressed: { opacity: 0.85 },
  photo: { width: '100%', height: 110 },
  body: { padding: space.xs, gap: 2 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontWeight: '600', flexShrink: 1 },
});
