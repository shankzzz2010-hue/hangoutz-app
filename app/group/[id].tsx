import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  CalendarPlus,
  Card,
  Checkbox,
  EmptyState,
  LoadingCards,
  LogOut,
  MessageCircle,
  OpportunityCard,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  Trash2,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { FEATURES } from '@/lib/features';
import { PersonRow } from '@/features/friends/PersonRow';
import { GroupMutualHearts } from '@/features/plans/GroupMutualHearts';
import type { Group, Person } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import {
  useChatActions,
  useFriends,
  useGroupActions,
  useGroupListings,
  useGroups,
  useListings,
  useMyActivity,
  useShareToGroup,
} from '@/lib/queries';
import { space } from '@/theme';

export default function GroupScreen() {
  const { id = 'new' } = useLocalSearchParams<{ id: string }>();
  const groups = useGroups();
  const friends = useFriends();
  const isNew = id === 'new';
  const group = groups.data?.find((g) => g.id === id) ?? null;

  if (groups.isPending || friends.isPending) {
    return (
      <Screen>
        <ScreenHeader fallback="/friends" />
        <LoadingCards count={2} />
      </Screen>
    );
  }
  if (!isNew && !group) {
    return (
      <Screen>
        <ScreenHeader fallback="/friends" />
        <EmptyState
          headline="Group {arrow} not found"
          body="It may have been deleted, or you left it."
        />
      </Screen>
    );
  }
  return <GroupForm key={group?.id ?? 'new'} group={group} friends={friends.data?.friends ?? []} />;
}

