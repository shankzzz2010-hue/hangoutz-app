import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  Avatar,
  Bell,
  CalendarDays,
  Card,
  ChipGroup,
  EmptyState,
  LoadingCards,
  PillButton,
  Plus,
  PressableScale,
  QueryView,
  Screen,
  Text,
  Users,
  useToast,
  X,
  type ChipOption,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { JoinCard } from '@/features/auth/JoinCard';
import { inboxOrder } from '@/features/chats/inbox';
import { formatChatTime } from '@/features/chats/time';
import { PersonRow } from '@/features/friends/PersonRow';
import { planDashboard } from '@/features/plans/lifecycle';
import type { Conversation, Group, Person } from '@/lib/backend';
import { useChatActions, useChats, useFriends, useGroups, usePlans } from '@/lib/queries';
import { FEATURES } from '@/lib/features';
import { useNow } from '@/lib/useNow';
import { palette, space, useTheme } from '@/theme';

type Filter = 'all' | 'groups' | 'unread';
const FILTERS: ChipOption<Filter>[] = [
  { value: 'all', label: 'All' },
  { value: 'groups', label: 'Groups' },
  { value: 'unread', label: 'Unread' },
];

/**
 * Friends tab (founder request 2026-12-18): one Chats list, WhatsApp style, direct messages and
 * group chats together, newest first. Friends, requests and groups sit behind the people button;
 * the bell holds notifications (friend requests, plan invitations). "On now" moved to Plans.
 * Only accepted friends can be messaged (the database refuses anyone else).
 */
export default function CommunityTab() {
  return useAuth().status === 'guest' ? <GuestFriends /> : <Chats />;
}

function GuestFriends() {
  return (
    <Screen barTitle="Friends" contentStyle={styles.guest}>
      <Text variant="h1" accessibilityRole="header">
        Friends
      </Text>
      <JoinCard
        title="Better with your people"
        body="Add friends, chat, ask them out and vote on plans together. That needs an account."
      />
    </Screen>
  );
}

function Chats() {
  const theme = useTheme();
  const friends = useFriends();
  const chats = useChats();
  const groups = useGroups();
  const plans = usePlans();
  const now = useNow();
  const actions = useChatActions();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [picking, setPicking] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);

  const requests = friends.data?.incoming.length ?? 0;
  const invites = plans.data ? planDashboard(plans.data, now).invitations.length : 0;
  const alerts = requests + invites;
  const friendById = useMemo(
    () => new Map((friends.data?.friends ?? []).map((f) => [f.id, f])),
    [friends.data],
  );
  const groupById = useMemo(
    () => new Map((groups.data ?? []).map((g) => [g.id, g])),
    [groups.data],
  );

  async function open(friendId: string) {
    setOpening(friendId);
    try {
      const id = await actions.openDm(friendId);
      setPicking(false);
      router.push({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setOpening(null);
    }
  }

  return (
    <Screen barTitle="Chats">
      <View style={styles.head}>
        <Text variant="h1" accessibilityRole="header" style={styles.flex}>
          Chats
        </Text>
        <IconButton
          label="Friends and groups"
          onPress={() => router.push('/friends')}
          icon={<Users size={20} color={theme.colors.onBackground} />}
        />
        <IconButton
          label={alerts ? `Notifications, ${alerts} new` : 'Notifications'}
          onPress={() => router.push('/notifications')}
          icon={<Bell size={20} color={theme.colors.onBackground} />}
          badge={alerts}
        />
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <ChipGroup
            options={FILTERS}
            selected={[filter]}
            onChange={(next) => setFilter(next[0] ?? 'all')}
            multiple={false}
            accessibilityLabel="Which chats"
          />
        </View>
        {FEATURES.directMessages ? (
          <PillButton
            label={picking ? 'Close' : 'New'}
            size="sm"
            variant={picking ? 'ghost' : 'signal'}
            iconLeft={picking ? X : Plus}
            onPress={() => setPicking((v) => !v)}
          />
        ) : null}
      </View>

      {picking ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="h3">Message a friend</Text>
          {(friends.data?.friends ?? []).length ? (
            (friends.data?.friends ?? []).map((f) => (
              <PersonRow key={f.id} person={f}>
                <PillButton
                  label="Message"
                  size="sm"
                  variant="ghost"
                  loading={opening === f.id}
                  onPress={() => void open(f.id)}
                />
              </PersonRow>
            ))
          ) : (
            <Text tone="secondary">
              Add a friend by their exact username first. You can only message friends.
            </Text>
          )}
        </Card>
      ) : null}

      <QueryView query={chats} loading={<LoadingCards count={4} height={64} />}>
        {(all) => {
          const list = inboxOrder(visibleChats(all))
            .filter((c) =>
              filter === 'groups' ? c.kind !== 'dm' : filter === 'unread' ? c.unread > 0 : true,
            )
            .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
          return list.length ? (
            <View style={[styles.list, { borderColor: theme.colors.line }]}>
              {list.map((c) => (
                <ChatRow
                  key={c.id}
                  chat={c}
                  friend={c.otherId ? friendById.get(c.otherId) : undefined}
                  group={c.groupId ? groupById.get(c.groupId) : undefined}
                  now={now}
                />
              ))}
            </View>
          ) : (
            <EmptyState
              headline={filter === 'all' ? 'No chats yet' : 'Nothing here'}
              body={
                filter === 'all'
                  ? 'Message a friend, or make a group and open its chat.'
                  : 'Try All.'
              }
            />
          );
        }}
      </QueryView>
      <Text variant="caption" tone="secondary" style={styles.note}>
        Only friends can message you, only members read a group&apos;s chat, and a plan&apos;s chat
        is for its organiser and the friends who said yes. Messages are deleted after 90 days. In
        any chat you can report a message or block someone.
      </Text>
    </Screen>
  );
}

