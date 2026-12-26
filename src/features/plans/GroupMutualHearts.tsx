import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, PlaceTile, ResponsiveGrid, Text } from '@/components';
import { usePlaceCards } from '@/features/places/usePlaceCards';
import type { Group } from '@/lib/backend';
import { useFriendHearts, useMyHearts, usePlaces } from '@/lib/queries';
import { space } from '@/theme';

import { groupMutuals } from './mutual';
import { PlanTogether } from './PlanTogether';

/** A group's mutual hearts: places two or more of its people hearted, as photo tiles. */
export function GroupMutualHearts({ group }: { group: Group }) {
  const places = usePlaces();
  const hearts = useMyHearts();
  const friendHearts = useFriendHearts();
  const { cardProps } = usePlaceCards();
  const [open, setOpen] = useState<string | null>(null);
  const crew = useMemo(
    () =>
      groupMutuals(
        [group],
        places.data ?? [],
        hearts.data ?? new Set(),
        friendHearts.data ?? new Map(),
      )[0],
    [group, places.data, hearts.data, friendHearts.data],
  );
  const list = crew?.places ?? [];
  const picked = list.find((x) => x.place.id === open) ?? null;
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {`Mutual hearts (${list.length})`}
      </Text>
      <Text variant="caption" tone="secondary">
        Places two or more of you hearted. Tap one to plan it with the group.
      </Text>
      {list.length ? (
        <ResponsiveGrid>
          {list.map(({ place, people, me }) => (
            <PlaceTile
              key={place.id}
              {...cardProps(place)}
              friends={people}
              friendsTotal={people.length}
              extra={me ? 'You too' : null}
              badge={open === place.id ? { label: 'Planning', tone: 'signal' } : null}
              onPress={() => setOpen(open === place.id ? null : place.id)}
            />
          ))}
        </ResponsiveGrid>
      ) : (
        <Text tone="secondary">
          Nothing in common yet. When two of you heart the same place, it shows up here.
        </Text>
      )}
      {picked ? (
        <View style={styles.gapSm}>
          <Text variant="bodyStrong">{`Plan ${picked.place.name} with ${group.name}`}</Text>
          <PlanTogether placeId={picked.place.id} friendIds={group.members.map((m) => m.id)} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  gapSm: { gap: space.xxs },
});
