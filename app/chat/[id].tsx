import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import {
  Avatar,
  Ban,
  CircleUser,
  EmptyState,
  ErrorState,
  Flag,
  LoadingCards,
  PillButton,
  Screen,
  ScreenHeader,
  Send,
  Text,
  Trash2,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { formatChatTime } from '@/features/chats/time';
import { PlanCardView } from '@/features/plans/ask/PlanCardView';
import { MAX_MESSAGE_LENGTH, type Message, type MessageReportReason } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { FEATURES } from '@/lib/features';
import {
  useChatActions,
  useChatPlans,
  useChats,
  useFriendActions,
  useMessages,
} from '@/lib/queries';
import { linkedScreen } from '@/lib/share';
import { fonts, layout, palette, space, useTheme } from '@/theme';

const REASONS: { value: MessageReportReason; label: string }[] = [
  { value: 'harassment', label: 'Harassment' },
  { value: 'spam', label: 'Spam' },
  { value: 'inappropriate', label: 'Inappropriate' },
  { value: 'other', label: 'Other' },
];

function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const toast = useToast();
  const chats = useChats();
  const chat = chats.data?.find((c) => c.id === id) ?? null;
  const messages = useMessages(id);
  // Plans sent into a chat are drawn whole. A new one asks again for the list.
  const planIds = [...new Set((messages.data ?? []).map((m) => m.planId).filter(Boolean))];
  const plans = useChatPlans(id, planIds.length > 0, planIds.length);
  const actions = useChatActions();
  const friendActions = useFriendActions();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [now] = useState(() => Date.now());
  const markRead = useRef(actions.markRead);

  const count = messages.data?.length ?? 0;
  useEffect(() => {
    if (count) markRead.current(id).catch(() => undefined);
  }, [id, count]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await actions.send(id, body);
      setDraft('');
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function unsend(m: Message) {
    if (
      !(await confirm('Unsend this message?', 'It is deleted for everyone in this chat.', {
        confirmLabel: 'Unsend',
        destructive: true,
      }))
    )
      return;
    setSelected(null);
    actions.unsend(id, m.id).catch((e: unknown) => toast(errorMessage(e)));
  }

  async function report(m: Message, reason: MessageReportReason) {
    setSelected(null);
    setReporting(false);
    try {
      await actions.report(m.id, reason);
      toast('Reported. Our team will look at it. They are not told who reported.');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  async function block() {
    if (!chat?.otherId) return;
    if (
      !(await confirm(
        `Block ${chat.title}?`,
        'They will not be able to message you, find you or see your hearts. They are not told.',
        { confirmLabel: 'Block', destructive: true },
      ))
    )
      return;
    try {
      await friendActions.block(chat.otherId);
      toast(`${chat.title} blocked`);
      router.replace('/community');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  const header = (
    <ScreenHeader
      title={chat?.title ?? 'Chat'}
      overline={
        chat
          ? chat.kind === 'group'
            ? ['Group chat']
            : chat.kind === 'plan'
              ? ['Plan chat']
              : ['Direct message', chat.otherUsername ? `@${chat.otherUsername}` : null]
          : undefined
      }
      fallback="/community"
      right={
        chat?.kind === 'dm' && chat.otherId ? (
          <View style={styles.row}>
            <PillButton
              label="Profile"
              size="sm"
              variant="ghost"
              iconLeft={CircleUser}
              onPress={() =>
                router.push({ pathname: '/person/[id]', params: { id: chat.otherId! } })
              }
            />
            <PillButton label="Block" size="sm" variant="ghost" iconLeft={Ban} onPress={block} />
          </View>
        ) : chat?.kind === 'plan' && chat.planId ? (
          <PillButton
            label="Open plan"
            size="sm"
            variant="ghost"
            onPress={() => router.push({ pathname: '/plan/[id]', params: { id: chat.planId! } })}
          />
        ) : null
      }
    />
  );

  // One-to-one messages are switched off (ADR-045): old links land on People.
  if (chat && chat.kind === 'dm' && !FEATURES.directMessages) {
    return <Redirect href="/community" />;
  }

  if (messages.error) {
    return (
      <Screen>
        {header}
        <ErrorState error={messages.error} onRetry={() => void messages.refetch()} />
      </Screen>
    );
  }

  const list = [...(messages.data ?? [])].reverse();

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {header}
        {messages.isPending ? (
          <LoadingCards count={3} height={48} />
        ) : (
          <FlatList
            style={styles.flex}
            data={list}
            inverted={list.length > 0}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <EmptyState
                headline="Say hi {arrow} plan something"
                body="Only the people in this chat can read it. Messages are deleted after 90 days."
              />
            }
            ListFooterComponent={
              list.length === 0 ? undefined : (
                <Text variant="caption" tone="secondary" style={styles.notice}>
                  Only the people in this chat can read it. Tap a message to report it or unsend
                  yours. Messages are deleted after 90 days.
                </Text>
              )
            }
            renderItem={({ item, index }) => {
              const older = list[index + 1];
              const showName =
                chat?.kind !== 'dm' && !item.isMine && older?.senderId !== item.senderId;
              const open = selected === item.id;
              const link = linkedScreen(item.body);
              const plan = item.planId
                ? plans.data?.find((p) => p.planId === item.planId)
                : undefined;
              const bubble = (
                <View style={[styles.msgWrap, item.isMine ? styles.mine : styles.theirs]}>
                  {showName ? (
                    <Text variant="caption" tone="secondary" style={styles.sender}>
                      {item.senderName}
                    </Text>
                  ) : null}
                  {plan ? (
                    <View style={styles.plan}>
                      <PlanCardView plan={plan} now={now} chatId={id} />
                    </View>
                  ) : null}
                  <Pressable
                    onPress={() => {
                      setSelected(open ? null : item.id);
                      setReporting(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${plan ? 'More. ' : ''}${item.isMine ? 'You' : item.senderName}: ${item.body}. ${formatChatTime(item.createdAt, now)}`}
                    accessibilityHint={item.isMine ? 'Shows unsend' : 'Shows report'}
                    style={[
                      plan ? styles.more : styles.bubble,
                      plan
                        ? null
                        : item.isMine
                          ? styles.bubbleMine
                          : {
                              backgroundColor: theme.colors.raised,
                              borderColor: theme.colors.line,
                            },
                    ]}
                  >
                    {plan ? (
                      <Text variant="caption" tone="secondary">
                        More
                      </Text>
                    ) : (
                      <Text tone={item.isMine ? 'white' : 'primary'}>{item.body}</Text>
                    )}
                  </Pressable>
                  {link ? (
                    <PillButton
                      label="Open"
                      accessibilityLabel="Open what was shared"
                      size="sm"
                      variant="ghost"
                      onPress={() => router.push(link as Href)}
                    />
                  ) : null}
                  {open ? (
                    <View style={[styles.row, item.isMine && styles.end]}>
                      <Text variant="caption" tone="secondary">
                        {formatChatTime(item.createdAt, now)}
                      </Text>
                      {item.isMine ? (
                        <PillButton
                          label="Unsend"
                          size="sm"
                          variant="ghost"
                          iconLeft={Trash2}
                          onPress={() => void unsend(item)}
                        />
                      ) : reporting ? (
                        REASONS.map((r) => (
                          <PillButton
                            key={r.value}
                            label={r.label}
                            size="sm"
                            variant="ink"
                            onPress={() => void report(item, r.value)}
                          />
                        ))
                      ) : (
                        <PillButton
                          label="Report"
                          size="sm"
                          variant="ghost"
                          iconLeft={Flag}
                          onPress={() => setReporting(true)}
                        />
                      )}
                    </View>
                  ) : null}
                </View>
              );
              // Group and plan chats show the sender's picture beside their name, WhatsApp style.
              if (!chat || chat.kind === 'dm' || item.isMine) return bubble;
              return (
                <View style={styles.withAvatar}>
                  <View style={styles.avatarCol}>
                    {showName ? (
                      <Avatar
                        name={item.senderName}
                        url={item.senderAvatar}
                        seed={item.senderId ?? item.senderName}
                        size={30}
                      />
                    ) : null}
                  </View>
                  {bubble}
                </View>
              );
            }}
          />
        )}
        <View
          style={[
            styles.composer,
            { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
          ]}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Message"
            placeholderTextColor={theme.colors.onBackgroundMuted}
            accessibilityLabel="Message"
            multiline
            maxLength={MAX_MESSAGE_LENGTH}
            onSubmitEditing={() => void send()}
            submitBehavior={Platform.OS === 'web' ? 'submit' : 'newline'}
            onKeyPress={(e) => {
              // Web: Enter sends, Shift+Enter starts a new line.
              const k = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
              if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            style={[styles.input, { color: theme.colors.onBackground }]}
          />
          <Pressable
            onPress={() => void send()}
            disabled={!draft.trim() || sending}
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !draft.trim() || sending }}
            style={[styles.send, (!draft.trim() || sending) && styles.sendOff]}
          >
            <Send size={18} color={palette.white} strokeWidth={2} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  end: { justifyContent: 'flex-end' },
  list: { gap: space.xs, paddingBottom: space.sm, flexGrow: 1 },
  notice: { textAlign: 'center', marginBottom: space.md, paddingHorizontal: space.md },
  msgWrap: { gap: 4, maxWidth: '88%' },
  plan: { width: 340, maxWidth: '100%' },
  withAvatar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    alignSelf: 'flex-start',
    maxWidth: '90%',
  },
  avatarCol: { width: 30, paddingTop: space.xs + 14 },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  sender: { marginLeft: space.xs, marginTop: space.xs },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  more: { minHeight: 28, justifyContent: 'center', paddingHorizontal: space.xs },
  bubbleMine: { backgroundColor: palette.signal, borderBottomRightRadius: 6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.xs,
    borderWidth: 1,
    borderRadius: 24,
    paddingLeft: space.md,
    paddingRight: 4,
    paddingVertical: 4,
    marginTop: space.xs,
    marginBottom: space.sm,
  },
  input: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    minHeight: 40,
    maxHeight: 120,
    paddingTop: 10,
    paddingBottom: 10,
  },
  send: {
    width: layout.minTouch,
    height: layout.minTouch,
    borderRadius: 22,
    backgroundColor: palette.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.4 },
});

/** Group chats are on; one-to-one messages are off (ADR-045). */
export default function ChatRoute() {
  return FEATURES.groupChats || FEATURES.directMessages ? (
    <ChatScreen />
  ) : (
    <Redirect href="/community" />
  );
}
