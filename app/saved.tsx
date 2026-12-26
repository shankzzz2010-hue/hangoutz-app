import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  CollectionCard,
  EmptyState,
  PillButton,
  PlaceCard,
  Plus,
  ResponsiveGrid,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
} from '@/components';
import { usePlaceCards } from '@/features/places/usePlaceCards';
import { sharedFromHearts } from '@/features/saved/logic';
import type { CollectionVisibility, Person, Place } from '@/lib/backend';
import { errorMessage } from '@/components/QueryState';
import {
  useCollectionActions,
  useCollections,
  useFriendHearts,
  useFriends,
  useMyHearts,
  usePlaces,
} from '@/lib/queries';
import { space } from '@/theme';

type Tab = 'everyone' | 'mine' | 'friends';
const PAGE = 24;
const TABS: { key: Tab; label: string }[] = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'mine', label: 'Mine' },
  { key: 'friends', label: 'Friends' },
];

/**
 * Saved places (founder brief 2026-12-17). Everyone: what you and your friends saved, in common
 * first. Mine: your hearts. Friends: places friends saved, filtered by friend. Only friends who
 * share their saves appear (the database enforces it). Then your collections.
 */
export default function Saved() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(
    params.tab === 'mine' || params.tab === 'friends' ? params.tab : 'everyone',
  );
  const [friendId, setFriendId] = useState<string | null>(null);
  const [pages, setPages] = useState(1);
  const places = usePlaces();
  const hearts = useMyHearts();
  const friendHearts = useFriendHearts();
  const friends = useFriends();
  const { cardProps } = usePlaceCards();

  const byId = useMemo(() => new Map((places.data ?? []).map((p) => [p.id, p])), [places.data]);
  const mine = useMemo(() => hearts.data ?? new Set<string>(), [hearts.data]);
  const shared = useMemo(
    () => sharedFromHearts(friendHearts.data ?? new Map<string, Person[]>(), mine),
    [friendHearts.data, mine],
  );
  // Friends who share saves with you, most saves first.
  const savers = useMemo(() => {
    const count = new Map<string, number>();
    for (const s of shared) for (const id of s.saverIds) count.set(id, (count.get(id) ?? 0) + 1);
    return (friends.data?.friends ?? [])
      .filter((f) => count.has(f.id))
      .sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0))
      .map((f) => ({ person: f, n: count.get(f.id) ?? 0 }));
  }, [shared, friends.data]);

  const list: Place[] = useMemo(() => {
    const pick = (ids: Iterable<string>) =>
      [...ids].map((id) => byId.get(id)).filter((p): p is Place => !!p);
    if (tab === 'mine') return pick(mine);
    if (tab === 'friends')
      return pick(
        shared.filter((s) => !friendId || s.saverIds.includes(friendId)).map((s) => s.placeId),
      );
    const inCommon = shared.filter((s) => s.mine).map((s) => s.placeId);
    const rest = [...mine].filter((id) => !inCommon.includes(id));
    const theirs = shared.filter((s) => !s.mine).map((s) => s.placeId);
    return pick([...inCommon, ...rest, ...theirs]);
  }, [tab, mine, shared, friendId, byId]);
  const inCommon = shared.filter((s) => s.mine).length;
  const shown = list.slice(0, pages * PAGE);

  return (
    <Screen>
      <ScreenHeader title="Saved" fallback="/profile" />
      <View style={styles.page}>
        <View style={styles.row} accessibilityRole="radiogroup">
          {TABS.map((t) => (
            <PillButton
              key={t.key}
              label={t.label}
              size="sm"
              variant={tab === t.key ? 'ink' : 'ghost'}
              selected={tab === t.key}
              onPress={() => {
                setTab(t.key);
                setPages(1);
              }}
            />
          ))}
        </View>

        <Text variant="caption" tone="secondary">
          {tab === 'mine'
            ? `${mine.size} saved by you. Who sees them is in Privacy settings.`
            : tab === 'friends'
              ? `${shared.length} saved by friends who share their saves with you.`
              : inCommon
                ? `${inCommon} you and your friends both saved, then the rest.`
                : 'Yours and your friends’ saves together. Places you both save come first.'}
        </Text>

        {tab === 'friends' && savers.length ? (
          <View style={styles.row}>
            <PillButton
              label="All friends"
              size="sm"
              variant={friendId ? 'ghost' : 'ink'}
              selected={!friendId}
              onPress={() => setFriendId(null)}
            />
            {savers.map(({ person, n }) => (
              <PillButton
                key={person.id}
                label={`${person.displayName.split(' ')[0]} · ${n}`}
                size="sm"
                variant={friendId === person.id ? 'ink' : 'ghost'}
                selected={friendId === person.id}
                onPress={() => setFriendId(person.id)}
              />
            ))}
          </View>
        ) : null}

        {list.length === 0 ? (
          <EmptyState
            headline={tab === 'friends' ? 'No friends’ saves yet' : 'Nothing saved yet'}
            body={
              tab === 'friends'
                ? 'When friends save places and share their saves with you, they show up here.'
                : 'Tap the heart on any place to save it here.'
            }
            actionLabel="Explore places"
            onAction={() => router.push('/places')}
          />
        ) : (
          <>
            <ResponsiveGrid min={2} max={4} wideAt={720}>
              {shown.map((p) => (
                <PlaceCard key={p.id} {...cardProps(p)} />
              ))}
            </ResponsiveGrid>
            {list.length > shown.length ? (
              <PillButton
                label={`Show more (${list.length - shown.length})`}
                variant="ghost"
                size="sm"
                onPress={() => setPages((n) => n + 1)}
                style={styles.start}
              />
            ) : null}
          </>
        )}

        <Collections byId={byId} />
      </View>
    </Screen>
  );
}

