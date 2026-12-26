import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  Check,
  ChevronRight,
  EmptyState,
  LoadingCards,
  PillButton,
  Plus,
  PressableScale,
  QueryView,
  Text,
  useToast,
  X,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { NoteSheet } from '@/features/notes/NoteSheet';
import { NotesStrip } from '@/features/notes/NotesStrip';
import { PersonRow } from '@/features/friends/PersonRow';
import type { Person } from '@/lib/backend';
import {
  useFriendActions,
  useFriendHearts,
  useFriends,
  useFriendNotes,
  useGroups,
  useMyHearts,
  useMyNote,
  usePlaces,
} from '@/lib/queries';
import { palette, space } from '@/theme';

/** Friends, requests, notes and groups (moved out of the Chats tab, founder request 2026-12-18). */
export function Requests({ incoming, outgoing }: { incoming: Person[]; outgoing: Person[] }) {
  const toast = useToast();
  const actions = useFriendActions();
  if (!incoming.length && !outgoing.length) return null;
  const act = (p: Promise<unknown>) => p.catch((e: unknown) => toast(errorMessage(e)));
  return (
    <Card variant="ink" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Requests
      </Text>
      {incoming.map((p) => (
        <PersonRow key={p.id} person={p} dark>
          <View style={styles.row}>
            <PillButton
              label="Accept"
              size="sm"
              variant="signal"
              iconLeft={Check}
              onPress={() => void act(actions.respond(p.id, true))}
            />
            <PillButton
              label="Decline"
              size="sm"
              variant="ghost"
              iconLeft={X}
              onPress={() => void act(actions.respond(p.id, false))}
            />
          </View>
        </PersonRow>
      ))}
      {outgoing.map((p) => (
        <PersonRow key={p.id} person={p} dark caption="Waiting for them">
          <PillButton
            label="Cancel"
            size="sm"
            variant="ghost"
            onPress={() => void act(actions.remove(p.id))}
          />
        </PersonRow>
      ))}
    </Card>
  );
}

export function FriendList({ friends }: { friends: Person[] }) {
  const hearts = useMyHearts();
  const friendHearts = useFriendHearts();

  // Taste overlap: how many of my hearts each friend also hearted. A count, not a ranking.
  const overlap = useMemo(() => {
    const m = new Map<string, number>();
    for (const [placeId, people] of friendHearts.data ?? []) {
      if (!hearts.data?.has(placeId)) continue;
      for (const p of people) m.set(p.id, (m.get(p.id) ?? 0) + 1);
    }
    return m;
  }, [hearts.data, friendHearts.data]);

  if (!friends.length) {
    return (
      <EmptyState
        variant="ink"
        headline="Plans {arrow} need people"
        body="Add a friend by their username, or share yours so they can add you."
      />
    );
  }

  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {`Friends (${friends.length})`}
      </Text>
      {friends.map((f) => {
        const n = overlap.get(f.id) ?? 0;
        return (
          <PressableScale
            key={f.id}
            onPress={() => router.push({ pathname: '/person/[id]', params: { id: f.id } })}
            accessibilityRole="button"
            accessibilityHint="Opens their profile"
          >
            <PersonRow
              person={f}
              caption={n ? `${n} mutual heart${n === 1 ? '' : 's'}` : 'No mutual hearts yet'}
            >
              <ChevronRight size={18} color={palette.mutedInk} />
            </PersonRow>
          </PressableScale>
        );
      })}
    </Card>
  );
}

/** Friends' notes along the top, like a messages inbox; yours first, to share one. */
export function FriendNotes() {
  const { profile } = useAuth();
  const friends = useFriends();
  const myNote = useMyNote();
  const friendNotes = useFriendNotes();
  const hearts = useMyHearts();
  const friendHearts = useFriendHearts();
  const places = usePlaces();
  const [editing, setEditing] = useState(false);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const [placeId, people] of friendHearts.data ?? []) {
      if (!hearts.data?.has(placeId)) continue;
      for (const p of people) m.set(p.id, (m.get(p.id) ?? 0) + 1);
    }
    return m;
  }, [hearts.data, friendHearts.data]);
  const notes = useMemo(
    () => new Map((friendNotes.data ?? []).map((n) => [n.userId, n])),
    [friendNotes.data],
  );
  if (!profile) return null;
  const hearted = (places.data ?? []).filter((p) => hearts.data?.has(p.id));
  return (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <Text variant="h3" accessibilityRole="header">
        Notes
      </Text>
      <NotesStrip
        me={profile}
        myNote={myNote.data ?? null}
        friends={friends.data?.friends ?? []}
        notes={notes}
        mutualCount={counts}
        onSelect={(k) => {
          if (k.startsWith('p:'))
            router.push({ pathname: '/person/[id]', params: { id: k.slice(2) } });
        }}
        onEditNote={() => setEditing(true)}
      />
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

export function Groups() {
  const groups = useGroups();
  return (
    <Card variant="ink" contentStyle={styles.gap}>
      <View style={styles.between}>
        <Text variant="h3" accessibilityRole="header">
          Your groups
        </Text>
        <PillButton
          label="New group"
          size="sm"
          variant="signal"
          iconLeft={Plus}
          onPress={() => router.push({ pathname: '/group/[id]', params: { id: 'new' } })}
        />
      </View>
      <Text variant="caption" tone="secondary">
        Save your usual crews to start plans faster.
      </Text>
      <QueryView query={groups} loading={<LoadingCards count={1} height={56} />}>
        {(list) =>
          list.length ? (
            <View style={styles.gapSm}>
              {list.map((g) => (
                <PressableScale
                  key={g.id}
                  onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${g.name}, ${g.members.length} members`}
                  style={styles.groupRow}
                >
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{g.name}</Text>
                    <Text variant="caption" tone="secondary">
                      {g.members.map((m) => m.displayName).join(', ') || 'No members yet'}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={palette.muted} />
                </PressableScale>
              ))}
            </View>
          ) : (
            <Text tone="secondary">
              No groups yet. Make one for the friends you usually go out with, then share listings
              and start plans with everyone at once.
            </Text>
          )
        }
      </QueryView>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex: { flex: 1 },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.lineDark,
    paddingTop: space.xs,
  },
});