/** Direct messages need the feature flag; group and plan chats need theirs. */
function visibleChats(all: readonly Conversation[]): Conversation[] {
  return all.filter((c) => (c.kind === 'dm' ? FEATURES.directMessages : FEATURES.groupChats));
}

function IconButton({
  label,
  onPress,
  icon,
  badge = 0,
}: {
  label: string;
  onPress: () => void;
  icon: React.ReactNode;
  badge?: number;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconBtn,
        { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
        pressed && styles.pressed,
      ]}
    >
      {icon}
      {badge ? (
        <View style={styles.badge}>
          <Text variant="caption" tone="white" style={styles.badgeText}>
            {badge > 9 ? '9+' : String(badge)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function ChatRow({
  chat,
  friend,
  group,
  now,
}: {
  chat: Conversation;
  friend: Person | undefined;
  group: Group | undefined;
  now: number;
}) {
  const theme = useTheme();
  const who = chat.lastFromMe
    ? 'You: '
    : chat.kind !== 'dm' && chat.lastSenderName
      ? `${chat.lastSenderName.split(' ')[0]}: `
      : '';
  const preview = chat.lastBody ? who + chat.lastBody : 'Say hi';
  const faces = group?.members.slice(0, 3) ?? [];
  return (
    <PressableScale
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: chat.id } })}
      accessibilityRole="button"
      style={[styles.chatRow, { borderBottomColor: theme.colors.line }]}
    >
      {chat.kind === 'group' ? (
        <View style={styles.faces}>
          {faces.length ? (
            faces.map((m, i) => (
              <View key={m.id} style={[styles.face, { left: i * 12, zIndex: 3 - i }]}>
                <Avatar
                  name={m.displayName}
                  url={m.avatarUrl}
                  seed={m.id}
                  size={30}
                  ringColor={theme.colors.background}
                />
              </View>
            ))
          ) : (
            <View style={styles.groupIcon}>
              <Users size={20} color={palette.white} strokeWidth={1.75} />
            </View>
          )}
        </View>
      ) : chat.kind === 'plan' ? (
        <View style={styles.groupIcon}>
          <CalendarDays size={20} color={palette.white} strokeWidth={1.75} />
        </View>
      ) : (
        <Avatar
          name={chat.title}
          url={friend?.avatarUrl ?? null}
          seed={chat.otherId ?? chat.title}
          size={48}
        />
      )}
      <View style={styles.flex}>
        <View style={styles.between}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {chat.title}
            {chat.kind === 'group' && group ? (
              <Text variant="caption" tone="secondary">{` · ${group.members.length + 1}`}</Text>
            ) : null}
          </Text>
          {chat.lastAt ? (
            <Text variant="caption" tone={chat.unread ? 'accent' : 'secondary'}>
              {formatChatTime(chat.lastAt, now)}
            </Text>
          ) : null}
        </View>
        <View style={styles.between}>
          <Text
            variant="caption"
            tone={chat.unread ? 'primary' : 'secondary'}
            numberOfLines={1}
            style={styles.flex}
          >
            {preview}
          </Text>
          {chat.unread ? (
            <View style={styles.unread}>
              <Text
                variant="caption"
                tone="white"
                style={styles.badgeText}
                accessibilityLabel={`${chat.unread} unread`}
              >
                {chat.unread > 9 ? '9+' : String(chat.unread)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  guest: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginBottom: space.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginBottom: space.sm },
  gapSm: { gap: space.xs },
  pressed: { opacity: 0.85 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: palette.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 13, lineHeight: 16 },
  list: { borderTopWidth: StyleSheet.hairlineWidth },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 72,
    paddingVertical: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  faces: { width: 54, height: 48, justifyContent: 'center' },
  face: { position: 'absolute', top: 9 },
  groupIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.ink3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  unread: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: palette.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { marginTop: space.md },
});