function Collections({ byId }: { byId: ReadonlyMap<string, Place> }) {
  const collections = useCollections();
  const actions = useCollectionActions();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [visibility, setVisibility] = useState<CollectionVisibility>('private');

  // Null: the collections feature is not on this database yet.
  if (collections.data === null) return null;

  async function create() {
    try {
      const id = await actions.create({ name, visibility });
      setAdding(false);
      setName('');
      router.push({ pathname: '/collection/[id]', params: { id } });
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  const list = collections.data ?? [];
  return (
    <View style={styles.gap}>
      <View style={styles.headRow}>
        <Text variant="h2" accessibilityRole="header" style={styles.flex}>
          Collections
        </Text>
        <PillButton
          label="New collection"
          size="sm"
          variant="ghost"
          iconLeft={Plus}
          onPress={() => setAdding((x) => !x)}
        />
      </View>
      {adding ? (
        <Card variant="paper" contentStyle={styles.gap}>
          <TextField
            label="Name"
            value={name}
            onChangeText={setName}
            maxLength={60}
            placeholder="Supper spots, rainy days…"
          />
          <Text variant="caption" tone="secondary">
            Who can see it
          </Text>
          <View style={styles.row}>
            {(
              [
                ['private', 'Only me'],
                ['friends', 'All friends'],
                ['selected', 'People I add'],
              ] as const
            ).map(([v, label]) => (
              <PillButton
                key={v}
                label={label}
                size="sm"
                variant={visibility === v ? 'ink' : 'ghost'}
                selected={visibility === v}
                onPress={() => setVisibility(v)}
              />
            ))}
          </View>
          <PillButton
            label="Create"
            variant="signal"
            size="sm"
            disabled={!name.trim()}
            onPress={() => void create()}
            style={styles.start}
          />
        </Card>
      ) : null}
      {list.length === 0 && !adding ? (
        <Text tone="secondary">
          Group places into lists, like “Supper spots”. Private unless you share them.
        </Text>
      ) : (
        <ResponsiveGrid min={1} max={2} wideAt={640}>
          {list.map((c) => {
            const covers = c.placeIds
              .map((id) => byId.get(id))
              .filter((p): p is Place => !!p?.photoUrl)
              .slice(0, 3);
            return (
              <CollectionCard
                key={c.id}
                title={c.name}
                blurb={
                  c.owner
                    ? `From ${c.owner.displayName}`
                    : c.visibility === 'private'
                      ? 'Only you'
                      : c.visibility === 'friends'
                        ? 'Shared with friends'
                        : `Shared with ${c.members.length}`
                }
                count={c.placeIds.length}
                covers={covers}
                onPress={() => router.push({ pathname: '/collection/[id]', params: { id: c.id } })}
              />
            );
          })}
        </ResponsiveGrid>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md, maxWidth: 1100, width: '100%' },
  gap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
