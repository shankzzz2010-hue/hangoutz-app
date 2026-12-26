import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  Checkbox,
  EmptyState,
  PillButton,
  PlaceCard,
  ResponsiveGrid,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  Trash2,
  useToast,
  Vote,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { usePlaceCards } from '@/features/places/usePlaceCards';
import type { CollectionPermission, CollectionVisibility, Place } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { useCollectionActions, useCollections, useFriends, usePlaces } from '@/lib/queries';
import { space } from '@/theme';

const VISIBILITY: [CollectionVisibility, string][] = [
  ['private', 'Only me'],
  ['friends', 'All friends'],
  ['selected', 'People I add'],
];

/** One collection: its places, who can see it, and turning it into a plan. */
export default function CollectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const collections = useCollections();
  const places = usePlaces();
  const friends = useFriends();
  const actions = useCollectionActions();
  const toast = useToast();
  const { cardProps } = usePlaceCards();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');

  const c = collections.data?.find((x) => x.id === id) ?? null;
  const byId = useMemo(() => new Map((places.data ?? []).map((p) => [p.id, p])), [places.data]);
  const list = (c?.placeIds ?? []).map((pid) => byId.get(pid)).filter((p): p is Place => !!p);

  if (collections.isLoading) return <Screen>{null}</Screen>;
  if (!c)
    return (
      <Screen>
        <ScreenHeader title="Collection" fallback="/saved" />
        <EmptyState
          headline="This collection isn’t available"
          body="It may have been deleted, or it isn’t shared with you."
          actionLabel="Back to Saved"
          onAction={() => router.replace('/saved')}
        />
      </Screen>
    );

  const owner = c.role === 'owner';
  const canEdit = owner || c.role === 'edit';
  const run = (fn: () => Promise<unknown>) => () =>
    void fn().catch((e: unknown) => toast(errorMessage(e)));

  const members = new Map(c.members.map((m) => [m.person.id, m.permission]));
  function setMember(userId: string, permission: CollectionPermission | null) {
    const next = new Map(members);
    if (permission) next.set(userId, permission);
    else next.delete(userId);
    return actions.setMembers(
      c!.id,
      [...next].map(([u, p]) => ({ userId: u, permission: p })),
    );
  }

  const ids = list.slice(0, 6).map((p) => p.id);
  return (
    <Screen>
      <ScreenHeader title={c.name} fallback="/saved" />
      <View style={styles.page}>
        <Text tone="secondary">
          {c.owner
            ? `${c.owner.displayName}’s collection · you can ${c.role === 'edit' ? 'add and remove places' : 'view it'}`
            : `${list.length} ${list.length === 1 ? 'place' : 'places'} · ${VISIBILITY.find((v) => v[0] === c.visibility)?.[1]}`}
        </Text>
        {c.description ? <Text>{c.description}</Text> : null}

        <View style={styles.row}>
          {ids.length >= 2 ? (
            <PillButton
              label="Ask what friends are up for"
              size="sm"
              variant="signal"
              iconLeft={Vote}
              onPress={() =>
                router.push({
                  pathname: '/plan/new',
                  params: { kind: 'decide', options: ids.join(','), title: c.name },
                })
              }
            />
          ) : null}
          {owner ? (
            <PillButton
              label="Rename"
              size="sm"
              variant="ghost"
              onPress={() => {
                setName(c.name);
                setEditing((x) => !x);
              }}
            />
          ) : (
            <PillButton
              label="Leave"
              size="sm"
              variant="ghost"
              onPress={run(async () => {
                await actions.leave(c.id);
                router.replace('/saved');
              })}
            />
          )}
          {owner ? (
            <PillButton
              label="Delete"
              size="sm"
              variant="ghost"
              iconLeft={Trash2}
              onPress={run(async () => {
                if (
                  !(await confirm(`Delete “${c.name}”?`, 'The places stay saved.', {
                    confirmLabel: 'Delete',
                    destructive: true,
                  }))
                )
                  return;
                await actions.remove(c.id);
                router.replace('/saved');
              })}
            />
          ) : null}
        </View>

        {editing ? (
          <Card variant="paper" contentStyle={styles.gap}>
            <TextField label="Name" value={name} onChangeText={setName} maxLength={60} />
            <Text variant="caption" tone="secondary">
              Who can see it
            </Text>
            <View style={styles.row}>
              {VISIBILITY.map(([v, label]) => (
                <PillButton
                  key={v}
                  label={label}
                  size="sm"
                  variant={c.visibility === v ? 'ink' : 'ghost'}
                  selected={c.visibility === v}
                  onPress={run(() => actions.update(c.id, { visibility: v }))}
                />
              ))}
            </View>
            {c.visibility === 'selected' ? (
              <View style={styles.gap}>
                <Text variant="caption" tone="secondary">
                  Friends who can see it (tick “can edit” to let them add places)
                </Text>
                {(friends.data?.friends ?? []).map((f) => (
                  <View key={f.id} style={styles.memberRow}>
                    <Checkbox
                      label={f.displayName}
                      checked={members.has(f.id)}
                      onChange={(on) =>
                        void setMember(f.id, on ? 'view' : null).catch((e: unknown) =>
                          toast(errorMessage(e)),
                        )
                      }
                    />
                    {members.has(f.id) ? (
                      <Checkbox
                        label="can edit"
                        checked={members.get(f.id) === 'edit'}
                        onChange={(on) =>
                          void setMember(f.id, on ? 'edit' : 'view').catch((e: unknown) =>
                            toast(errorMessage(e)),
                          )
                        }
                      />
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
            <PillButton
              label="Save name"
              size="sm"
              variant="ink"
              disabled={!name.trim() || name.trim() === c.name}
              onPress={run(async () => {
                await actions.update(c.id, { name });
                setEditing(false);
              })}
              style={styles.start}
            />
          </Card>
        ) : null}

        {list.length === 0 ? (
          <EmptyState
            headline="No places yet"
            body="Open any place and use “Add to collection”."
            actionLabel="Explore places"
            onAction={() => router.push('/places')}
          />
        ) : (
          <ResponsiveGrid min={2} max={4} wideAt={720}>
            {list.map((p) => (
              <View key={p.id} style={styles.gap}>
                <PlaceCard {...cardProps(p)} />
                {canEdit ? (
                  <PillButton
                    label="Remove"
                    size="sm"
                    variant="ghost"
                    onPress={run(() => actions.setPlace(c.id, p.id, false))}
                    style={styles.start}
                  />
                ) : null}
              </View>
            ))}
          </ResponsiveGrid>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md, maxWidth: 1100, width: '100%' },
  gap: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  memberRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  start: { alignSelf: 'flex-start' },
});