function GroupForm({ group, friends }: { group: Group | null; friends: Person[] }) {
  const toast = useToast();
  const actions = useGroupActions();
  const chats = useChatActions();
  const [name, setName] = useState(group?.name ?? '');
  const [members, setMembers] = useState<string[]>(group?.members.map((m) => m.id) ?? []);
  const [busy, setBusy] = useState(false);
  const canEdit = !group || group.isOwner;

  // Members who are no longer my friends still show (so they can be removed). The owner is
  // always in the group, so they are not offered as a checkbox.
  const people = [
    ...friends,
    ...(group?.members.filter(
      (m) => m.id !== group.ownerId && !friends.some((f) => f.id === m.id),
    ) ?? []),
  ];

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return toast('Give the group a name');
    setBusy(true);
    try {
      if (group) {
        await actions.update(group.id, { name: trimmed, memberIds: members });
        toast('Group saved');
        router.back();
      } else {
        // Open the new group, where its chat and plans start.
        const made = await actions.create(trimmed, members);
        toast('Group created');
        router.replace({ pathname: '/group/[id]', params: { id: made.id } });
      }
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  // An existing group opens on what people do with it; its name and members come last.
  const settings = canEdit ? (
    <Card variant="paper" contentStyle={styles.gap}>
      <TextField
        label="Group name"
        value={name}
        onChangeText={setName}
        maxLength={40}
        placeholder="Supper crew"
      />
      <Text variant="h3">Members</Text>
      {people.length ? (
        people.map((p) => (
          <Checkbox
            key={p.id}
            label={`${p.displayName} (@${p.username})`}
            checked={members.includes(p.id)}
            onChange={(on) => setMembers((m) => (on ? [...m, p.id] : m.filter((x) => x !== p.id)))}
          />
        ))
      ) : (
        <Text tone="secondary">Add friends first, then put them in groups.</Text>
      )}
      <PillButton
        label={group ? 'Save' : 'Create group'}
        variant="signal"
        onPress={save}
        loading={busy}
        fullWidth
      />
    </Card>
  ) : (
    <Card variant="paper" contentStyle={styles.gap}>
      {group?.members.map((m) => (
        <PersonRow key={m.id} person={m} />
      ))}
    </Card>
  );

  return (
    <Screen>
      <ScreenHeader
        title={group ? group.name : 'New group'}
        overline={['Group', group ? `${group.members.length} members` : null]}
        fallback="/friends"
      />
      <View style={styles.stack}>
        {group ? (
          <View style={styles.row}>
            {FEATURES.groupChats ? (
              <PillButton
                label="Group chat"
                variant="signal"
                iconLeft={MessageCircle}
                onPress={() =>
                  chats
                    .openGroup(group.id)
                    .then((cid) => router.push({ pathname: '/chat/[id]', params: { id: cid } }))
                    .catch((e: unknown) => toast(errorMessage(e)))
                }
              />
            ) : null}
            <PillButton
              label="Start a plan"
              variant="ink"
              iconLeft={CalendarPlus}
              onPress={() => router.push({ pathname: '/plan/new', params: { groupId: group.id } })}
            />
            {group.isOwner ? (
              <PillButton
                label="Delete group"
                variant="ghost"
                iconLeft={Trash2}
                onPress={async () => {
                  if (
                    !(await confirm('Delete this group?', 'Plans made with it stay.', {
                      confirmLabel: 'Delete',
                      destructive: true,
                    }))
                  )
                    return;
                  actions
                    .remove(group.id)
                    .then(() => router.back())
                    .catch((e: unknown) => toast(errorMessage(e)));
                }}
              />
            ) : (
              <PillButton
                label="Leave group"
                variant="ghost"
                iconLeft={LogOut}
                onPress={async () => {
                  if (
                    !(await confirm('Leave this group?', 'You can be added again later.', {
                      confirmLabel: 'Leave',
                      destructive: true,
                    }))
                  )
                    return;
                  actions
                    .leave(group.id)
                    .then(() => router.back())
                    .catch((e: unknown) => toast(errorMessage(e)));
                }}
              />
            )}
          </View>
        ) : null}

        {group ? null : settings}
        {group ? <GroupMutualHearts group={group} /> : null}
        {group ? <SharedListings group={group} /> : null}
        {group ? settings : null}
      </View>
    </Screen>
  );
}

/** The group's shared list (spec v2 section 10.3): listings members put here for everyone. */
function SharedListings({ group }: { group: Group }) {
  const shared = useGroupListings(group.id);
  const listings = useListings();
  const activity = useMyActivity();
  const share = useShareToGroup();
  const toast = useToast();
  const [now] = useState(() => Date.now());
  const byId = new Map((listings.data ?? []).map((l) => [l.id, l]));
  const items = (shared.data ?? []).filter((x) => byId.has(x.listingId));
  return (
    <View style={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Shared listings
      </Text>
      {shared.isPending ? <LoadingCards count={1} height={140} /> : null}
      {shared.data && !items.length ? (
        <Text variant="caption" tone="secondary">
          Open any listing and tap Share with a group to put it here for everyone in {group.name}.
        </Text>
      ) : null}
      {items.map((x) => {
        const l = byId.get(x.listingId)!;
        const by = x.addedByMe ? 'you' : (x.addedBy?.displayName ?? 'someone who left');
        return (
          <View key={x.listingId} style={styles.item}>
            <OpportunityCard
              item={l}
              now={now}
              participation={activity.data?.get(l.id)?.state ?? null}
              onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
            />
            <Text variant="caption" tone="secondary">
              {`Shared by ${by}${x.note ? ` · “${x.note}”` : ''}`}
            </Text>
            <View style={styles.row}>
              <PillButton
                label="Plan this"
                size="sm"
                variant="ink"
                iconLeft={CalendarPlus}
                onPress={() =>
                  router.push({
                    pathname: '/plan/new',
                    params: { groupId: group.id, listingId: l.id },
                  })
                }
              />
              {x.addedByMe || group.isOwner ? (
                <PillButton
                  label="Remove"
                  size="sm"
                  variant="ghost"
                  onPress={() =>
                    void share
                      .unshare(group.id, l.id)
                      .then(() => toast('Removed from the list'))
                      .catch((e: unknown) => toast(errorMessage(e)))
                  }
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  gap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  item: { gap: space.xs, marginBottom: space.sm },
});
