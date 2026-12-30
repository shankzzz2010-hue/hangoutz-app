import { NOTE_KIND_LABELS, noteTimeLeft } from '@kaki/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, FriendStack, PlaceImage, PressableScale, SurfaceContext, Text } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { NoteSheet } from '@/features/notes/NoteSheet';
import { NotesStrip, type StripKey } from '@/features/notes/NotesStrip';
import type { Person, Place } from '@/lib/backend';
import {
  useFriendHearts,
  useFriendNotes,
  useFriends,
  useGroups,
  useMyHearts,
  useMyNote,
  usePlaces,
} from '@/lib/queries';
import { palette, radius, space } from '@/theme';

import { groupMutuals, mutualPlaces } from './mutual';
import { PlanTogether } from './PlanTogether';

const MAX = 6;

type Row = { place: Place; people: Person[]; me: boolean };

/**
 * Mutual hearts, laid out like a messages inbox: notes and people along the top (each with a
 * badge of the hearts you share), groups after them, then the places themselves. Pick a person
 * or a group to see only what you share with them. Each place is a plan waiting to happen.
 */
export function MutualHearts() {
  const { profile } = useAuth();
  const places = usePlaces();
  const hearts = useMyHearts();
  const friendHearts = useFriendHearts();
  const friends = useFriends();
  const groups = useGroups();
  const myNote = useMyNote();
  const friendNotes = useFriendNotes();
  const [selected, setSelected] = useState<StripKey>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [now] = useState(() => Date.now());

  const mine = useMemo(() => hearts.data ?? new Set<string>(), [hearts.data]);
  const theirs = useMemo(
    () => friendHearts.data ?? new Map<string, Person[]>(),
    [friendHearts.data],
  );
  const placeList = useMemo(() => places.data ?? [], [places.data]);
  const mutual = useMemo(() => mutualPlaces(placeList, mine, theirs), [placeList, mine, theirs]);
  const crews = useMemo(
    () => groupMutuals(groups.data ?? [], placeList, mine, theirs),
    [groups.data, placeList, mine, theirs],
  );
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const { friends: fs } of mutual) for (const f of fs) m.set(f.id, (m.get(f.id) ?? 0) + 1);
    for (const c of crews) m.set(c.group.id, c.places.length);
    return m;
  }, [mutual, crews]);
  const notes = useMemo(
    () => new Map((friendNotes.data ?? []).map((n) => [n.userId, n])),
    [friendNotes.data],
  );
  const hearted = useMemo(() => placeList.filter((p) => mine.has(p.id)), [placeList, mine]);
  const friendList = friends.data?.friends ?? [];

  if (!profile) return null;

  let rows: Row[];
  let planWith: (r: Row) => string[];
  if (selected.startsWith('g:')) {
    const crew = crews.find((c) => c.group.id === selected.slice(2));
    rows = crew?.places ?? [];
    const memberIds = crew?.group.members.map((m) => m.id) ?? [];
    planWith = () => memberIds;
  } else {
    const fid = selected.startsWith('p:') ? selected.slice(2) : null;
    rows = mutual
      .filter((m) => !fid || m.friends.some((f) => f.id === fid))
      .map((m) => ({ place: m.place, people: m.friends, me: true }));
    planWith = (r) => (fid ? [fid] : r.people.map((p) => p.id));
  }
  const shown = all ? rows : rows.slice(0, MAX);
  const pickedFriend = selected.startsWith('p:')
    ? friendList.find((f) => f.id === selected.slice(2))
    : null;
  const pickedNote = pickedFriend ? notes.get(pickedFriend.id) : null;
  const notePlace = pickedNote?.placeId ? placeList.find((p) => p.id === pickedNote.placeId) : null;
  const groupsWithMutual = crews.map((c) => c.group);

  if (!friendList.length && !groupsWithMutual.length) return null;

  return (
    <Card variant="paper" contentStyle={styles.gap} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.logo}>
          <Text variant="h3" tone="white" style={styles.logoText}>
            M
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="h3" accessibilityRole="header">
            {`Mutual hearts (${mutual.length})`}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>
            Places you and your friends both hearted. Pick someone, or a group, to see yours.
          </Text>
        </View>
      </View>

      <NotesStrip
        me={profile}
        myNote={myNote.data ?? null}
        friends={friendList}
        notes={notes}
        mutualCount={counts}
        groups={groupsWithMutual}
        selected={selected}
        onSelect={(k) => {
          setSelected(k);
          setOpen(null);
          setAll(false);
        }}
        onEditNote={() => setEditing(true)}
      />

      {pickedFriend && pickedNote ? (
        <SurfaceContext.Provider value="light">
          <View style={styles.noteCard}>
            <Text variant="overline" tone="accent">
              {`${NOTE_KIND_LABELS[pickedNote.kind]} · ${noteTimeLeft(pickedNote.expiresAt, now)}`}
            </Text>
            <Text variant="body">{`${pickedFriend.displayName}: “${pickedNote.body}”`}</Text>
            {notePlace ? (
              <Text
                variant="caption"
                tone="accent"
                accessibilityRole="link"
                onPress={() =>
                  router.push({ pathname: '/place/[id]', params: { id: notePlace.id } })
                }
              >
                {`See ${notePlace.name}`}
              </Text>
            ) : null}
          </View>
        </SurfaceContext.Provider>
      ) : null}

      {shown.length ? (
        <View>
          {shown.map((r) => {
            const who = [r.me ? 'You' : null, ...r.people.map((p) => p.displayName)].filter(
              Boolean,
            );
            const isOpen = open === r.place.id;
            return (
              <View key={r.place.id} style={[styles.item, { borderBottomColor: palette.paper2 }]}>
                <PressableScale
                  onPress={() => setOpen(isOpen ? null : r.place.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.place.name}, hearted by ${who.join(', ')}`}
                  accessibilityHint="Shows plan options"
                  accessibilityState={{ expanded: isOpen }}
                  style={styles.row}
                >
                  <PlaceImage place={r.place} style={styles.thumb} />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {r.place.name}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {`${who.join(', ')} · ${r.place.area}`}
                    </Text>
                  </View>
                  <FriendStack friends={r.people} size={22} suffix="hearted this" bare />
                </PressableScale>
                {isOpen ? (
                  <View style={styles.actions}>
                    <PlanTogether placeId={r.place.id} friendIds={planWith(r)} />
                    <Text
                      variant="caption"
                      tone="accent"
                      onPress={() =>
                        router.push({ pathname: '/place/[id]', params: { id: r.place.id } })
                      }
                      accessibilityRole="link"
                    >
                      See the place
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <Text tone="secondary">
          {selected === 'all'
            ? 'No mutual hearts yet. Heart places in Explore and overlap with friends shows up here.'
            : 'Nothing in common yet. Heart a few of their places to start.'}
        </Text>
      )}
      {rows.length > MAX ? (
        <Text
          variant="caption"
          tone="accent"
          onPress={() => setAll((a) => !a)}
          accessibilityRole="button"
        >
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </Text>
      ) : null}

      <NoteSheet
        key={myNote.data?.createdAt ?? 'none'}
        visible={editing}
        onClose={() => setEditing(false)}
        current={myNote.data ?? null}
        places={hearted}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: space.sm },
  gap: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  logo: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: palette.signalDeep,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: palette.signal,
  },
  logoText: { color: palette.signal, fontSize: 18, lineHeight: 22 },
  flex: { flex: 1, minWidth: 0 },
  noteCard: {
    backgroundColor: palette.white,
    borderRadius: 14,
    padding: space.sm,
    gap: 2,
  },
  item: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space.xs, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56 },
  thumb: { width: 52, height: 52, borderRadius: radius.pill },
  actions: { gap: space.xs, paddingLeft: 52 + space.sm },
});
